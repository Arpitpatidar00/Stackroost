// Derives scan measurements, category views, and OS ScanConfig from `StorageIndex`.
// Replaces legacy `measure::du` subprocesses with `StorageIndex` lookups and a
// native APFS-aware in-process Rust walker fallback.

use super::tree::{NodeKind, StorageIndex, VolumeSnapshot};
use super::walker::ScanConfig;
use crate::services::maclean::deep::has_full_disk_access;
use crate::services::maclean::disk::{disk_stats, local_snapshots, query_purgeable_bytes};
use crate::services::maclean::store::Rules;
use std::collections::HashSet;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

/// Builds a full-machine `ScanConfig` targeting user storage and developer roots
/// on the APFS Data volume without descending into `/System`, `/Volumes`, or `/dev`.
pub fn collect_system_scan_config(
    generation: u64,
    home: PathBuf,
    brew_prefix: Option<String>,
    rules: Rules,
) -> ScanConfig {
    let stats = disk_stats();
    let purgeable = query_purgeable_bytes();
    let snaps = local_snapshots();
    let fda = has_full_disk_access();

    let (total_capacity_bytes, used_bytes, data_used_bytes, free_bytes) = stats
        .map(|s| (s.total_bytes, s.used_bytes, s.data_used_bytes, s.free_bytes))
        .unwrap_or((0, 0, 0, 0));

    let volume = VolumeSnapshot {
        total_capacity_bytes,
        used_bytes,
        data_used_bytes,
        free_bytes,
        purgeable_bytes: purgeable,
        snapshot_count: snaps.time_machine,
        has_full_disk_access: fda,
        partial: false,
    };

    let mut roots = vec![
        home.clone(),
        PathBuf::from("/Applications"),
        PathBuf::from("/Library"),
        PathBuf::from("/usr/local"),
    ];
    if let Some(ref bp) = brew_prefix {
        let bp_path = PathBuf::from(bp);
        if bp_path.exists() {
            roots.push(bp_path);
        }
    }

    ScanConfig {
        generation,
        root_path: PathBuf::from("/"),
        home_path: home,
        brew_prefix,
        roots,
        rules,
        volume,
        num_threads: ScanConfig::default_threads(),
    }
}

/// Sums `allocated_bytes` beneath `node_id` in `index`, skipping any node whose
/// name appears in `ignore`. Zero filesystem syscalls.
pub fn subtree_allocated_excluding(index: &StorageIndex, node_id: u32, ignore: &[&str]) -> u64 {
    let Some(node) = index.nodes.get(node_id as usize) else {
        return 0;
    };
    if !ignore.is_empty() {
        let name = index.node_name(node_id);
        if ignore.contains(&name) {
            return 0;
        }
    }
    if ignore.is_empty() || node.is_leaf_entry() {
        return node.allocated_bytes;
    }

    let mut total = 0u64;
    let mut c = node.first_child;
    while c != u32::MAX {
        total = total.saturating_add(subtree_allocated_excluding(index, c, ignore));
        c = index.nodes[c as usize].next_sibling;
    }
    total
}

/// Measures allocated disk bytes across `paths`, using `index` whenever the path
/// exists inside it and falling back to an in-process Rust metadata walk otherwise.
pub fn dir_bytes_or_walk(
    index: Option<&StorageIndex>,
    paths: &[&Path],
    ignore: &[&str],
    cancel: &AtomicBool,
) -> Option<u64> {
    if cancel.load(Ordering::Relaxed) {
        return None;
    }

    let mut total = 0u64;
    let mut fallback_paths: Vec<&Path> = Vec::new();

    for &p in paths {
        if cancel.load(Ordering::Relaxed) {
            return None;
        }
        if !p.exists() {
            continue;
        }
        if let Some(idx) = index {
            if let Some(id) = idx.find_path(p) {
                // Only trust the cached node if it was completely scanned (not Locked/MountBoundary).
                let kind = idx.nodes[id as usize].kind;
                if kind != NodeKind::Locked && kind != NodeKind::MountBoundary {
                    total = total.saturating_add(subtree_allocated_excluding(idx, id, ignore));
                    continue;
                }
            }
        }
        fallback_paths.push(p);
    }

    if !fallback_paths.is_empty() {
        let walked = walk_allocated_paths(&fallback_paths, ignore, cancel)?;
        total = total.saturating_add(walked);
    }

    Some(total)
}

/// Native in-process allocated byte measurement (`st_blocks * 512`), staying on each
/// path's filesystem device, ignoring symlink targets, and deduplicating hardlinks.
pub fn walk_allocated_paths(paths: &[&Path], ignore: &[&str], cancel: &AtomicBool) -> Option<u64> {
    let mut total = 0u64;
    let mut seen_inodes: HashSet<(u64, u64)> = HashSet::new();

    for &root in paths {
        if cancel.load(Ordering::Relaxed) {
            return None;
        }
        let Ok(meta) = fs::symlink_metadata(root) else {
            continue;
        };
        let ft = meta.file_type();
        if ft.is_symlink() {
            continue;
        }
        if !ft.is_dir() {
            if is_ignored_name(root, ignore) {
                continue;
            }
            if record_inode(&meta, &mut seen_inodes) {
                total = total.saturating_add(meta.blocks().saturating_mul(512));
            }
            continue;
        }

        let root_dev = meta.dev();
        let mut stack = vec![root.to_path_buf()];
        while let Some(dir) = stack.pop() {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            if is_ignored_name(&dir, ignore) {
                continue;
            }
            let Ok(rd) = fs::read_dir(&dir) else {
                continue;
            };
            for (i, entry_res) in rd.enumerate() {
                if i & 0xff == 0 && cancel.load(Ordering::Relaxed) {
                    return None;
                }
                let Ok(entry) = entry_res else {
                    continue;
                };
                let p = entry.path();
                if is_ignored_name(&p, ignore) {
                    continue;
                }
                let Ok(em) = fs::symlink_metadata(&p) else {
                    continue;
                };
                let eft = em.file_type();
                if eft.is_symlink() {
                    continue;
                }
                if eft.is_dir() {
                    if em.dev() == root_dev {
                        stack.push(p);
                    }
                } else if eft.is_file() && record_inode(&em, &mut seen_inodes) {
                    total = total.saturating_add(em.blocks().saturating_mul(512));
                }
            }
        }
    }

    Some(total)
}

fn is_ignored_name(path: &Path, ignore: &[&str]) -> bool {
    if ignore.is_empty() {
        return false;
    }
    path.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|name| ignore.contains(&name))
}

fn record_inode(meta: &fs::Metadata, seen: &mut HashSet<(u64, u64)>) -> bool {
    if meta.nlink() <= 1 {
        return true;
    }
    seen.insert((meta.dev(), meta.ino()))
}
