// Rolling storage and swap trends for Mac Clean (P9.4 / Phase 6).
// Persisted in maclean_trends.json (with fallback to maclean-history.json).
// Tracks rolling snapshots (60 daily + 48 hourly), free space deltas (24h / 7d / 30d),
// top category growers, and heaviest directory expansions.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub const MAX_DAILY_SNAPSHOTS: usize = 60;
pub const MAX_HOURLY_SNAPSHOTS: usize = 48;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrendRecord {
    pub date: String, // YYYY-MM-DD
    pub timestamp: u64,
    pub free_disk_bytes: u64,
    pub total_disk_bytes: u64,
    pub swap_used_bytes: u64,
    pub categories: HashMap<String, u64>,
    #[serde(default)]
    pub top_directories: HashMap<String, u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryDelta {
    pub category: String,
    pub delta_bytes: i64,
    pub current_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryGrowthDelta {
    pub path: String,
    pub delta_bytes: i64,
    pub current_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrendsReport {
    pub records: Vec<TrendRecord>,
    pub weekly_free_delta_bytes: i64,
    #[serde(default)]
    pub free_delta_24h: Option<i64>,
    #[serde(default)]
    pub free_delta_7d: Option<i64>,
    #[serde(default)]
    pub free_delta_30d: Option<i64>,
    pub biggest_growers: Vec<CategoryDelta>,
    #[serde(default)]
    pub top_directory_growers: Vec<DirectoryGrowthDelta>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TrendStore {
    #[serde(default)]
    pub entries: Vec<TrendRecord>,
    #[serde(default)]
    pub hourly: Vec<TrendRecord>,
}

impl TrendStore {
    pub fn load(path: &Path) -> Self {
        if path.exists() {
            return crate::core::store::load_store(path);
        }
        if let Some(parent) = path.parent() {
            let legacy = parent.join("maclean-history.json");
            if legacy.exists() {
                return crate::core::store::load_store(&legacy);
            }
        }
        Self::default()
    }

    pub fn save(&self, path: &Path) -> crate::core::error::AppResult<()> {
        crate::core::store::save_store(path, self, false)
    }

    /// Records a snapshot into the ring store.
    /// If `is_hourly` is true, appends to the 48-entry hourly ring.
    /// Also records or updates the daily ring (keyed by date string, up to 60 days).
    pub fn record_snapshot(&mut self, record: TrendRecord, is_hourly: bool) {
        if is_hourly {
            self.hourly.push(record.clone());
            self.hourly.sort_by_key(|r| r.timestamp);
            if self.hourly.len() > MAX_HOURLY_SNAPSHOTS {
                let excess = self.hourly.len() - MAX_HOURLY_SNAPSHOTS;
                self.hourly.drain(0..excess);
            }
        }

        if let Some(existing) = self.entries.iter_mut().find(|r| r.date == record.date) {
            *existing = record;
        } else {
            self.entries.push(record);
        }
        self.entries.sort_by_key(|r| r.timestamp);
        if self.entries.len() > MAX_DAILY_SNAPSHOTS {
            let excess = self.entries.len() - MAX_DAILY_SNAPSHOTS;
            self.entries.drain(0..excess);
        }
    }

    /// Backwards-compatible daily record helper.
    pub fn record(&mut self, record: TrendRecord) {
        self.record_snapshot(record, false);
    }

    /// Computes storage trends over 24h, 7d, and 30d with category and directory growers.
    pub fn report(&self) -> TrendsReport {
        let latest = self.hourly.last().or_else(|| self.entries.last());
        let Some(current) = latest else {
            return TrendsReport {
                records: Vec::new(),
                weekly_free_delta_bytes: 0,
                free_delta_24h: None,
                free_delta_7d: None,
                free_delta_30d: None,
                biggest_growers: Vec::new(),
                top_directory_growers: Vec::new(),
            };
        };

        // Combine entries for time-lookup
        let mut all_by_ts: Vec<&TrendRecord> =
            self.entries.iter().chain(self.hourly.iter()).collect();
        all_by_ts.sort_by_key(|r| r.timestamp);
        all_by_ts.dedup_by_key(|r| r.timestamp);

        let find_reference = |target_ts: u64| -> Option<&TrendRecord> {
            all_by_ts
                .iter()
                .filter(|r| r.timestamp <= target_ts)
                .min_by_key(|r| target_ts.saturating_sub(r.timestamp))
                .copied()
        };

        let now_ts = current.timestamp;
        let ref_24h = find_reference(now_ts.saturating_sub(86400));
        let ref_7d = find_reference(now_ts.saturating_sub(7 * 86400)).or_else(|| {
            if self.entries.len() >= 7 {
                Some(&self.entries[self.entries.len() - 7])
            } else {
                self.entries.first()
            }
        });
        let ref_30d = find_reference(now_ts.saturating_sub(30 * 86400));

        let free_delta_24h =
            ref_24h.map(|r| current.free_disk_bytes as i64 - r.free_disk_bytes as i64);
        let weekly_free_delta_bytes = ref_7d.map_or(0, |r| {
            current.free_disk_bytes as i64 - r.free_disk_bytes as i64
        });
        let free_delta_7d =
            ref_7d.map(|r| current.free_disk_bytes as i64 - r.free_disk_bytes as i64);
        let free_delta_30d =
            ref_30d.map(|r| current.free_disk_bytes as i64 - r.free_disk_bytes as i64);

        // Pick the best comparison snapshot for grower rankings: 7d if available, else 24h, else oldest
        let baseline = ref_7d.or(ref_24h).or_else(|| all_by_ts.first().copied());

        let mut growers = Vec::new();
        let mut dir_growers = Vec::new();

        if let Some(base) = baseline {
            for (cat, &curr_val) in &current.categories {
                let prev_val = base.categories.get(cat).copied().unwrap_or(0);
                let delta = curr_val as i64 - prev_val as i64;
                growers.push(CategoryDelta {
                    category: cat.clone(),
                    delta_bytes: delta,
                    current_bytes: curr_val,
                });
            }

            for (path, &curr_val) in &current.top_directories {
                let prev_val = base.top_directories.get(path).copied().unwrap_or(0);
                let delta = curr_val as i64 - prev_val as i64;
                if delta > 0 {
                    dir_growers.push(DirectoryGrowthDelta {
                        path: path.clone(),
                        delta_bytes: delta,
                        current_bytes: curr_val,
                    });
                }
            }
        }

        growers.sort_by_key(|b| -b.delta_bytes);
        dir_growers.sort_by_key(|d| -d.delta_bytes);
        dir_growers.truncate(20);

        TrendsReport {
            records: self.entries.clone(),
            weekly_free_delta_bytes,
            free_delta_24h,
            free_delta_7d,
            free_delta_30d,
            biggest_growers: growers,
            top_directory_growers: dir_growers,
        }
    }

    /// Checks if any directory grew by more than `threshold_bytes` between the two latest
    /// hourly snapshots.
    pub fn check_hourly_growth(&self, threshold_bytes: u64) -> Vec<(String, u64)> {
        if self.hourly.len() < 2 || threshold_bytes == 0 {
            return Vec::new();
        }
        let curr = &self.hourly[self.hourly.len() - 1];
        let prev = &self.hourly[self.hourly.len() - 2];

        let mut alerts = Vec::new();
        for (path, &curr_bytes) in &curr.top_directories {
            let prev_bytes = prev.top_directories.get(path).copied().unwrap_or(0);
            if curr_bytes > prev_bytes {
                let growth = curr_bytes - prev_bytes;
                if growth >= threshold_bytes {
                    alerts.push((path.clone(), growth));
                }
            }
        }
        alerts.sort_by_key(|b| std::cmp::Reverse(b.1));
        alerts
    }
}

pub fn history_path(base_dir: &Path) -> PathBuf {
    let modern = base_dir.join("maclean_trends.json");
    if modern.exists() {
        return modern;
    }
    let legacy = base_dir.join("maclean-history.json");
    if legacy.exists() {
        return legacy;
    }
    modern
}

pub fn chrono_free_date(days_since_epoch: u64) -> String {
    let z = days_since_epoch as i64 + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!("{y:04}-{m:02}-{d:02}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_trend_store_record_and_delta() {
        let mut store = TrendStore::default();
        let mut cat1 = HashMap::new();
        cat1.insert("node_modules".to_string(), 10_000_000_000);
        cat1.insert("caches".to_string(), 5_000_000_000);

        store.record(TrendRecord {
            date: "2026-10-14".to_string(),
            timestamp: 1728864000,
            free_disk_bytes: 50_000_000_000,
            total_disk_bytes: 500_000_000_000,
            swap_used_bytes: 0,
            categories: cat1,
            top_directories: HashMap::new(),
        });

        let mut cat2 = HashMap::new();
        cat2.insert("node_modules".to_string(), 14_000_000_000);
        cat2.insert("caches".to_string(), 4_000_000_000);

        store.record(TrendRecord {
            date: "2026-10-21".to_string(),
            timestamp: 1729468800,
            free_disk_bytes: 46_000_000_000,
            total_disk_bytes: 500_000_000_000,
            swap_used_bytes: 500_000_000,
            categories: cat2,
            top_directories: HashMap::new(),
        });

        let rep = store.report();
        assert_eq!(rep.records.len(), 2);
        assert_eq!(rep.weekly_free_delta_bytes, -4_000_000_000); // 4 GB less free space
        assert_eq!(rep.biggest_growers[0].category, "node_modules");
        assert_eq!(rep.biggest_growers[0].delta_bytes, 4_000_000_000);
    }

    #[test]
    fn test_ring_caps_hourly_and_daily() {
        let mut store = TrendStore::default();
        // Insert 65 daily records
        for i in 0..65 {
            store.record_snapshot(
                TrendRecord {
                    date: format!("2026-01-{:02}", i + 1),
                    timestamp: 1700000000 + i as u64 * 86400,
                    free_disk_bytes: 100_000_000_000,
                    total_disk_bytes: 500_000_000_000,
                    swap_used_bytes: 0,
                    categories: HashMap::new(),
                    top_directories: HashMap::new(),
                },
                false,
            );
        }
        assert_eq!(store.entries.len(), MAX_DAILY_SNAPSHOTS);
        assert_eq!(store.entries.first().unwrap().date, "2026-01-06");
        assert_eq!(store.entries.last().unwrap().date, "2026-01-65");

        // Insert 55 hourly records
        for i in 0..55 {
            store.record_snapshot(
                TrendRecord {
                    date: "2026-02-01".to_string(),
                    timestamp: 1700000000 + i as u64 * 3600,
                    free_disk_bytes: 100_000_000_000,
                    total_disk_bytes: 500_000_000_000,
                    swap_used_bytes: 0,
                    categories: HashMap::new(),
                    top_directories: HashMap::new(),
                },
                true,
            );
        }
        assert_eq!(store.hourly.len(), MAX_HOURLY_SNAPSHOTS);
        assert_eq!(
            store.hourly.first().unwrap().timestamp,
            1700000000 + 7 * 3600
        );
    }

    #[test]
    fn test_growth_periods_and_top_directories() {
        let mut store = TrendStore::default();
        let base_ts = 1700000000u64;

        let mut dirs_old = HashMap::new();
        dirs_old.insert("/Users/test/Projects/bigapp".to_string(), 10_000_000_000);
        dirs_old.insert("/Users/test/Library/Caches".to_string(), 5_000_000_000);

        store.record_snapshot(
            TrendRecord {
                date: "2026-01-01".to_string(),
                timestamp: base_ts,
                free_disk_bytes: 100_000_000_000,
                total_disk_bytes: 500_000_000_000,
                swap_used_bytes: 0,
                categories: HashMap::new(),
                top_directories: dirs_old,
            },
            true,
        );

        let mut dirs_new = HashMap::new();
        dirs_new.insert("/Users/test/Projects/bigapp".to_string(), 16_000_000_000); // +6 GB
        dirs_new.insert("/Users/test/Library/Caches".to_string(), 6_000_000_000); // +1 GB

        store.record_snapshot(
            TrendRecord {
                date: "2026-01-02".to_string(),
                timestamp: base_ts + 86400,
                free_disk_bytes: 93_000_000_000, // -7 GB
                total_disk_bytes: 500_000_000_000,
                swap_used_bytes: 0,
                categories: HashMap::new(),
                top_directories: dirs_new,
            },
            true,
        );

        let rep = store.report();
        assert_eq!(rep.free_delta_24h, Some(-7_000_000_000));
        assert_eq!(rep.top_directory_growers.len(), 2);
        assert_eq!(
            rep.top_directory_growers[0].path,
            "/Users/test/Projects/bigapp"
        );
        assert_eq!(rep.top_directory_growers[0].delta_bytes, 6_000_000_000);
        assert_eq!(
            rep.top_directory_growers[1].path,
            "/Users/test/Library/Caches"
        );
        assert_eq!(rep.top_directory_growers[1].delta_bytes, 1_000_000_000);
    }

    #[test]
    fn test_hourly_growth_detection() {
        let mut store = TrendStore::default();
        let base_ts = 1700000000u64;

        let mut dirs1 = HashMap::new();
        dirs1.insert("/Users/test/.cargo".to_string(), 2_000_000_000);

        store.record_snapshot(
            TrendRecord {
                date: "2026-01-01".to_string(),
                timestamp: base_ts,
                free_disk_bytes: 100_000_000_000,
                total_disk_bytes: 500_000_000_000,
                swap_used_bytes: 0,
                categories: HashMap::new(),
                top_directories: dirs1,
            },
            true,
        );

        let mut dirs2 = HashMap::new();
        dirs2.insert("/Users/test/.cargo".to_string(), 8_000_000_000); // +6 GB in 1h

        store.record_snapshot(
            TrendRecord {
                date: "2026-01-01".to_string(),
                timestamp: base_ts + 3600,
                free_disk_bytes: 94_000_000_000,
                total_disk_bytes: 500_000_000_000,
                swap_used_bytes: 0,
                categories: HashMap::new(),
                top_directories: dirs2,
            },
            true,
        );

        // Threshold 5 GB
        let alerts = store.check_hourly_growth(5_000_000_000);
        assert_eq!(alerts.len(), 1);
        assert_eq!(alerts[0].0, "/Users/test/.cargo");
        assert_eq!(alerts[0].1, 6_000_000_000);

        // Threshold 10 GB: no alert
        let alerts10 = store.check_hourly_growth(10_000_000_000);
        assert_eq!(alerts10.len(), 0);
    }
}
