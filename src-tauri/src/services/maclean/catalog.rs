// The cleanup catalog: the script's items (plus two improvements), each with
// how it's measured and when it must be skipped. Only regenerable caches,
// logs and build output. Cleaning lands in P2 and reuses `paths_of` here, so
// what is measured is exactly what would be deleted.

pub mod registry;

use self::registry::SafetyClass;
use super::index::{dir_bytes_or_walk, StorageIndex};
use super::measure;
use super::store::Rules;
use super::tools;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::time::{Duration, SystemTime};

const TOOL_TIMEOUT: Duration = Duration::from_secs(30);

pub const ITEM_IDS: [&str; 23] = [
    "npm",
    "pnpm",
    "yarn",
    "pip",
    "chrome",
    "vscode",
    "antigravity",
    "logs",
    "docker_installer",
    "docker_cache",
    "docker_images",
    "brew",
    "next",
    "xcode",
    "simulators",
    "gradle",
    "cocoapods",
    "flutter",
    "xcode_devices",
    "android_images",
    "pub_cache",
    "old_installers",
    "old_screenshots",
];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanItem {
    pub id: &'static str,
    pub label: String,
    pub bytes: u64,
    /// Why it can't be cleaned right now (e.g. "Chrome is open"), or `None`.
    pub skip: Option<String>,
    /// Ticked in the plan by default. Only the unused-images item isn't.
    pub default_selected: bool,
    /// Optional honest line under the label.
    pub note: Option<String>,
    /// What exactly is in it: folders or image names, with sizes.
    pub detail: Vec<String>,
    #[serde(default = "default_safety_class")]
    pub safety_class: SafetyClass,
    #[serde(default)]
    pub rebuild_cost: Option<String>,
}

fn default_safety_class() -> SafetyClass {
    SafetyClass::SafeCache
}

pub fn item_safety_class(id: &str) -> SafetyClass {
    match id {
        "chrome" | "logs" | "docker_installer" | "old_installers" | "docker_cache" => {
            SafetyClass::SafeCache
        }
        "old_screenshots" => SafetyClass::Personal,
        "docker_images" | "simulators" | "xcode_devices" | "android_images" => {
            SafetyClass::ContainerVm
        }
        _ => SafetyClass::Rebuildable,
    }
}

pub fn item_rebuild_cost(id: &str, bytes: u64) -> Option<String> {
    match id {
        "chrome" | "logs" | "docker_installer" | "old_installers" => {
            Some("Zero rebuild cost · safe cache".into())
        }
        "docker_cache" => {
            Some("Next docker build will re-download base images / re-run layers".into())
        }
        "npm" | "pnpm" | "yarn" | "pip" | "cocoapods" | "pub_cache" | "flutter" => Some(format!(
            "Next install will re-download packages from registry ({})",
            crate::services::maclean::disk::format_bytes(bytes)
        )),
        "next" | "xcode" | "gradle" => {
            Some("Next compilation will rebuild build artifacts from source".into())
        }
        "docker_images" => Some("Next container launch may need to pull images again".into()),
        "simulators" | "xcode_devices" | "android_images" => {
            Some("Next emulation test will re-create runtimes".into())
        }
        "old_screenshots" => Some("Personal media · moved to Trash (put back available)".into()),
        _ => None,
    }
}

/// Everything item measurement needs, resolved once per scan.
pub struct Env<'a> {
    pub home: PathBuf,
    pub brew_prefix: Option<String>,
    pub rules: &'a Rules,
    pub now: SystemTime,
    pub cancel: &'a AtomicBool,
    pub index: Option<&'a StorageIndex>,
}

impl Env<'_> {
    pub fn h(&self, rel: &str) -> PathBuf {
        self.home.join(rel)
    }

    pub fn tilde(&self, p: &Path) -> String {
        p.strip_prefix(&self.home)
            .map(|r| format!("~/{}", r.display()))
            .unwrap_or_else(|_| p.display().to_string())
    }
}

const VSCODE: &str = "Library/Application Support/Code";
const ANTIGRAVITY: &str = "Library/Application Support/Antigravity IDE";
const EDITOR_CACHES: [&str; 6] = [
    "Cache",
    "CachedData",
    "CachedExtensionVSIXs",
    "Code Cache",
    "GPUCache",
    "logs",
];

/// The fixed directories behind path-based items (None for tool-based ones).
pub fn paths_of(id: &str, env: &Env) -> Option<Vec<PathBuf>> {
    let under =
        |base: &str, subs: &[&str]| subs.iter().map(|s| env.h(&format!("{base}/{s}"))).collect();
    Some(match id {
        "npm" => under(".npm", &["_cacache", "_npx", "_logs"]),
        "pnpm" => vec![env.h("Library/pnpm/store")],
        "yarn" => vec![env.h("Library/Caches/Yarn")],
        "pip" => vec![env.h("Library/Caches/pip")],
        "chrome" => vec![env.h("Library/Caches/Google/Chrome")],
        "vscode" => under(VSCODE, &EDITOR_CACHES),
        "antigravity" => {
            let mut v: Vec<PathBuf> = under(
                ANTIGRAVITY,
                &["Cache", "CachedData", "Code Cache", "GPUCache", "logs"],
            );
            v.push(env.h(".gemini/antigravity/browser_recordings"));
            v
        }
        "docker_installer" => vec![env.h("Library/Application Support/com.docker.install")],
        "xcode" => vec![env.h("Library/Developer/Xcode/DerivedData")],
        "gradle" => vec![env.h(".gradle/caches")],
        "cocoapods" => vec![env.h("Library/Caches/CocoaPods")],
        "pub_cache" => vec![env.h(".pub-cache")],
        _ => return None,
    })
}

fn label_of(id: &str, rules: &Rules) -> String {
    match id {
        "npm" => "npm cache".into(),
        "pnpm" => "pnpm store (unused packages)".into(),
        "yarn" => "Yarn cache".into(),
        "pip" => "pip cache".into(),
        "chrome" => "Chrome cache".into(),
        "vscode" => "VS Code caches & logs".into(),
        "antigravity" => "Antigravity caches".into(),
        "logs" => format!("App logs older than {} days", rules.log_age_days),
        "docker_installer" => "Docker installer leftovers".into(),
        "docker_cache" => "Docker build cache & untagged images".into(),
        "docker_images" => "Unused Docker images".into(),
        "brew" => "Homebrew old versions & cache".into(),
        "next" => "Idle Next.js builds (.next)".into(),
        "xcode" => "Xcode DerivedData".into(),
        "simulators" => "Unavailable iOS simulators".into(),
        "gradle" => "Gradle caches".into(),
        "cocoapods" => "CocoaPods cache".into(),
        "flutter" => "Idle Flutter builds (build/)".into(),
        "xcode_devices" => "Old iOS DeviceSupport".into(),
        "android_images" => "Unreferenced Android system images".into(),
        "pub_cache" => "Pub cache (report only)".into(),
        "old_installers" => "Old installers in Downloads (> 30d)".into(),
        "old_screenshots" => "Old screenshots & screen recordings (> 30d)".into(),
        _ => id.into(),
    }
}

// --- Docker -----------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DockerImage {
    pub id: String,
    pub name: String,
    /// What removing it frees: layers no other image shares.
    pub unique_bytes: u64,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct DockerUsage {
    pub installed: bool,
    pub running: bool,
    pub build_cache_reclaimable: u64,
    /// Images + containers + volumes + build cache, as Docker counts them.
    pub used_bytes: u64,
    pub dangling: Vec<DockerImage>,
    pub unused: Vec<DockerImage>,
}

fn bytes(v: &Value) -> u64 {
    v.as_str()
        .and_then(|s| crate::remote::parse::human_bytes(s.split_whitespace().next().unwrap_or("")))
        .unwrap_or(0)
}

/// `docker system df --format '{{json .}}'`: one object per type.
pub fn parse_docker_df(jsonl: &str) -> (u64, u64) {
    let mut cache = 0;
    let mut used = 0;
    for v in jsonl
        .lines()
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
    {
        used += bytes(&v["Size"]);
        if v["Type"] == "Build Cache" {
            cache = bytes(&v["Reclaimable"]);
        }
    }
    (cache, used)
}

/// `docker system df -v`: images with how many containers (running or not)
/// use them. Untagged + unused = dangling (safe); tagged + unused = the
/// user's call (it might be a dev image they'd have to rebuild).
pub fn parse_docker_images(json: &str) -> (Vec<DockerImage>, Vec<DockerImage>) {
    let Ok(v) = serde_json::from_str::<Value>(json) else {
        return (vec![], vec![]);
    };
    let (mut dangling, mut unused) = (vec![], vec![]);
    for img in v["Images"].as_array().into_iter().flatten() {
        if img["Containers"].as_str().unwrap_or("1") != "0" {
            continue;
        }
        let repo = img["Repository"].as_str().unwrap_or("<none>");
        let tag = img["Tag"].as_str().unwrap_or("<none>");
        let d = DockerImage {
            id: img["ID"]
                .as_str()
                .unwrap_or("")
                .trim_start_matches("sha256:")
                .chars()
                .take(12)
                .collect(),
            name: if repo == "<none>" {
                "<untagged>".into()
            } else {
                format!("{repo}:{tag}")
            },
            unique_bytes: bytes(&img["UniqueSize"]),
        };
        if d.id.is_empty() {
            continue;
        }
        if repo == "<none>" {
            dangling.push(d)
        } else {
            unused.push(d)
        }
    }
    unused.sort_by_key(|i| std::cmp::Reverse(i.unique_bytes));
    (dangling, unused)
}

pub fn docker_usage(env: &Env) -> DockerUsage {
    let Some(bin) = tools::find_bin("docker", &env.home, env.brew_prefix.as_deref()) else {
        return DockerUsage::default();
    };
    let mut u = DockerUsage {
        installed: true,
        ..Default::default()
    };
    let Some(df) = tools::output(
        &bin,
        &["system", "df", "--format", "{{json .}}"],
        TOOL_TIMEOUT,
    ) else {
        return u; // installed, daemon not running
    };
    u.running = true;
    (u.build_cache_reclaimable, u.used_bytes) = parse_docker_df(&df);
    if let Some(v) = tools::output(
        &bin,
        &["system", "df", "-v", "--format", "{{json .}}"],
        TOOL_TIMEOUT,
    ) {
        (u.dangling, u.unused) = parse_docker_images(&v);
    }
    u
}

// --- Homebrew ------------------------------------------------------------------

/// `brew cleanup -n`: "==> This operation would free approximately 14.1MB of disk space."
pub fn parse_brew_cleanup(out: &str) -> u64 {
    out.lines()
        .find(|l| l.contains("approximately"))
        .and_then(|l| {
            l.split_whitespace()
                .find(|w| w.ends_with('B') && w.starts_with(|c: char| c.is_ascii_digit()))
        })
        .and_then(crate::remote::parse::human_bytes)
        .unwrap_or(0)
}

// --- project scans ------------------------------------------------------------

/// Directories named `name` under the roots: not descending into
/// node_modules, .git or a match, depth-limited. Protected paths dropped.
pub fn find_dirs(roots: &[PathBuf], name: &str, rules: &Rules, max_depth: usize) -> Vec<PathBuf> {
    fn go(dir: &Path, name: &str, depth: usize, max: usize, out: &mut Vec<PathBuf>) {
        if depth > max {
            return;
        }
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        for e in rd.flatten() {
            let Ok(ft) = e.file_type() else { continue };
            if !ft.is_dir() {
                continue;
            }
            let n = e.file_name();
            let p = e.path();
            if n == name {
                out.push(p);
            } else if n != "node_modules" && n != ".git" {
                go(&p, name, depth + 1, max, out);
            }
        }
    }
    let mut out = Vec::new();
    for r in roots {
        go(r, name, 0, max_depth, &mut out);
    }
    out.retain(|p| !rules.is_protected(p));
    out
}

/// `.next` folders whose project hasn't been touched within the idle window.
pub fn idle_next_dirs(env: &Env) -> Vec<PathBuf> {
    find_dirs(&env.rules.roots(&env.home), ".next", env.rules, 8)
        .into_iter()
        .filter(|d| !measure::touched_within(d, env.rules.next_idle_days, env.now))
        .collect()
}

// --- the catalog ----------------------------------------------------------------

pub fn screenshot_dir(home: &Path) -> PathBuf {
    if let Ok(out) = crate::core::exec::run(
        "/usr/bin/defaults",
        &["read", "com.apple.screencapture", "location"],
        crate::core::exec::ExecOpts::default()
            .with_timeout(Duration::from_secs(5))
            .no_check_exit(),
    ) {
        if out.status.success() {
            let loc = out.stdout_str.trim().to_string();
            let p = PathBuf::from(&loc);
            if p.exists() {
                return p;
            }
        }
    }
    home.join("Desktop")
}

/// Inspect a `.zip` file's central directory (without extracting) to see if
/// it contains a top-level `<Name>.app/` macOS application bundle.
/// Fail-closed: unreadable, truncated, or malformed zips return `false`.
pub fn zip_contains_top_level_app(path: &Path) -> bool {
    use std::io::{Read, Seek, SeekFrom};

    let Ok(mut file) = std::fs::File::open(path) else {
        return false;
    };
    let Ok(file_len) = file.metadata().map(|m| m.len()) else {
        return false;
    };
    if file_len < 22 {
        return false;
    }

    let tail_len = file_len.min(65_557) as usize;
    if file
        .seek(SeekFrom::Start(file_len - tail_len as u64))
        .is_err()
    {
        return false;
    }
    let mut tail = vec![0u8; tail_len];
    if file.read_exact(&mut tail).is_err() {
        return false;
    }

    // Locate End of Central Directory (0x06054b50) backwards so zip comments work.
    let eocd_pos = (0..=tail.len() - 22)
        .rev()
        .find(|&i| &tail[i..i + 4] == b"PK\x05\x06");
    let Some(eocd_pos) = eocd_pos else {
        return false;
    };

    let u16_le = |b: &[u8]| u16::from_le_bytes([b[0], b[1]]);
    let u32_le = |b: &[u8]| u32::from_le_bytes([b[0], b[1], b[2], b[3]]);
    let u64_le = |b: &[u8]| u64::from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]);

    let mut cd_size = u32_le(&tail[eocd_pos + 12..eocd_pos + 16]) as u64;
    let mut cd_offset = u32_le(&tail[eocd_pos + 16..eocd_pos + 20]) as u64;

    // Handle Zip64 EOCD locator immediately preceding EOCD when 32-bit fields saturate.
    if (cd_size == u32::MAX as u64 || cd_offset == u32::MAX as u64) && eocd_pos >= 20 {
        let loc = &tail[eocd_pos - 20..eocd_pos];
        if &loc[0..4] == b"PK\x06\x07" {
            let z64_offset = u64_le(&loc[8..16]);
            if file.seek(SeekFrom::Start(z64_offset)).is_ok() {
                let mut z64 = [0u8; 56];
                if file.read_exact(&mut z64).is_ok() && &z64[0..4] == b"PK\x06\x06" {
                    cd_size = u64_le(&z64[40..48]);
                    cd_offset = u64_le(&z64[48..56]);
                }
            }
        }
    }

    // Cap central-directory read to 64 MiB and check bounds.
    if cd_size == 0 || cd_size > 64 * 1024 * 1024 || cd_offset.saturating_add(cd_size) > file_len {
        return false;
    }
    if file.seek(SeekFrom::Start(cd_offset)).is_err() {
        return false;
    }
    let mut cd = vec![0u8; cd_size as usize];
    if file.read_exact(&mut cd).is_err() {
        return false;
    }

    let mut pos = 0usize;
    while pos + 46 <= cd.len() {
        if &cd[pos..pos + 4] != b"PK\x01\x02" {
            break;
        }
        let name_len = u16_le(&cd[pos + 28..pos + 30]) as usize;
        let extra_len = u16_le(&cd[pos + 30..pos + 32]) as usize;
        let comment_len = u16_le(&cd[pos + 32..pos + 34]) as usize;
        let next = pos + 46 + name_len + extra_len + comment_len;
        if next > cd.len() {
            break;
        }
        let name = String::from_utf8_lossy(&cd[pos + 46..pos + 46 + name_len]);
        let clean = name.trim_start_matches("./");
        if let Some((top, _)) = clean.split_once('/') {
            if !top.is_empty()
                && !top.starts_with('.')
                && top != "__MACOSX"
                && top.to_ascii_lowercase().ends_with(".app")
            {
                return true;
            }
        }
        pos = next;
    }
    false
}

/// Only `.dmg`, `.pkg`, `.mpkg`, or `.zip` archives holding a top-level `.app/`.
pub fn is_installer_file(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase);
    match ext.as_deref() {
        Some("dmg" | "pkg" | "mpkg") => true,
        Some("zip") => zip_contains_top_level_app(path),
        _ => false,
    }
}

pub fn find_old_files<F: Fn(&Path) -> bool>(
    dir: &Path,
    age_days: u32,
    now: SystemTime,
    matcher: F,
) -> Vec<PathBuf> {
    let mut files = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return files;
    };
    let Some(cutoff) = now.checked_sub(Duration::from_secs(u64::from(age_days) * 86_400)) else {
        return files;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() && matcher(&path) {
            if let Ok(m) = entry.metadata() {
                if m.modified().is_ok_and(|t| t < cutoff) {
                    files.push(path);
                }
            }
        }
    }
    files.sort();
    files
}

pub fn old_installer_files(env: &Env) -> Vec<PathBuf> {
    find_old_files(&env.h("Downloads"), 30, env.now, is_installer_file)
}

pub fn old_screenshot_files(env: &Env) -> Vec<PathBuf> {
    let sdir = screenshot_dir(&env.home);
    find_old_files(&sdir, 30, env.now, |path| {
        path.file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|name| {
                name.starts_with("Screenshot") || name.starts_with("Screen Recording")
            })
    })
}

/// Normalized `system-images/<api>/<tag>/<abi>` references from `~/.android/avd/*.avd/config.ini`.
pub fn referenced_android_sysdirs(home: &Path) -> std::collections::BTreeSet<String> {
    let mut refs = std::collections::BTreeSet::new();
    let avd_root = home.join(".android/avd");
    let Ok(entries) = std::fs::read_dir(&avd_root) else {
        return refs;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_dir() || p.extension().and_then(|e| e.to_str()) != Some("avd") {
            continue;
        }
        let Ok(ini) = std::fs::read_to_string(p.join("config.ini")) else {
            continue;
        };
        for line in ini.lines() {
            let line = line.trim();
            if let Some((key, val)) = line.split_once('=') {
                if key.trim().starts_with("image.sysdir.") {
                    let norm = val.trim().replace('\\', "/");
                    let norm = norm.trim_matches('/');
                    let norm = norm.strip_prefix("system-images/").unwrap_or(norm);
                    if !norm.is_empty() {
                        refs.insert(norm.to_string());
                    }
                }
            }
        }
    }
    refs
}

pub struct AndroidImages {
    pub unused: Vec<PathBuf>,
    pub kept: Vec<String>,
}

/// Inspect `~/Library/Android/sdk/system-images/<api>/<tag>/<abi>` against AVD configs.
pub fn scan_android_images(env: &Env) -> AndroidImages {
    let referenced = referenced_android_sysdirs(&env.home);
    let base = env.h("Library/Android/sdk/system-images");
    let mut unused = Vec::new();
    let mut kept = Vec::new();

    let Ok(apis) = std::fs::read_dir(&base) else {
        return AndroidImages { unused, kept };
    };
    for api in apis.flatten() {
        let api_path = api.path();
        if !api_path.is_dir() {
            continue;
        }
        let api_name = api.file_name().to_string_lossy().into_owned();
        let Ok(tags) = std::fs::read_dir(&api_path) else {
            continue;
        };
        for tag in tags.flatten() {
            let tag_path = tag.path();
            if !tag_path.is_dir() {
                continue;
            }
            let tag_name = tag.file_name().to_string_lossy().into_owned();
            let Ok(abis) = std::fs::read_dir(&tag_path) else {
                continue;
            };
            for abi in abis.flatten() {
                let abi_path = abi.path();
                if !abi_path.is_dir() {
                    continue;
                }
                let abi_name = abi.file_name().to_string_lossy().into_owned();
                let rel = format!("{api_name}/{tag_name}/{abi_name}");
                if referenced.contains(&rel) {
                    kept.push(rel);
                } else {
                    unused.push(abi_path);
                }
            }
        }
    }
    unused.sort();
    kept.sort();
    AndroidImages { unused, kept }
}

pub fn old_xcode_devices(env: &Env) -> Vec<PathBuf> {
    let base = env.h("Library/Developer/Xcode/iOS DeviceSupport");
    let Ok(entries) = std::fs::read_dir(&base) else {
        return Vec::new();
    };
    let mut dirs: Vec<(PathBuf, SystemTime)> = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let mtime = entry
                .metadata()
                .and_then(|m| m.modified())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            dirs.push((path, mtime));
        }
    }
    dirs.sort_by_key(|(_, t)| *t);
    // Keep the newest 2
    if dirs.len() > 2 {
        let remove_count = dirs.len() - 2;
        dirs.into_iter()
            .take(remove_count)
            .map(|(p, _)| p)
            .collect()
    } else {
        Vec::new()
    }
}

pub fn idle_flutter_dirs(env: &Env) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    let roots = env.rules.roots(&env.home);
    let cutoff = env.now - Duration::from_secs(u64::from(env.rules.next_idle_days) * 86_400);
    for root in roots {
        let Ok(entries) = std::fs::read_dir(&root) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() && p.join("pubspec.yaml").is_file() {
                let build_dir = p.join("build");
                if build_dir.is_dir() {
                    let fresh = std::fs::metadata(&build_dir)
                        .and_then(|m| m.modified())
                        .is_ok_and(|t| t >= cutoff);
                    if !fresh {
                        dirs.push(build_dir);
                    }
                }
            }
        }
    }
    dirs
}

pub fn skip_for(
    id: &str,
    env: &Env,
    docker: &DockerUsage,
    brew_bin: Option<&Path>,
) -> Option<String> {
    let open = |app: &str, what: &str| tools::app_running(app).then(|| format!("{what} is open"));
    match id {
        "gradle" => {
            if tools::app_running("java") || tools::app_running("gradle") {
                Some("Java or Gradle daemon is running".into())
            } else {
                None
            }
        }
        "pub_cache" => Some("Report only: clean with `dart pub cache clean`".into()),
        "xcode_devices" => open("Xcode", "Xcode"),
        "chrome" => open("Google Chrome", "Chrome"),
        "vscode" => open("Visual Studio Code", "VS Code"),
        "antigravity" => open("Antigravity IDE", "Antigravity"),
        "xcode" => open("Xcode", "Xcode"),
        "simulators" => {
            if !super::explore::xcode_installed() {
                Some("Xcode not installed".into())
            } else {
                open("Xcode", "Xcode")
            }
        }
        "pnpm" => tools::find_bin("pnpm", &env.home, env.brew_prefix.as_deref())
            .is_none()
            .then(|| "pnpm not found".into()),
        "brew" => brew_bin.is_none().then(|| "Homebrew not installed".into()),
        "docker_cache" | "docker_images" => {
            if !docker.installed {
                Some("Docker not installed".into())
            } else if !docker.running {
                Some("Docker isn't running".into())
            } else {
                None
            }
        }
        "docker_installer" => {
            let p = env.h("Library/Application Support/com.docker.install");
            let fresh = std::fs::metadata(&p)
                .and_then(|m| m.modified())
                .is_ok_and(|t| {
                    env.now.duration_since(t).unwrap_or_default() < Duration::from_secs(86_400)
                });
            fresh.then(|| "Docker update may be in progress".into())
        }
        _ => None,
    }
}

pub fn brew_bin(env: &Env) -> Option<PathBuf> {
    env.brew_prefix
        .as_deref()
        .map(|p| Path::new(p).join("bin/brew"))
        .filter(|p| p.is_file())
}

fn measure_list_entries(paths: &[PathBuf], env: &Env, detail: &mut Vec<String>) -> Option<u64> {
    let mut total = 0;
    for p in paths {
        let b = dir_bytes_or_walk(env.index, &[p.as_path()], &[], env.cancel)?;
        detail.push(format!(
            "{} · {}",
            env.tilde(p),
            crate::doctor::vscode::fmt_mb(b)
        ));
        total += b;
    }
    Some(total)
}

/// Measure one item. `None` = cancelled.
pub fn measure_item(id: &'static str, env: &Env, docker: &DockerUsage) -> Option<CleanItem> {
    let brew_bin = brew_bin(env);
    let mut detail = Vec::new();
    let mut note = None;
    let bytes = if let Some(paths) = paths_of(id, env) {
        let refs: Vec<&Path> = paths.iter().map(PathBuf::as_path).collect();
        dir_bytes_or_walk(env.index, &refs, &[], env.cancel)?
    } else {
        match id {
            "logs" => {
                measure::old_files_bytes(&env.h("Library/Logs"), env.rules.log_age_days, env.now)
            }
            "docker_cache" => {
                let dangling: u64 = docker.dangling.iter().map(|i| i.unique_bytes).sum();
                docker.build_cache_reclaimable + dangling
            }
            "docker_images" => {
                detail = docker
                    .unused
                    .iter()
                    .map(|i| {
                        format!(
                            "{} · {}",
                            i.name,
                            crate::doctor::vscode::fmt_mb(i.unique_bytes)
                        )
                    })
                    .collect();
                note = Some(
                    "Images no container uses. Tick only the ones you can pull or rebuild.".into(),
                );
                docker.unused.iter().map(|i| i.unique_bytes).sum()
            }
            "brew" => brew_bin
                .as_deref()
                .and_then(|b| tools::output(b, &["cleanup", "-n", "--prune=all"], TOOL_TIMEOUT))
                .map_or(0, |o| parse_brew_cleanup(&o)),
            "next" => measure_list_entries(&idle_next_dirs(env), env, &mut detail)?,
            "simulators" => {
                measure_list_entries(&super::explore::unavailable_simulators(), env, &mut detail)?
            }
            "flutter" => measure_list_entries(&idle_flutter_dirs(env), env, &mut detail)?,
            "xcode_devices" => {
                note = Some("Keeps the newest 2 device runtimes; older ones are removed.".into());
                measure_list_entries(&old_xcode_devices(env), env, &mut detail)?
            }
            "android_images" => {
                let scan = scan_android_images(env);
                note = Some(if scan.kept.is_empty() {
                    "No AVDs reference these system images.".into()
                } else {
                    format!("Kept (used by AVDs): {}", scan.kept.join(", "))
                });
                measure_list_entries(&scan.unused, env, &mut detail)?
            }
            "old_installers" => {
                note = Some(
                    "Installers (.dmg, .pkg, .mpkg, or .app zips) older than 30 days. Moved to Trash, never permanently deleted."
                        .into(),
                );
                measure_list_entries(&old_installer_files(env), env, &mut detail)?
            }
            "old_screenshots" => {
                note = Some(
                    "Screenshots older than 30 days. Moved to Trash, never permanently deleted."
                        .into(),
                );
                measure_list_entries(&old_screenshot_files(env), env, &mut detail)?
            }
            _ => 0,
        }
    };
    if id == "pnpm" {
        note =
            Some("Pruned with `pnpm store prune`: packages your projects still use stay.".into());
    }
    let sc = item_safety_class(id);
    let rc = item_rebuild_cost(id, bytes);
    Some(CleanItem {
        id,
        label: label_of(id, env.rules),
        bytes,
        skip: skip_for(id, env, docker, brew_bin.as_deref()),
        default_selected: !matches!(
            id,
            "docker_images"
                | "xcode_devices"
                | "android_images"
                | "pub_cache"
                | "old_installers"
                | "old_screenshots"
        ),
        note,
        detail,
        safety_class: sc,
        rebuild_cost: rc,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(name: &str) -> String {
        std::fs::read_to_string(format!(
            "{}/../fixtures/maclean/{name}",
            env!("CARGO_MANIFEST_DIR")
        ))
        .unwrap()
    }

    #[test]
    fn docker_summary_and_build_cache() {
        let (cache, used) = parse_docker_df(&fixture("docker-system-df.jsonl"));
        assert_eq!(cache, 12_570_000_000);
        assert!(used > cache);
        assert_eq!(parse_docker_df("not json"), (0, 0));
    }

    #[test]
    fn docker_images_in_use_are_never_offered() {
        let raw = fixture("docker-system-df-v.json");
        let (dangling, unused) = parse_docker_images(&raw);
        assert!(
            dangling.is_empty() && unused.is_empty(),
            "every image here backs a container"
        );

        // The rule itself: flip one tagged image and one to untagged.
        let mut v: Value = serde_json::from_str(&raw).unwrap();
        v["Images"][3]["Containers"] = "0".into();
        v["Images"][0]["Containers"] = "0".into();
        v["Images"][0]["Repository"] = "<none>".into();
        let (dangling, unused) = parse_docker_images(&v.to_string());
        assert_eq!(unused.len(), 1);
        assert_eq!(unused[0].name, "docker:29-dind");
        assert_eq!(unused[0].id, "3e5756e2b6da");
        assert_eq!(unused[0].unique_bytes, 443_900_000);
        assert_eq!(dangling.len(), 1);
        assert_eq!(dangling[0].name, "<untagged>");
    }

    #[test]
    fn brew_cleanup_dry_run_size() {
        assert_eq!(
            parse_brew_cleanup(&fixture("brew-cleanup-dry.txt")),
            14_100_000
        );
        assert_eq!(parse_brew_cleanup("nothing to do"), 0);
    }

    fn tmp_home(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("maclean-cat-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn next_dirs_skip_protected_nested_and_node_modules() {
        let home = tmp_home("next");
        for p in [
            "Desktop/shop/.next/cache",
            "Desktop/Fameo/web/.next",
            "Desktop/shop/node_modules/pkg/.next",
            "Desktop/mono/apps/site/.next",
            "Desktop/shop/.git/.next",
        ] {
            std::fs::create_dir_all(home.join(p)).unwrap();
        }
        let rules = Rules::default();
        let found = find_dirs(&rules.roots(&home), ".next", &rules, 8);
        let mut rel: Vec<String> = found
            .iter()
            .map(|p| p.strip_prefix(&home).unwrap().display().to_string())
            .collect();
        rel.sort();
        assert_eq!(rel, ["Desktop/mono/apps/site/.next", "Desktop/shop/.next"]);
    }

    #[test]
    fn path_items_cover_the_scripts_folders() {
        let rules = Rules::default();
        let cancel = AtomicBool::new(false);
        let env = Env {
            home: PathBuf::from("/Users/me"),
            brew_prefix: None,
            rules: &rules,
            now: SystemTime::now(),
            cancel: &cancel,
            index: None,
        };
        let vs = paths_of("vscode", &env).unwrap();
        assert_eq!(vs.len(), 6);
        assert!(vs.contains(&PathBuf::from(
            "/Users/me/Library/Application Support/Code/Code Cache"
        )));
        assert_eq!(
            paths_of("npm", &env).unwrap(),
            ["_cacache", "_npx", "_logs"].map(|s| PathBuf::from(format!("/Users/me/.npm/{s}")))
        );
        assert!(paths_of("antigravity", &env)
            .unwrap()
            .contains(&PathBuf::from(
                "/Users/me/.gemini/antigravity/browser_recordings"
            )));
        assert!(
            paths_of("docker_cache", &env).is_none(),
            "tool-based items have no paths"
        );
        for id in ITEM_IDS {
            assert!(!label_of(id, &rules).is_empty());
        }
    }

    fn write_test_zip(path: &Path, entries: &[&str]) {
        use std::io::Write;
        let mut f = std::fs::File::create(path).unwrap();
        let mut cd = Vec::new();
        let mut offset = 0u32;
        for name in entries {
            let name_bytes = name.as_bytes();
            let nlen = name_bytes.len() as u16;
            // Local file header
            f.write_all(&0x0403_4b50u32.to_le_bytes()).unwrap();
            f.write_all(&20u16.to_le_bytes()).unwrap();
            f.write_all(&0u16.to_le_bytes()).unwrap();
            f.write_all(&0u16.to_le_bytes()).unwrap();
            f.write_all(&0u16.to_le_bytes()).unwrap();
            f.write_all(&0u16.to_le_bytes()).unwrap();
            f.write_all(&0u32.to_le_bytes()).unwrap();
            f.write_all(&0u32.to_le_bytes()).unwrap();
            f.write_all(&0u32.to_le_bytes()).unwrap();
            f.write_all(&nlen.to_le_bytes()).unwrap();
            f.write_all(&0u16.to_le_bytes()).unwrap();
            f.write_all(name_bytes).unwrap();
            // Central directory header
            cd.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
            cd.extend_from_slice(&20u16.to_le_bytes());
            cd.extend_from_slice(&20u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&nlen.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&offset.to_le_bytes());
            cd.extend_from_slice(name_bytes);
            offset += 30 + name_bytes.len() as u32;
        }
        let cd_offset = offset;
        let cd_size = cd.len() as u32;
        f.write_all(&cd).unwrap();
        f.write_all(&0x0605_4b50u32.to_le_bytes()).unwrap();
        f.write_all(&0u16.to_le_bytes()).unwrap();
        f.write_all(&0u16.to_le_bytes()).unwrap();
        f.write_all(&(entries.len() as u16).to_le_bytes()).unwrap();
        f.write_all(&(entries.len() as u16).to_le_bytes()).unwrap();
        f.write_all(&cd_size.to_le_bytes()).unwrap();
        f.write_all(&cd_offset.to_le_bytes()).unwrap();
        f.write_all(&0u16.to_le_bytes()).unwrap();
    }

    #[test]
    fn old_installers_ignores_personal_zips_and_matches_app_zips() {
        let h = tmp_home("installers");
        let dl = h.join("Downloads");
        std::fs::create_dir_all(&dl).unwrap();
        std::fs::write(dl.join("Docker.dmg"), vec![1u8; 4096]).unwrap();
        std::fs::write(dl.join("Node.pkg"), vec![1u8; 4096]).unwrap();
        std::fs::write(dl.join("Tool.mpkg"), vec![1u8; 4096]).unwrap();
        write_test_zip(
            &dl.join("personal-backup.zip"),
            &["notes/todo.txt", "photos/a.jpg"],
        );
        write_test_zip(
            &dl.join("Raycast.zip"),
            &["Raycast.app/", "Raycast.app/Contents/Info.plist"],
        );
        let rules = Rules::default();
        let cancel = AtomicBool::new(false);
        let env = Env {
            home: h.clone(),
            brew_prefix: None,
            rules: &rules,
            now: SystemTime::now() + Duration::from_secs(45 * 86_400),
            cancel: &cancel,
            index: None,
        };
        let item = measure_item("old_installers", &env, &DockerUsage::default()).unwrap();
        let joined = item.detail.join("\n");
        assert!(joined.contains("Docker.dmg"), "{joined}");
        assert!(joined.contains("Node.pkg"), "{joined}");
        assert!(joined.contains("Tool.mpkg"), "{joined}");
        assert!(joined.contains("Raycast.zip"), "{joined}");
        assert!(
            !joined.contains("personal-backup.zip"),
            "personal zip must never be flagged as installer: {joined}"
        );
        let _ = std::fs::remove_dir_all(&h);
    }

    #[test]
    fn android_images_keeps_avd_referenced_images_and_cleans_only_unreferenced() {
        let h = tmp_home("android-imgs");
        let avd = h.join(".android/avd/Pixel_8.avd");
        std::fs::create_dir_all(&avd).unwrap();
        std::fs::write(
            avd.join("config.ini"),
            "AvdId=Pixel_8\nimage.sysdir.1=system-images/android-34/google_apis/arm64-v8a/\n",
        )
        .unwrap();
        let kept = h.join("Library/Android/sdk/system-images/android-34/google_apis/arm64-v8a");
        let unused_same_api =
            h.join("Library/Android/sdk/system-images/android-34/google_apis/x86_64");
        let unused_old = h.join("Library/Android/sdk/system-images/android-33/default/arm64-v8a");
        for d in [&kept, &unused_same_api, &unused_old] {
            std::fs::create_dir_all(d).unwrap();
            std::fs::write(d.join("system.img"), vec![7u8; 65_536]).unwrap();
        }
        let rules = Rules::default();
        let cancel = AtomicBool::new(false);
        let env = Env {
            home: h.clone(),
            brew_prefix: None,
            rules: &rules,
            now: SystemTime::now(),
            cancel: &cancel,
            index: None,
        };
        let item = measure_item("android_images", &env, &DockerUsage::default()).unwrap();
        assert_eq!(item.label, "Unreferenced Android system images");
        let note = item.note.as_deref().unwrap_or("");
        assert!(note.contains("android-34/google_apis/arm64-v8a"), "{note}");
        let joined = item.detail.join("\n");
        assert!(
            !joined.contains("android-34/google_apis/arm64-v8a"),
            "{joined}"
        );
        assert!(joined.contains("android-34/google_apis/x86_64"), "{joined}");
        assert!(joined.contains("android-33/default/arm64-v8a"), "{joined}");

        let lock = std::sync::Mutex::new(());
        crate::services::maclean::clean::clean_item(
            "android_images",
            &env,
            &DockerUsage::default(),
            &lock,
        )
        .unwrap();
        assert!(kept.exists(), "referenced AVD system image must remain");
        assert!(!unused_same_api.exists(), "unused ABI must be removed");
        assert!(!unused_old.exists(), "unused API image must be removed");
        let _ = std::fs::remove_dir_all(&h);
    }
}
