// Shared VSCode storage engine: orphan workspaceStorage detection,
// SQLite state.vscdb reclaimable space inspection, and cleanup.
// Probes open SQLite READ_ONLY. Cleanups validate workspaceStorage bounds.

use crate::error::{AppError, AppResult};
use std::fs;
use std::path::{Path, PathBuf};

pub fn vscode_user_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .map(|h| h.join("Library/Application Support/Code/User"))
}

pub fn vscode_workspace_storage() -> Option<PathBuf> {
    vscode_user_dir().map(|d| d.join("workspaceStorage"))
}

pub fn vscode_global_state_db() -> Option<PathBuf> {
    vscode_user_dir().map(|d| d.join("globalStorage").join("state.vscdb"))
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OrphanScan {
    pub dirs: Vec<PathBuf>,
    pub bytes: u64,
}

pub fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub fn folder_from_workspace_json(raw: &str) -> Option<PathBuf> {
    let v: serde_json::Value = serde_json::from_str(raw).ok()?;
    let uri = v.get("folder")?.as_str()?;
    let path = uri.strip_prefix("file://")?;
    Some(PathBuf::from(percent_decode(path)))
}

pub fn dir_size(dir: &Path) -> u64 {
    let mut total = 0u64;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(rd) = fs::read_dir(&d) else { continue };
        for entry in rd.filter_map(Result::ok) {
            let p = entry.path();
            if p.is_dir() {
                stack.push(p);
            } else if let Ok(m) = p.metadata() {
                total += m.len();
            }
        }
    }
    total
}

pub fn scan_orphans() -> Option<OrphanScan> {
    let root = vscode_workspace_storage()?;
    let mut dirs = Vec::new();
    let mut bytes = 0u64;
    for entry in fs::read_dir(root).ok()?.filter_map(Result::ok) {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let Ok(raw) = fs::read_to_string(dir.join("workspace.json")) else {
            continue;
        };
        let Some(folder) = folder_from_workspace_json(&raw) else {
            continue;
        };
        // External volumes may just be unplugged — never treat as orphaned.
        if folder.starts_with("/Volumes") || folder.exists() {
            continue;
        }
        bytes += dir_size(&dir);
        dirs.push(dir);
    }
    Some(OrphanScan { dirs, bytes })
}

/// Free-page bytes a VACUUM would reclaim. Opens SQLITE_OPEN_READ_ONLY.
pub fn db_reclaimable(db: &Path) -> Option<u64> {
    let conn = rusqlite::Connection::open_with_flags(
        db,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .ok()?;
    let page_size: u64 = conn.query_row("PRAGMA page_size", [], |r| r.get(0)).ok()?;
    let freelist: u64 = conn
        .query_row("PRAGMA freelist_count", [], |r| r.get(0))
        .ok()?;
    Some(freelist * page_size)
}

pub fn all_state_dbs() -> Vec<PathBuf> {
    let mut dbs = Vec::new();
    if let Some(root) = vscode_workspace_storage() {
        if let Ok(rd) = fs::read_dir(root) {
            for entry in rd.filter_map(Result::ok) {
                let db = entry.path().join("state.vscdb");
                if db.is_file() {
                    dbs.push(db);
                }
            }
        }
    }
    if let Some(global) = vscode_global_state_db() {
        if global.is_file() {
            dbs.push(global);
        }
    }
    dbs
}

/// Deletes orphan workspaceStorage dirs. Re-scans at fix time and only deletes
/// direct children of workspaceStorage. Returns `(removed_count, failed_count, freed_bytes)`.
pub fn cleanup_orphans() -> AppResult<(usize, usize, u64)> {
    let root =
        vscode_workspace_storage().ok_or_else(|| AppError::NotFound("VSCode not found".into()))?;
    let scan = scan_orphans().ok_or_else(|| AppError::NotFound("VSCode not found".into()))?;
    let (mut removed, mut failed) = (0usize, 0usize);
    for dir in &scan.dirs {
        if dir.parent() != Some(root.as_path()) || fs::remove_dir_all(dir).is_err() {
            failed += 1;
        } else {
            removed += 1;
        }
    }
    Ok((removed, failed, scan.bytes))
}

pub fn fmt_mb(bytes: u64) -> String {
    let mb = bytes as f64 / (1024.0 * 1024.0);
    if mb >= 1024.0 {
        format!("{:.1} GB", mb / 1024.0)
    } else {
        format!("{mb:.0} MB")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn percent_decode_handles_spaces_and_special() {
        assert_eq!(
            percent_decode("/Users/foo/My%20Project"),
            "/Users/foo/My Project"
        );
        assert_eq!(percent_decode("plain_path"), "plain_path");
    }

    #[test]
    fn folder_from_workspace_json_parses_file_uri() {
        let json = r#"{"folder":"file:///Users/devarpit/Desktop/my%20app"}"#;
        assert_eq!(
            folder_from_workspace_json(json),
            Some(PathBuf::from("/Users/devarpit/Desktop/my app"))
        );
        assert_eq!(folder_from_workspace_json(r#"{"other": 1}"#), None);
    }
}
