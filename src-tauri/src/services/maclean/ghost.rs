// Ghost leftovers detection for Mac Clean (P9.1).
// High-confidence leftovers: Caches, Preferences, Saved Application State, HTTPStorages
// for uninstalled apps, and dead LaunchAgents.
// Never touches Containers / Group Containers. Application Support is reported as
// possible/reveal-only.

use crate::core::exec::{self, ExecOpts};
use crate::services::maclean::clean::move_to_trash;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum GhostKind {
    Cache,
    Preference,
    SavedState,
    HttpStorage,
    LaunchAgent,
    PossibleAppSupport,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GhostLeftover {
    pub id: String,
    pub name: String,
    pub bundle_id: Option<String>,
    pub path: String,
    pub size_bytes: u64,
    pub modified_at: u64,
    pub kind: GhostKind,
    pub is_safe: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GhostScanReport {
    pub leftovers: Vec<GhostLeftover>,
    pub total_reclaimable_bytes: u64,
    pub scan_time_epoch: u64,
}

/// Common non-GUI / CLI / runtime dotted identifiers that are not uninstalled `.app` leftovers.
const NON_APP_ALLOWLIST: &[&str] = &[
    "com.github.cli",
    "com.google.keystone",
    "com.microsoft.autoupdate",
    "com.microsoft.update",
    "com.docker.cli",
    "com.docker.docker",
];

const NON_APP_PREFIXES: &[&str] = &[
    "com.apple.",
    "apple.",
    "group.",
    "org.rust-lang.",
    "org.python.",
    "org.nodejs.",
    "org.llvm.",
    "org.gnu.",
    "org.openssl.",
    "org.macosforge.",
    "io.kubernetes.",
    "com.oracle.java.",
    "dev.warp.",
];

/// Extract `(token, installed_version, app_names)` from `brew info --cask --json=v2 --installed`.
pub fn parse_cask_app_names(json: &str) -> Vec<(String, Option<String>, Vec<String>)> {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(json) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for cask in val["casks"].as_array().into_iter().flatten() {
        let token = cask["token"].as_str().unwrap_or_default().to_string();
        let installed = cask["installed"].as_str().map(String::from);
        let mut apps = Vec::new();
        for art in cask["artifacts"].as_array().into_iter().flatten() {
            let Some(app_list) = art.get("app").and_then(|a| a.as_array()) else {
                continue;
            };
            for item in app_list {
                if let Some(s) = item.as_str() {
                    if s.ends_with(".app") {
                        apps.push(s.to_string());
                    }
                } else if let Some(target) = item.get("target").and_then(|t| t.as_str()) {
                    if target.ends_with(".app") {
                        apps.push(target.to_string());
                    }
                }
            }
        }
        if !apps.is_empty() {
            out.push((token, installed, apps));
        }
    }
    out
}

/// Discovers installed bundle identifiers across system/user app dirs + Homebrew casks.
pub fn installed_bundle_ids_in(
    app_roots: &[&Path],
    caskroom: Option<&Path>,
    cask_json: Option<&str>,
) -> HashSet<String> {
    let mut ids = HashSet::new();
    for root in app_roots {
        if root.exists() {
            collect_bundle_ids_in_dir(root, &mut ids, 0);
        }
    }
    if let Some(json) = cask_json {
        for (token, version, apps) in parse_cask_app_names(json) {
            for app_name in apps {
                let candidates: Vec<PathBuf> = {
                    let p = Path::new(&app_name);
                    if p.is_absolute() {
                        vec![p.to_path_buf()]
                    } else {
                        let mut v: Vec<PathBuf> =
                            app_roots.iter().map(|r| r.join(&app_name)).collect();
                        if let (Some(cr), Some(ver)) = (caskroom, version.as_deref()) {
                            v.push(cr.join(&token).join(ver).join(&app_name));
                        }
                        v
                    }
                };
                for cand in candidates {
                    if cand.is_dir() {
                        if let Some(bid) = extract_bundle_id(&cand) {
                            ids.insert(bid);
                        }
                    }
                }
            }
        }
    }
    ids
}

pub fn installed_bundle_ids(
    home: &Path,
    brew_bin: Option<&Path>,
    brew_prefix: Option<&Path>,
    brew_lock: Option<&Mutex<()>>,
) -> HashSet<String> {
    let user_apps = home.join("Applications");
    let app_roots = [
        Path::new("/Applications"),
        Path::new("/System/Applications"),
        &user_apps,
        Path::new("/Applications/Setapp"),
    ];
    let caskroom = brew_prefix.map(|p| p.join("Caskroom"));
    let cask_json = brew_bin.and_then(|bin| {
        let _guard = brew_lock.and_then(|l| l.lock().ok());
        exec::run(
            bin,
            &["info", "--cask", "--json=v2", "--installed"],
            ExecOpts::default()
                .with_timeout(Duration::from_secs(20))
                .with_env("HOMEBREW_NO_AUTO_UPDATE", "1")
                .with_env("HOMEBREW_NO_ENV_HINTS", "1")
                .no_check_exit(),
        )
        .ok()
        .filter(|o| o.status.success())
        .map(|o| o.stdout_str)
    });
    installed_bundle_ids_in(&app_roots, caskroom.as_deref(), cask_json.as_deref())
}

fn collect_bundle_ids_in_dir(dir: &Path, ids: &mut HashSet<String>, depth: usize) {
    if depth > 2 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if p.extension().is_some_and(|ext| ext == "app") {
                if let Some(bid) = extract_bundle_id(&p) {
                    ids.insert(bid);
                }
            } else {
                collect_bundle_ids_in_dir(&p, ids, depth + 1);
            }
        }
    }
}

pub fn extract_bundle_id(app_path: &Path) -> Option<String> {
    let plist_path = app_path.join("Contents").join("Info.plist");
    if !plist_path.exists() {
        return None;
    }
    // Fast path: text read
    if let Ok(content) = fs::read_to_string(&plist_path) {
        if let Some(bid) = parse_bundle_id_from_xml(&content) {
            return Some(bid);
        }
    }

    // Fallback: plutil via core::exec (bounded timeout)
    let plist_str = plist_path.to_string_lossy().into_owned();
    if let Ok(out) = exec::run(
        "/usr/bin/plutil",
        &[
            "-extract",
            "CFBundleIdentifier",
            "raw",
            "-o",
            "-",
            &plist_str,
        ],
        ExecOpts::default()
            .with_timeout(Duration::from_secs(5))
            .no_check_exit(),
    ) {
        if out.status.success() {
            let s = out.stdout_str.trim().to_string();
            if !s.is_empty() {
                return Some(s);
            }
        }
    }

    None
}

pub fn parse_bundle_id_from_xml(xml: &str) -> Option<String> {
    let key_idx = xml.find("CFBundleIdentifier")?;
    let rem = &xml[key_idx..];
    let start_tag = rem.find("<string>")? + "<string>".len();
    let after_start = &rem[start_tag..];
    let end_tag = after_start.find("</string>")?;
    let val = after_start[..end_tag].trim().to_string();
    if val.is_empty() {
        None
    } else {
        Some(val)
    }
}

fn path_size_and_mtime(path: &Path) -> (u64, u64) {
    let meta = fs::symlink_metadata(path).ok();
    let mtime = meta
        .as_ref()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs());

    let size = if meta.as_ref().is_some_and(|m| m.is_file()) {
        meta.as_ref().map_or(0, |m| m.blocks() * 512)
    } else if meta.as_ref().is_some_and(|m| m.is_dir()) {
        let mut sum = 0u64;
        let mut stack = vec![path.to_path_buf()];
        while let Some(dir) = stack.pop() {
            if let Ok(entries) = fs::read_dir(&dir) {
                for e in entries.flatten() {
                    let ep = e.path();
                    if let Ok(em) = fs::symlink_metadata(&ep) {
                        if em.is_dir() {
                            stack.push(ep);
                        } else {
                            sum += em.blocks() * 512;
                        }
                    }
                }
            }
        }
        sum
    } else {
        0
    };

    (size, mtime)
}

/// Identifies if a string looks like a third-party reverse-domain bundle identifier (>= 3 segments).
pub fn is_third_party_bundle_id(name: &str) -> bool {
    let clean = name.strip_suffix(".plist").unwrap_or(name);
    let clean = clean.strip_suffix(".savedState").unwrap_or(clean);
    let clean = clean.strip_suffix(".binarycookies").unwrap_or(clean);

    if clean.starts_with('.') || clean.contains('/') || clean.chars().any(char::is_whitespace) {
        return false;
    }

    let lower = clean.to_ascii_lowercase();
    if NON_APP_ALLOWLIST.iter().any(|a| *a == lower)
        || NON_APP_PREFIXES.iter().any(|p| lower.starts_with(p))
    {
        return false;
    }

    let segs: Vec<&str> = clean.split('.').collect();
    if segs.len() < 3 {
        return false;
    }
    if segs[0].len() < 2 || !segs[0].bytes().all(|b| b.is_ascii_alphabetic()) {
        return false;
    }
    segs.iter().all(|s| {
        !s.is_empty()
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    })
}

pub fn scan_ghost_leftovers(home: &Path) -> GhostScanReport {
    scan_ghost_leftovers_with(home, None, None, None)
}

pub fn scan_ghost_leftovers_with(
    home: &Path,
    brew_bin: Option<&Path>,
    brew_prefix: Option<&Path>,
    brew_lock: Option<&Mutex<()>>,
) -> GhostScanReport {
    let installed = installed_bundle_ids(home, brew_bin, brew_prefix, brew_lock);
    scan_ghost_leftovers_with_installed(home, &installed)
}

pub fn scan_ghost_leftovers_with_installed(
    home: &Path,
    installed: &HashSet<String>,
) -> GhostScanReport {
    let mut leftovers = Vec::new();

    let library = home.join("Library");

    // 1. Caches (~/Library/Caches/<bundle-id>)
    let caches = library.join("Caches");
    if let Ok(entries) = fs::read_dir(&caches) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if is_third_party_bundle_id(&name) && !installed.contains(&name) {
                let (size, mtime) = path_size_and_mtime(&p);
                leftovers.push(GhostLeftover {
                    id: format!("cache_{name}"),
                    name: name.clone(),
                    bundle_id: Some(name),
                    path: p.to_string_lossy().to_string(),
                    size_bytes: size,
                    modified_at: mtime,
                    kind: GhostKind::Cache,
                    is_safe: true,
                });
            }
        }
    }

    // 2. Preferences (~/Library/Preferences/<bundle-id>.plist)
    let prefs = library.join("Preferences");
    if let Ok(entries) = fs::read_dir(&prefs) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if let Some(bid) = name.strip_suffix(".plist") {
                if is_third_party_bundle_id(bid) && !installed.contains(bid) {
                    let (size, mtime) = path_size_and_mtime(&p);
                    leftovers.push(GhostLeftover {
                        id: format!("pref_{bid}"),
                        name: name.clone(),
                        bundle_id: Some(bid.to_string()),
                        path: p.to_string_lossy().to_string(),
                        size_bytes: size,
                        modified_at: mtime,
                        kind: GhostKind::Preference,
                        is_safe: true,
                    });
                }
            }
        }
    }

    // 3. Saved Application State (~/Library/Saved Application State/<bundle-id>.savedState)
    let saved_state = library.join("Saved Application State");
    if let Ok(entries) = fs::read_dir(&saved_state) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if let Some(bid) = name.strip_suffix(".savedState") {
                if is_third_party_bundle_id(bid) && !installed.contains(bid) {
                    let (size, mtime) = path_size_and_mtime(&p);
                    leftovers.push(GhostLeftover {
                        id: format!("saved_{bid}"),
                        name: name.clone(),
                        bundle_id: Some(bid.to_string()),
                        path: p.to_string_lossy().to_string(),
                        size_bytes: size,
                        modified_at: mtime,
                        kind: GhostKind::SavedState,
                        is_safe: true,
                    });
                }
            }
        }
    }

    // 4. HTTPStorages (~/Library/HTTPStorages/<bundle-id>)
    let http = library.join("HTTPStorages");
    if let Ok(entries) = fs::read_dir(&http) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let clean = name.strip_suffix(".binarycookies").unwrap_or(&name);
            if is_third_party_bundle_id(clean) && !installed.contains(clean) {
                let (size, mtime) = path_size_and_mtime(&p);
                leftovers.push(GhostLeftover {
                    id: format!("http_{name}"),
                    name: name.clone(),
                    bundle_id: Some(clean.to_string()),
                    path: p.to_string_lossy().to_string(),
                    size_bytes: size,
                    modified_at: mtime,
                    kind: GhostKind::HttpStorage,
                    is_safe: true,
                });
            }
        }
    }

    // 5. Dead LaunchAgents (~/Library/LaunchAgents/*.plist whose Program no longer exists)
    let agents = library.join("LaunchAgents");
    if let Ok(entries) = fs::read_dir(&agents) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".plist") {
                if let Ok(content) = fs::read_to_string(&p) {
                    if let Some(target_bin) = parse_launch_agent_target(&content) {
                        let target_path = PathBuf::from(&target_bin);
                        if !target_path.exists() {
                            let (size, mtime) = path_size_and_mtime(&p);
                            leftovers.push(GhostLeftover {
                                id: format!("agent_{name}"),
                                name: format!("{name} (dead: {target_bin})"),
                                bundle_id: None,
                                path: p.to_string_lossy().to_string(),
                                size_bytes: size,
                                modified_at: mtime,
                                kind: GhostKind::LaunchAgent,
                                is_safe: true,
                            });
                        }
                    }
                }
            }
        }
    }

    // 6. Possible leftovers in Application Support (report-first, NEVER safe-to-delete auto)
    let app_support = library.join("Application Support");
    if let Ok(entries) = fs::read_dir(&app_support) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            // If the folder is named after a third-party reverse-DNS or cask name that is uninstalled
            if is_third_party_bundle_id(&name) && !installed.contains(&name) {
                let (size, mtime) = path_size_and_mtime(&p);
                leftovers.push(GhostLeftover {
                    id: format!("appsupport_{name}"),
                    name: format!("{name} (Application Support)"),
                    bundle_id: Some(name.clone()),
                    path: p.to_string_lossy().to_string(),
                    size_bytes: size,
                    modified_at: mtime,
                    kind: GhostKind::PossibleAppSupport,
                    is_safe: false, // strictly reveal-only per spec!
                });
            }
        }
    }

    let total_reclaimable_bytes = leftovers
        .iter()
        .filter(|l| l.is_safe)
        .map(|l| l.size_bytes)
        .sum();

    let scan_time_epoch = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());

    GhostScanReport {
        leftovers,
        total_reclaimable_bytes,
        scan_time_epoch,
    }
}

pub fn parse_launch_agent_target(content: &str) -> Option<String> {
    // 1. Program
    if let Some(idx) = content.find("<key>Program</key>") {
        let sub = &content[idx..];
        if let Some(start) = sub.find("<string>") {
            let val_start = start + "<string>".len();
            if let Some(end) = sub[val_start..].find("</string>") {
                let target = sub[val_start..val_start + end].trim().to_string();
                if !target.is_empty() {
                    return Some(target);
                }
            }
        }
    }

    // 2. ProgramArguments[0]
    if let Some(idx) = content.find("<key>ProgramArguments</key>") {
        let sub = &content[idx..];
        if let Some(start) = sub.find("<string>") {
            let val_start = start + "<string>".len();
            if let Some(end) = sub[val_start..].find("</string>") {
                let target = sub[val_start..val_start + end].trim().to_string();
                if !target.is_empty() {
                    return Some(target);
                }
            }
        }
    }

    None
}

/// Whether `launchctl bootout` failed only because the service isn't loaded.
pub fn bootout_ok_to_trash(success: bool, code: Option<i32>, stderr: &str) -> bool {
    if success {
        return true;
    }
    if code == Some(3) {
        return true;
    }
    let lower = stderr.to_ascii_lowercase();
    lower.contains("no such process")
        || lower.contains("could not find specified service")
        || lower.contains("could not find service")
        || lower.contains("not loaded")
}

/// Safely cleans selected ghost leftovers by moving them to .Trash.
/// Dead LaunchAgents are booted out from launchctl first via `core::exec`.
pub fn clean_ghost_leftovers(
    home: &Path,
    ids: &[String],
    all_leftovers: &[GhostLeftover],
) -> Result<u64, String> {
    let mut freed = 0;
    let mut skipped_agents = Vec::new();
    let selected: Vec<&GhostLeftover> = all_leftovers
        .iter()
        .filter(|item| ids.iter().any(|id| id == &item.id))
        .collect();

    let uid = unsafe { libc::getuid() };
    let domain = format!("gui/{uid}");

    for item in selected {
        if !item.is_safe {
            continue; // Safety gate: never auto-delete possible Application Support
        }
        let path = PathBuf::from(&item.path);
        if !path.exists() {
            continue;
        }

        if item.kind == GhostKind::LaunchAgent {
            let out = exec::run(
                "/bin/launchctl",
                &["bootout", &domain, &item.path],
                ExecOpts::default()
                    .with_timeout(Duration::from_secs(10))
                    .no_check_exit(),
            );
            match out {
                Ok(res)
                    if bootout_ok_to_trash(
                        res.status.success(),
                        res.status.code(),
                        &res.stderr_str,
                    ) => {}
                Ok(res) => {
                    skipped_agents.push(format!("{}: {}", item.name, res.stderr_str.trim()));
                    continue;
                }
                Err(e) => {
                    skipped_agents.push(format!("{}: {e}", item.name));
                    continue;
                }
            }
        }

        move_to_trash(&path, home)?;
        freed += item.size_bytes;
    }

    if !skipped_agents.is_empty() {
        return Err(format!(
            "Skipped trashing LaunchAgent(s) because bootout failed: {}",
            skipped_agents.join("; ")
        ));
    }

    Ok(freed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_third_party_bundle_id() {
        assert!(is_third_party_bundle_id("com.spotify.client"));
        assert!(is_third_party_bundle_id("com.google.Chrome.plist"));
        assert!(is_third_party_bundle_id("org.videolan.vlc.savedState"));
        assert!(!is_third_party_bundle_id("com.apple.Safari"));
        assert!(!is_third_party_bundle_id("com.apple.Finder.plist"));
        assert!(!is_third_party_bundle_id("plain_name"));
    }

    #[test]
    fn test_parse_launch_agent_target() {
        let plist_program = r#"
        <dict>
            <key>Label</key><string>test</string>
            <key>Program</key><string>/usr/local/bin/nonexistent_bin</string>
        </dict>
        "#;
        assert_eq!(
            parse_launch_agent_target(plist_program).as_deref(),
            Some("/usr/local/bin/nonexistent_bin")
        );

        let plist_args = r#"
        <dict>
            <key>Label</key><string>test</string>
            <key>ProgramArguments</key>
            <array>
                <string>/opt/homebrew/bin/orphan_daemon</string>
                <string>--flag</string>
            </array>
        </dict>
        "#;
        assert_eq!(
            parse_launch_agent_target(plist_args).as_deref(),
            Some("/opt/homebrew/bin/orphan_daemon")
        );
    }

    #[test]
    fn test_is_third_party_bundle_id_strict_and_allowlisted() {
        assert!(is_third_party_bundle_id("com.acme.DeletedApp"));
        assert!(!is_third_party_bundle_id("foo.bar"));
        assert!(!is_third_party_bundle_id("v1.2.3"));
        assert!(!is_third_party_bundle_id("com.github.cli"));
        assert!(!is_third_party_bundle_id("org.rust-lang.cargo"));
    }

    #[test]
    fn test_sparse_file_uses_allocated_blocks_not_apparent_len() {
        let tmp = std::env::temp_dir().join(format!("sr-ghost-sparse-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        let sparse = tmp.join("sparse.bin");
        let f = fs::File::create(&sparse).unwrap();
        f.set_len(16 * 1024 * 1024).unwrap();
        let (size, _) = path_size_and_mtime(&sparse);
        assert!(
            size < 1024 * 1024,
            "sparse file must measure allocated blocks, got {size}"
        );
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_cask_json_resolves_app_bundle_id_not_cask_token() {
        let tmp = std::env::temp_dir().join(format!("sr-ghost-cask-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        let apps = tmp.join("Applications");
        let app_plist = apps.join("Raycast.app/Contents/Info.plist");
        fs::create_dir_all(app_plist.parent().unwrap()).unwrap();
        fs::write(
            &app_plist,
            r#"<plist><dict><key>CFBundleIdentifier</key><string>com.raycast.macos</string></dict></plist>"#,
        )
        .unwrap();

        let json = r#"{
            "casks": [{
                "token": "raycast",
                "installed": "1.80.0",
                "artifacts": [{ "app": ["Raycast.app"] }]
            }]
        }"#;
        let ids = installed_bundle_ids_in(&[&apps], None, Some(json));
        assert!(ids.contains("com.raycast.macos"));
        assert!(
            !ids.contains("raycast"),
            "cask token must not be inserted into bundle ID set"
        );
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_bootout_classification() {
        assert!(bootout_ok_to_trash(true, Some(0), ""));
        assert!(bootout_ok_to_trash(
            false,
            Some(3),
            "Boot-out failed: 3: No such process"
        ));
        assert!(bootout_ok_to_trash(
            false,
            Some(5),
            "Could not find specified service"
        ));
        assert!(!bootout_ok_to_trash(
            false,
            Some(1),
            "Operation not permitted"
        ));
        assert!(!bootout_ok_to_trash(false, None, "Permission denied"));
    }
}
