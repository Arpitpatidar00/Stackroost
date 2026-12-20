// Duplicate file scanner for Mac Clean (P9.5 / Phase 7).
// Scans Downloads, Desktop, Documents, or user-selected folders for files >= 1 MB.
// Uses size grouping -> 64 KB partial BLAKE3 hash -> full BLAKE3 hash.
// Skips hardlinks and identifies APFS clones via extent matching (fcntl F_LOG2PHYS_EXT).
// Interactive review: user chooses which copies to send to .Trash.

use crate::services::maclean::clean::move_to_trash;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Read;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

const MIN_SIZE_BYTES: u64 = 1_000_000; // 1 MB
const PARTIAL_READ_BYTES: usize = 65_536; // 64 KB

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateFile {
    pub path: String,
    pub size_bytes: u64,
    pub modified_at: u64,
    #[serde(default)]
    pub is_hardlink: bool,
    #[serde(default)]
    pub is_clone: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateGroup {
    pub hash: String,
    pub size_bytes: u64,
    pub files: Vec<DuplicateFile>,
    #[serde(default)]
    pub reclaimable_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateReport {
    pub groups: Vec<DuplicateGroup>,
    pub total_reclaimable_bytes: u64,
    pub scanned_files_count: usize,
}

pub fn default_scan_directories(home: &Path) -> Vec<PathBuf> {
    vec![
        home.join("Downloads"),
        home.join("Desktop"),
        home.join("Documents"),
    ]
}

#[cfg(target_os = "macos")]
pub fn file_physical_extent(path: &Path) -> Option<i64> {
    use std::os::unix::io::AsRawFd;
    let file = fs::File::open(path).ok()?;
    #[repr(C, packed(4))]
    #[derive(Copy, Clone)]
    struct Log2Phys {
        flags: u32,
        contig_bytes: i64,
        dev_offset: i64,
    }
    let mut l2p = Log2Phys {
        flags: 0,
        contig_bytes: 4096,
        dev_offset: 0,
    };
    // 65 is F_LOG2PHYS_EXT on macOS
    let res = unsafe { libc::fcntl(file.as_raw_fd(), 65, &mut l2p) };
    let dev_offset = l2p.dev_offset;
    if res == 0 && dev_offset > 0 {
        Some(dev_offset)
    } else {
        None
    }
}

#[cfg(not(target_os = "macos"))]
pub fn file_physical_extent(_path: &Path) -> Option<i64> {
    None
}

pub fn scan_duplicates(dirs: &[PathBuf]) -> DuplicateReport {
    // (path, size, mtime, dev, ino)
    let mut candidates: Vec<(PathBuf, u64, u64, u64, u64)> = Vec::new();

    for dir in dirs {
        if !dir.exists() {
            continue;
        }
        walk_files(dir, &mut candidates, 0);
    }

    let scanned_files_count = candidates.len();

    // 1. Group by exact file size
    let mut by_size: HashMap<u64, Vec<(PathBuf, u64, u64, u64)>> = HashMap::new();
    for (p, size, mtime, dev, ino) in candidates {
        by_size.entry(size).or_default().push((p, mtime, dev, ino));
    }

    type PartialKey = (u64, [u8; 32]);
    type FileEntry = (PathBuf, u64, u64, u64);
    // 2. Partial 64 KB hash for candidates with same size
    let mut by_partial_hash: HashMap<PartialKey, Vec<FileEntry>> = HashMap::new();
    for (&size, files) in &by_size {
        if files.len() < 2 {
            continue;
        }
        for (path, mtime, dev, ino) in files {
            if let Some(hash) = hash_partial(path) {
                by_partial_hash.entry((size, hash)).or_default().push((
                    path.clone(),
                    *mtime,
                    *dev,
                    *ino,
                ));
            }
        }
    }

    // 3. Full BLAKE3 hash for matching partial hash groups
    let mut groups = Vec::new();
    for ((size, _), files) in by_partial_hash {
        if files.len() < 2 {
            continue;
        }

        let mut by_full_hash: HashMap<String, Vec<(PathBuf, u64, u64, u64)>> = HashMap::new();
        for (path, mtime, dev, ino) in files {
            if let Some(full_hash) = hash_full(&path) {
                by_full_hash
                    .entry(full_hash)
                    .or_default()
                    .push((path, mtime, dev, ino));
            }
        }

        for (hash, dup_files) in by_full_hash {
            if dup_files.len() >= 2 {
                let mut classified = Vec::new();
                let mut reclaimable = 0u64;

                let (first_path, first_mtime, first_dev, first_ino) = &dup_files[0];
                let first_extent = file_physical_extent(first_path);

                classified.push(DuplicateFile {
                    path: first_path.to_string_lossy().to_string(),
                    size_bytes: size,
                    modified_at: *first_mtime,
                    is_hardlink: false,
                    is_clone: false,
                });

                for (p, mtime, dev, ino) in &dup_files[1..] {
                    let is_hardlink = *dev == *first_dev && *ino == *first_ino;
                    let is_clone = if !is_hardlink {
                        if let (Some(fe), Some(e)) = (first_extent, file_physical_extent(p)) {
                            fe == e
                        } else {
                            false
                        }
                    } else {
                        false
                    };

                    if !is_hardlink && !is_clone {
                        reclaimable += size;
                    }

                    classified.push(DuplicateFile {
                        path: p.to_string_lossy().to_string(),
                        size_bytes: size,
                        modified_at: *mtime,
                        is_hardlink,
                        is_clone,
                    });
                }

                groups.push(DuplicateGroup {
                    hash,
                    size_bytes: size,
                    files: classified,
                    reclaimable_bytes: reclaimable,
                });
            }
        }
    }

    // Sort groups descending by size
    groups.sort_by_key(|g| -(g.size_bytes as i64));

    let total_reclaimable_bytes = groups.iter().map(|g| g.reclaimable_bytes).sum();

    DuplicateReport {
        groups,
        total_reclaimable_bytes,
        scanned_files_count,
    }
}

fn walk_files(dir: &Path, list: &mut Vec<(PathBuf, u64, u64, u64, u64)>, depth: usize) {
    if depth > 8 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        let Ok(meta) = fs::symlink_metadata(&p) else {
            continue;
        };
        if meta.is_dir() {
            let name = p.file_name().unwrap_or_default().to_string_lossy();
            // Skip hidden directories and bundles
            if !name.starts_with('.') && !name.ends_with(".app") {
                walk_files(&p, list, depth + 1);
            }
        } else if meta.is_file() && meta.len() >= MIN_SIZE_BYTES {
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |d| d.as_secs());
            let dev = meta.dev();
            let ino = meta.ino();
            list.push((p, meta.len(), mtime, dev, ino));
        }
    }
}

fn hash_partial(path: &Path) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    let mut buf = [0u8; PARTIAL_READ_BYTES];
    let n = file.read(&mut buf).ok()?;
    let hash = blake3::hash(&buf[..n]);
    Some(*hash.as_bytes())
}

fn hash_full(path: &Path) -> Option<String> {
    let mut file = File::open(path).ok()?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Some(hasher.finalize().to_hex().to_string())
}

pub fn delete_duplicates(home: &Path, paths: &[String]) -> Result<u64, String> {
    let mut freed = 0;
    for path_str in paths {
        let path = Path::new(path_str);
        if !path.exists() {
            continue;
        }
        let size = fs::metadata(path).map_or(0, |m| m.len());
        move_to_trash(path, home)?;
        freed += size;
    }
    Ok(freed)
}

pub fn delete_selected_duplicates(
    report: &DuplicateReport,
    paths_to_delete: &[String],
    home: &Path,
) -> Result<u64, String> {
    check_deletion(report, paths_to_delete)?;

    let mut freed_bytes = 0u64;
    for path_str in paths_to_delete {
        let path = Path::new(path_str);
        if !path.exists() {
            continue;
        }

        let size = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        move_to_trash(path, home)?;
        freed_bytes += size;
    }

    Ok(freed_bytes)
}

pub fn check_deletion(report: &DuplicateReport, paths: &[String]) -> Result<(), String> {
    if paths.is_empty() {
        return Err("Nothing selected.".into());
    }
    for p in paths {
        if !report
            .groups
            .iter()
            .any(|g| g.files.iter().any(|f| &f.path == p))
        {
            return Err(format!(
                "{p} is not in the latest duplicate scan — scan again."
            ));
        }
    }
    for g in &report.groups {
        let picked = g.files.iter().filter(|f| paths.contains(&f.path)).count();
        if picked > 0 && picked >= g.files.len() {
            return Err(format!(
                "All {} copies of {} are selected — keep at least one.",
                g.files.len(),
                g.files.first().map_or("a file", |f| f.path.as_str())
            ));
        }
    }
    Ok(())
}

pub fn forget_paths(report: &mut DuplicateReport, paths: &[String]) {
    for g in &mut report.groups {
        g.files.retain(|f| !paths.contains(&f.path));
    }
    report.groups.retain(|g| g.files.len() > 1);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn report_of(groups: &[&[&str]]) -> DuplicateReport {
        DuplicateReport {
            groups: groups
                .iter()
                .map(|files| DuplicateGroup {
                    hash: "h".into(),
                    size_bytes: 1,
                    files: files
                        .iter()
                        .map(|p| DuplicateFile {
                            path: (*p).into(),
                            size_bytes: 1,
                            modified_at: 0,
                            is_hardlink: false,
                            is_clone: false,
                        })
                        .collect(),
                    reclaimable_bytes: (files.len().saturating_sub(1)) as u64,
                })
                .collect(),
            total_reclaimable_bytes: 0,
            scanned_files_count: 0,
        }
    }

    #[test]
    fn deletion_keeps_one_copy_and_rejects_unknown_paths() {
        let r = report_of(&[&["/a/1", "/a/2", "/a/3"]]);
        assert!(check_deletion(&r, &["/a/2".into(), "/a/3".into()]).is_ok());
        assert!(check_deletion(&r, &["/a/1".into(), "/a/2".into(), "/a/3".into()]).is_err());
        assert!(check_deletion(&r, &["/Users/me/Documents/thesis.pdf".into()]).is_err());
        assert!(check_deletion(&r, &[]).is_err());
    }

    #[test]
    fn forget_paths_drops_groups_that_stop_being_duplicates() {
        let mut r = report_of(&[&["/a/1", "/a/2"], &["/b/1", "/b/2", "/b/3"]]);
        forget_paths(&mut r, &["/a/2".into(), "/b/3".into()]);
        assert_eq!(r.groups.len(), 1);
        assert_eq!(r.groups[0].files.len(), 2);
    }

    #[test]
    fn test_duplicate_detection() {
        let tmp = std::env::temp_dir().join(format!(
            "test_dups_det_{}_{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();

        let content = vec![0x42u8; 1_200_000];
        let file_a = tmp.join("file_a.bin");
        let file_b = tmp.join("file_b.bin");
        let file_c = tmp.join("file_c.bin");

        fs::write(&file_a, &content).unwrap();
        fs::write(&file_b, &content).unwrap();
        fs::write(&file_c, vec![0x99u8; 1_200_000]).unwrap();

        let report = scan_duplicates(std::slice::from_ref(&tmp));
        assert_eq!(report.groups.len(), 1);
        assert_eq!(report.groups[0].files.len(), 2);
        assert_eq!(report.total_reclaimable_bytes, 1_200_000);

        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_hardlink_detection_in_duplicates() {
        let tmp = std::env::temp_dir().join(format!(
            "test_dups_hl_{}_{:?}",
            std::process::id(),
            std::thread::current().id()
        ));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();

        let content = vec![0x77u8; 1_200_000];
        let file_a = tmp.join("orig.bin");
        let file_h = tmp.join("hardlinked.bin");

        fs::write(&file_a, &content).unwrap();
        fs::hard_link(&file_a, &file_h).unwrap();

        let report = scan_duplicates(std::slice::from_ref(&tmp));
        assert_eq!(report.groups.len(), 1);
        assert_eq!(report.groups[0].files.len(), 2);
        // The second file is marked as hardlink
        assert!(report.groups[0].files[1].is_hardlink);
        // Because it is a hardlink, deleting it frees 0 B (blocks are shared)
        assert_eq!(report.groups[0].reclaimable_bytes, 0);

        let _ = fs::remove_dir_all(&tmp);
    }
}
