// Application Uninstaller for Mac Clean (P9.6 / Phase 7).
// Discovers installed applications and groups all related artifacts by bundle identifier:
// bundle (.app), Application Support, Caches, Preferences, Containers, Group Containers,
// Saved Application State, HTTPStorages, WebKit, and LaunchAgents.
// Trashing is guarded by native confirmation dialog and native trash execution.

use crate::services::maclean::clean::{move_to_trash, refuse_reason};
use crate::services::maclean::ghost::extract_bundle_id;
use crate::services::maclean::store::Rules;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AppArtifactKind {
    Bundle,
    ApplicationSupport,
    Caches,
    Preferences,
    Containers,
    GroupContainers,
    SavedState,
    HttpStorage,
    WebKit,
    LaunchAgent,
    Logs,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppArtifact {
    pub path: String,
    pub kind: AppArtifactKind,
    pub size_bytes: u64,
    pub is_safe: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApp {
    pub name: String,
    pub bundle_id: String,
    pub app_path: String,
    pub version: Option<String>,
    pub is_system: bool,
    pub bundle_size_bytes: u64,
    pub total_size_bytes: u64,
    pub artifacts: Vec<AppArtifact>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallerReport {
    pub apps: Vec<InstalledApp>,
    pub total_reclaimable_bytes: u64,
}

/// Recursively computes directory size without following symlinks.
pub fn path_size(path: &Path) -> u64 {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return 0;
    };
    if meta.is_file() || meta.file_type().is_symlink() {
        return meta.len();
    }
    let mut total = 0u64;
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    for entry in entries.flatten() {
        total += path_size(&entry.path());
    }
    total
}

/// Extracts CFBundleShortVersionString from Info.plist
pub fn extract_app_version(app_path: &Path) -> Option<String> {
    let plist_path = app_path.join("Contents").join("Info.plist");
    let content = fs::read_to_string(plist_path).ok()?;
    let key_idx = content.find("CFBundleShortVersionString")?;
    let rem = &content[key_idx..];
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

/// Discovers all related footprint artifacts for a given `.app` bundle.
pub fn analyze_app(app_path: &Path, home: &Path) -> Option<InstalledApp> {
    if !app_path.is_dir() || app_path.extension().and_then(|ext| ext.to_str()) != Some("app") {
        return None;
    }
    let bundle_id = extract_bundle_id(app_path)?;
    let app_name = app_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Unknown".to_string());
    let version = extract_app_version(app_path);
    let is_system = app_path.starts_with("/System");

    let bundle_size = path_size(app_path);
    let mut artifacts = Vec::new();

    artifacts.push(AppArtifact {
        path: app_path.to_string_lossy().to_string(),
        kind: AppArtifactKind::Bundle,
        size_bytes: bundle_size,
        is_safe: !is_system,
    });

    let library = home.join("Library");

    // Helper to probe and record candidate locations
    let mut probe_artifact = |dir: PathBuf, kind: AppArtifactKind, is_safe: bool| {
        if dir.exists() {
            let size = path_size(&dir);
            artifacts.push(AppArtifact {
                path: dir.to_string_lossy().to_string(),
                kind,
                size_bytes: size,
                is_safe,
            });
        }
    };

    // 1. Application Support
    probe_artifact(
        library.join("Application Support").join(&bundle_id),
        AppArtifactKind::ApplicationSupport,
        true,
    );
    probe_artifact(
        library.join("Application Support").join(&app_name),
        AppArtifactKind::ApplicationSupport,
        true,
    );

    // 2. Caches
    probe_artifact(
        library.join("Caches").join(&bundle_id),
        AppArtifactKind::Caches,
        true,
    );
    probe_artifact(
        library.join("Caches").join(&app_name),
        AppArtifactKind::Caches,
        true,
    );

    // 3. Preferences (.plist)
    probe_artifact(
        library
            .join("Preferences")
            .join(format!("{bundle_id}.plist")),
        AppArtifactKind::Preferences,
        true,
    );

    // 4. Containers
    probe_artifact(
        library.join("Containers").join(&bundle_id),
        AppArtifactKind::Containers,
        true,
    );

    // 5. Group Containers matching bundle id
    if let Ok(entries) = fs::read_dir(library.join("Group Containers")) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = p.file_name().unwrap_or_default().to_string_lossy();
            if name.contains(&bundle_id) {
                probe_artifact(p, AppArtifactKind::GroupContainers, true);
            }
        }
    }

    // 6. Saved Application State
    probe_artifact(
        library
            .join("Saved Application State")
            .join(format!("{bundle_id}.savedState")),
        AppArtifactKind::SavedState,
        true,
    );

    // 7. HTTPStorages
    probe_artifact(
        library.join("HTTPStorages").join(&bundle_id),
        AppArtifactKind::HttpStorage,
        true,
    );

    // 8. WebKit
    probe_artifact(
        library.join("WebKit").join(&bundle_id),
        AppArtifactKind::WebKit,
        true,
    );

    // 9. LaunchAgents
    probe_artifact(
        library
            .join("LaunchAgents")
            .join(format!("{bundle_id}.plist")),
        AppArtifactKind::LaunchAgent,
        true,
    );
    probe_artifact(
        Path::new("/Library/LaunchAgents").join(format!("{bundle_id}.plist")),
        AppArtifactKind::LaunchAgent,
        true,
    );

    // 10. Logs
    probe_artifact(
        library.join("Logs").join(&bundle_id),
        AppArtifactKind::Logs,
        true,
    );
    probe_artifact(
        library.join("Logs").join(&app_name),
        AppArtifactKind::Logs,
        true,
    );

    let total_size: u64 = artifacts.iter().map(|a| a.size_bytes).sum();

    Some(InstalledApp {
        name: app_name,
        bundle_id,
        app_path: app_path.to_string_lossy().to_string(),
        version,
        is_system,
        bundle_size_bytes: bundle_size,
        total_size_bytes: total_size,
        artifacts,
    })
}

/// Scans standard app folders (/Applications, ~/Applications) for third-party uninstallation candidates.
pub fn scan_installed_apps(home: &Path) -> UninstallerReport {
    let mut apps = Vec::new();
    let roots = [Path::new("/Applications"), &home.join("Applications")];

    for root in roots {
        if !root.exists() {
            continue;
        }
        let Ok(entries) = fs::read_dir(root) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() && p.extension().is_some_and(|ext| ext == "app") {
                if let Some(app) = analyze_app(&p, home) {
                    if !app.is_system {
                        apps.push(app);
                    }
                }
            }
        }
    }

    apps.sort_by_key(|a| std::cmp::Reverse(a.total_size_bytes));
    let total_reclaimable_bytes = apps.iter().map(|a| a.total_size_bytes).sum();

    UninstallerReport {
        apps,
        total_reclaimable_bytes,
    }
}

/// Uninstalls an application by moving the bundle and its selected artifacts to Trash.
pub fn uninstall_app(
    app_path: &Path,
    artifact_paths: &[String],
    home: &Path,
    rules: &Rules,
) -> Result<u64, String> {
    if !app_path.exists() || !app_path.to_string_lossy().ends_with(".app") {
        return Err("Target is not a valid application bundle.".into());
    }
    if app_path.starts_with("/System") {
        return Err("Cannot uninstall system-protected applications.".into());
    }

    let mut freed_bytes = 0u64;

    for path_str in artifact_paths {
        let p = Path::new(path_str);
        if !p.exists() {
            continue;
        }
        if p != app_path {
            if let Some(why) = refuse_reason(p, home, rules) {
                return Err(format!("Artifact '{}' refused: {why}", p.display()));
            }
        }

        let size = path_size(p);
        move_to_trash(p, home)?;
        freed_bytes += size;
    }

    Ok(freed_bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_uninstaller_detects_app_and_artifacts() {
        let tmp = std::env::temp_dir().join(format!("test_uninstaller_{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();

        let home = tmp.join("home");
        let app = tmp.join("DemoApp.app");
        let contents = app.join("Contents");
        fs::create_dir_all(&contents).unwrap();

        let plist_content = r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleIdentifier</key>
    <string>com.example.demoapp</string>
    <key>CFBundleShortVersionString</key>
    <string>1.2.3</string>
</dict>
</plist>"#;
        fs::write(contents.join("Info.plist"), plist_content).unwrap();
        fs::write(contents.join("binary"), vec![0u8; 100_000]).unwrap();

        // Create artifacts in home/Library
        let caches = home.join("Library/Caches/com.example.demoapp");
        fs::create_dir_all(&caches).unwrap();
        fs::write(caches.join("cache.db"), vec![0u8; 50_000]).unwrap();

        let app_support = home.join("Library/Application Support/com.example.demoapp");
        fs::create_dir_all(&app_support).unwrap();
        fs::write(app_support.join("data.json"), vec![0u8; 25_000]).unwrap();

        let analyzed = analyze_app(&app, &home).expect("app analyzed");
        assert_eq!(analyzed.name, "DemoApp");
        assert_eq!(analyzed.bundle_id, "com.example.demoapp");
        assert_eq!(analyzed.version.as_deref(), Some("1.2.3"));
        assert!(analyzed.artifacts.len() >= 3); // Bundle, Caches, AppSupport
        assert!(analyzed.total_size_bytes >= 175_000);

        let _ = fs::remove_dir_all(&tmp);
    }
}
