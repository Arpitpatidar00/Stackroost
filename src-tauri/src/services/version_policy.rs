// Forced updates (stackroost-backend `GET /v1/app/version-policy`). The backend
// holds the minimum supported version; a build below it must update before it
// can be used. The last answer is cached so the block survives restarts and
// going offline, and the licence API refuses old builds on its side too.
//
// Fail-safe order: live policy → cached policy → nothing required. A network
// error never locks anyone out on its own; only a known minimum does.

use crate::core::error::{AppError, AppResult};
use crate::core::exec::{run, ExecOpts};
use crate::services::license::{api_base, app_version, parse_response};
use semver::Version;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const FILE_NAME: &str = "version-policy.json";
const PLATFORM: &str = "macos";

/// The backend's policy, as last fetched.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Policy {
    pub minimum_version: Option<String>,
    pub latest_version: Option<String>,
    pub message: Option<String>,
    /// Unix seconds of the fetch; 0 = never fetched.
    pub fetched_at: i64,
}

/// What the UI needs to decide on (and explain) the update screen.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionStatus {
    pub current_version: String,
    pub minimum_version: Option<String>,
    pub latest_version: Option<String>,
    pub message: Option<String>,
    pub update_required: bool,
    /// `live` (just fetched), `cached` (server unreachable) or `none` (never fetched).
    pub source: &'static str,
    pub fetched_at: i64,
}

/// Is `current` below `minimum`? A minimum we can't parse enforces nothing
/// (a typo on the server must not lock every Mac); a current version we can't
/// parse can't happen (it's our own `CARGO_PKG_VERSION`) but is treated as old.
fn below(current: &str, minimum: &str) -> bool {
    let Ok(min) = Version::parse(minimum) else {
        return false;
    };
    Version::parse(current).map_or(true, |cur| cur < min)
}

fn status(current: &str, policy: &Policy, source: &'static str) -> VersionStatus {
    VersionStatus {
        current_version: current.to_string(),
        update_required: policy
            .minimum_version
            .as_deref()
            .is_some_and(|min| below(current, min)),
        minimum_version: policy.minimum_version.clone(),
        latest_version: policy.latest_version.clone(),
        message: policy.message.clone(),
        source,
        fetched_at: policy.fetched_at,
    }
}

/// Server reply (`data` of the envelope) → policy. Versions that don't parse
/// are dropped, so a bad value can't brick the app.
fn parse_policy(data: &serde_json::Value, now: i64) -> Policy {
    let version = |key: &str| {
        data[key]
            .as_str()
            .filter(|v| Version::parse(v).is_ok())
            .map(str::to_string)
    };
    Policy {
        minimum_version: version("minimumVersion"),
        latest_version: version("latestVersion"),
        message: data["message"]
            .as_str()
            .map(|m| m.chars().take(280).collect()),
        fetched_at: now,
    }
}

fn fetch(current: &str, now: i64) -> AppResult<Policy> {
    let base_url = api_base();
    let host = base_url.split("://").nth(1).unwrap_or(&base_url);
    crate::core::net::check_outbound_allowed(host)?;
    // `current` is our own semver (digits, dots, [-+.A-Za-z0-9]): safe in a query.
    let url = format!("{base_url}/v1/app/version-policy?platform={PLATFORM}&version={current}");
    let out = run(
        "curl",
        &["-sS", "--max-time", "10", &url],
        ExecOpts::default().with_timeout(Duration::from_secs(15)),
    )
    .map_err(|_| AppError::Io("Couldn't reach the update server.".into()))?;
    Ok(parse_policy(&parse_response(&out.stdout_str)?, now))
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

pub fn store_path(app_data_dir: PathBuf) -> PathBuf {
    app_data_dir.join(FILE_NAME)
}

/// The cached policy only (no network): used at launch so the block shows at once.
pub fn cached(path: &Path) -> VersionStatus {
    let policy: Policy = crate::core::store::load_store(path);
    let source = if policy.fetched_at == 0 {
        "none"
    } else {
        "cached"
    };
    status(app_version(), &policy, source)
}

/// Fetch the live policy and cache it; unreachable → the cached one.
pub fn check(path: &Path) -> VersionStatus {
    let current = app_version();
    match fetch(current, now()) {
        Ok(policy) => {
            // Caching is best effort: a failed write must not hide a required update.
            if let Err(e) = crate::core::store::save_store(path, &policy, false) {
                eprintln!("version policy cache write failed: {e}");
            }
            status(current, &policy, "live")
        }
        Err(_) => cached(path),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn policy(min: Option<&str>) -> Policy {
        Policy {
            minimum_version: min.map(str::to_string),
            latest_version: None,
            message: None,
            fetched_at: 1,
        }
    }

    #[test]
    fn below_minimum_requires_an_update() {
        assert!(status("1.3.9", &policy(Some("1.4.0")), "live").update_required);
        assert!(status("1.4.0-rc.1", &policy(Some("1.4.0")), "live").update_required);
        assert!(!status("1.4.0", &policy(Some("1.4.0")), "live").update_required);
        assert!(!status("1.10.0", &policy(Some("1.4.0")), "live").update_required);
        assert!(!status("0.1.0", &policy(None), "live").update_required);
    }

    #[test]
    fn a_bad_minimum_never_locks_anyone_out() {
        assert!(!status("0.1.0", &policy(Some("not-a-version")), "live").update_required);
        let p = parse_policy(
            &json!({ "minimumVersion": "v2", "latestVersion": "2.0.0" }),
            5,
        );
        assert_eq!(p.minimum_version, None);
        assert_eq!(p.latest_version.as_deref(), Some("2.0.0"));
        assert_eq!(p.fetched_at, 5);
    }

    #[test]
    fn parses_the_server_reply_and_caps_the_message() {
        let long = "x".repeat(500);
        let p = parse_policy(
            &json!({ "minimumVersion": "1.4.0", "latestVersion": null, "message": long }),
            9,
        );
        assert_eq!(p.minimum_version.as_deref(), Some("1.4.0"));
        assert_eq!(p.message.map(|m| m.len()), Some(280));
    }

    #[test]
    fn the_cached_policy_keeps_blocking_offline() {
        let dir = std::env::temp_dir().join(format!("stackroost_vp_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = store_path(dir.clone());
        assert_eq!(cached(&path).source, "none");
        assert!(!cached(&path).update_required);

        crate::core::store::save_store(&path, &policy(Some("999.0.0")), false).unwrap();
        let s = cached(&path);
        assert_eq!(s.source, "cached");
        assert!(s.update_required);
        let _ = std::fs::remove_dir_all(dir);
    }
}
