// Shared deep-scan storage engine: pnpm orphan stores, uv cache, and fast size checks.

use crate::core::exec::{run as exec_run, ExecOpts};
use crate::error::{AppError, AppResult};
use std::path::{Path, PathBuf};

pub fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").map(PathBuf::from)
}

pub fn du_bytes(p: &Path) -> u64 {
    exec_run("du", &["-sk", &p.to_string_lossy()], ExecOpts::default())
        .ok()
        .and_then(|o| {
            o.stdout_str
                .split_whitespace()
                .next()
                .and_then(|kb| kb.parse::<u64>().ok())
        })
        .map(|kb| kb * 1024)
        .unwrap_or(0)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PnpmStores {
    pub orphans: Vec<PathBuf>,
    pub orphan_bytes: u64,
    pub active: Option<PathBuf>,
    pub active_bytes: u64,
}

impl PnpmStores {
    pub fn orphan_names(&self) -> String {
        let names: Vec<_> = self
            .orphans
            .iter()
            .filter_map(|p| p.file_name())
            .map(|n| n.to_string_lossy().into_owned())
            .collect();
        names.join(", ")
    }

    pub fn active_name(&self) -> String {
        self.active
            .as_ref()
            .and_then(|p| p.file_name())
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "another folder".into())
    }
}

pub fn is_orphan_store(name: &str, active: Option<&str>) -> bool {
    let Some(active) = active else { return false };
    name != active
        && name
            .strip_prefix('v')
            .is_some_and(|digits| !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit()))
}

pub fn pnpm_active_store() -> Option<PathBuf> {
    let out = exec_run("pnpm", &["store", "path"], ExecOpts::default()).ok()?;
    let path = PathBuf::from(out.stdout_str.trim());
    path.is_dir().then_some(path)
}

pub fn scan_pnpm_stores() -> PnpmStores {
    let active = pnpm_active_store();
    let active_name = active
        .as_ref()
        .and_then(|p| p.file_name())
        .map(|n| n.to_string_lossy().into_owned());
    let mut orphans = Vec::new();
    let mut orphan_bytes = 0;
    if let Some(home) = home() {
        let root = home.join("Library/pnpm/store");
        if let Ok(rd) = std::fs::read_dir(&root) {
            for entry in rd.filter_map(Result::ok) {
                let dir = entry.path();
                let name = entry.file_name().to_string_lossy().into_owned();
                if dir.is_dir() && is_orphan_store(&name, active_name.as_deref()) {
                    orphan_bytes += du_bytes(&dir);
                    orphans.push(dir);
                }
            }
        }
    }
    let active_bytes = active.as_deref().map_or(0, du_bytes);
    PnpmStores {
        orphans,
        orphan_bytes,
        active,
        active_bytes,
    }
}

pub fn delete_pnpm_orphan_stores() -> AppResult<(usize, u64)> {
    let home = home().ok_or_else(|| AppError::NotFound("HOME not set".into()))?;
    let root = home.join("Library/pnpm/store");
    let scan = scan_pnpm_stores();
    if scan.orphans.is_empty() {
        return Ok((0, 0));
    }
    let (mut removed, mut freed) = (0usize, 0u64);
    for dir in &scan.orphans {
        if dir.parent() != Some(root.as_path()) {
            continue;
        }
        let bytes = du_bytes(dir);
        if std::fs::remove_dir_all(dir).is_ok() {
            removed += 1;
            freed += bytes;
        }
    }
    Ok((removed, freed))
}

pub fn uv_cache_path() -> Option<PathBuf> {
    home().map(|h| h.join(".cache/uv"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn is_orphan_store_identifies_inactive_v_dirs() {
        assert!(is_orphan_store("v10", Some("v11")));
        assert!(is_orphan_store("v3", Some("v10")));
        assert!(!is_orphan_store("v11", Some("v11")));
        assert!(!is_orphan_store("other", Some("v11")));
        assert!(!is_orphan_store("v10", None));
    }
}
