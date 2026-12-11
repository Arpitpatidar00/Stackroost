// Parallel APFS-aware directory walker producing a single unified `StorageIndex`.
// Enforces filesystem mount boundaries (`st_dev`), avoids following symlinks,
// skips TCC-guarded Apple folders when Full Disk Access is absent, and emits
// progress notifications cleanly without spawning subprocesses.

use super::tree::{
    is_macos_package_name, IndexNode, IndexProgress, LockedEntry, NodeKind, StorageIndex,
    VolumeSnapshot, FLAG_COMPRESSED, FLAG_DATALESS, FLAG_HIDDEN, FLAG_PROTECTED, FLAG_SPARSE,
    SF_DATALESS, UF_COMPRESSED,
};
use crate::services::maclean::catalog::registry::{
    classify_path_indexed, SafetyClass, StorageCategory, RULE_NONE, RULE_PROTECTED,
};
use crate::services::maclean::store::Rules;
use std::collections::VecDeque;
use std::fs::{self, Metadata};
use std::io::ErrorKind;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone)]
pub struct ScanConfig {
    pub generation: u64,
    pub root_path: PathBuf,
    pub home_path: PathBuf,
    pub brew_prefix: Option<String>,
    pub roots: Vec<PathBuf>,
    pub rules: Rules,
    pub volume: VolumeSnapshot,
    pub num_threads: usize,
}

impl ScanConfig {
    pub fn default_threads() -> usize {
        std::thread::available_parallelism()
            .map(|n| n.get().clamp(2, 8))
            .unwrap_or(4)
    }
}

#[derive(Clone, Copy)]
struct ClassTag {
    category: StorageCategory,
    safety: SafetyClass,
    rule_idx: u16,
}

struct DirTask {
    dir_id: u32,
    dir_path: PathBuf,
    expected_dev: u64,
    dir_class: ClassTag,
}

struct WorkQueue {
    queue: VecDeque<DirTask>,
    active: usize,
    done: bool,
}

struct PendingChild {
    name: String,
    kind: NodeKind,
    dev: u64,
    ino: u64,
    nlink: u32,
    raw_allocated_bytes: u64,
    apparent_bytes: u64,
    dataless_bytes: u64,
    mtime: i64,
    atime: i64,
    class: ClassTag,
    flags: u8,
    locked_reason: Option<&'static str>,
    descend_path: Option<PathBuf>,
    expected_dev: u64,
}

const SKIP_SYSTEM_DIRS: &[&str] = &[
    "/System",
    "/dev",
    "/Volumes",
    "/Network",
    "/private/var/vm",
    "/Cores",
];

const TCC_GUARDED_HOME_REL: &[&str] = &[
    ".Trash",
    "Pictures/Photos Library.photoslibrary",
    "Library/Messages",
    "Library/Mail",
    "Library/Safari",
    "Library/Cookies",
    "Library/HomeKit",
    "Library/IdentityServices",
    "Library/Suggestions",
    "Library/Calendars",
    "Library/Reminders",
    "Library/Contacts",
    "Library/Metadata/CoreSpotlight",
    "Library/PersonalizationPortrait",
    "Library/Containers/com.apple.mail",
    "Library/Containers/com.apple.Safari",
    "Library/Containers/com.apple.Notes",
    "Library/Containers/com.apple.Home",
    "Library/Containers/com.apple.iChat",
    "Library/Containers/com.apple.reminders",
    "Library/Containers/com.apple.AddressBook",
    "Library/Containers/com.apple.Calendar",
];

/// Classifies macOS flags (`SF_DATALESS`, `UF_COMPRESSED`) and sparse files
/// cleanly from stat values. Returns `(flags_mask, dataless_bytes, effective_allocated)`.
pub fn classify_file_flags(st_flags: u32, apparent: u64, raw_allocated: u64) -> (u8, u64, u64) {
    let mut flags = 0u8;
    if (st_flags & UF_COMPRESSED) != 0 {
        flags |= FLAG_COMPRESSED;
    }
    if (st_flags & SF_DATALESS) != 0 {
        flags |= FLAG_DATALESS;
        // Evicted cloud placeholders occupy ~0 local disk blocks; report `apparent` under `dataless_bytes`.
        return (flags, apparent, raw_allocated);
    }
    if (st_flags & UF_COMPRESSED) == 0 && raw_allocated.saturating_add(4096) < apparent {
        flags |= FLAG_SPARSE;
    }
    (flags, 0, raw_allocated)
}

#[cfg(target_os = "macos")]
fn st_flags_of(meta: &Metadata) -> u32 {
    std::os::macos::fs::MetadataExt::st_flags(meta)
}

#[cfg(not(target_os = "macos"))]
fn st_flags_of(_meta: &Metadata) -> u32 {
    0
}

fn unix_secs_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

fn is_sensitive_name(name: &str) -> bool {
    name == ".git" || name == ".ssh" || name.starts_with(".env")
}

fn is_skipped_system_path(path: &Path) -> bool {
    SKIP_SYSTEM_DIRS
        .iter()
        .any(|p| path == Path::new(p) || path.starts_with(p))
}

fn is_tcc_guarded_path(path: &Path, home: &Path, has_fda: bool) -> bool {
    if has_fda {
        return false;
    }
    let Ok(rel) = path.strip_prefix(home) else {
        return path == Path::new("/Library/Application Support/com.apple.TCC");
    };
    let rel_str = rel.to_string_lossy();
    TCC_GUARDED_HOME_REL
        .iter()
        .any(|g| rel_str == *g || rel_str.starts_with(&format!("{g}/")))
}

fn deduplicate_roots(mut roots: Vec<PathBuf>) -> Vec<PathBuf> {
    roots.sort_by_key(|p| p.components().count());
    let mut kept: Vec<PathBuf> = Vec::new();
    for r in roots {
        if !kept.iter().any(|k| r == *k || r.starts_with(k)) {
            kept.push(r);
        }
    }
    kept
}

fn make_node(
    parent: u32,
    name_off: u32,
    name_len: u16,
    kind: NodeKind,
    class: ClassTag,
    flags: u8,
) -> IndexNode {
    IndexNode {
        parent,
        first_child: u32::MAX,
        next_sibling: u32::MAX,
        name_off,
        name_len,
        dev: 0,
        ino: 0,
        nlink: 1,
        raw_allocated_bytes: 0,
        allocated_bytes: 0,
        apparent_bytes: 0,
        exclusive_bytes: 0,
        shared_bytes: 0,
        dataless_bytes: 0,
        item_count: 0,
        mtime: 0,
        atime: 0,
        kind,
        category: class.category,
        safety: class.safety,
        rule_idx: class.rule_idx,
        flags,
    }
}

fn append_child(index: &mut StorageIndex, parent_id: u32, mut node: IndexNode) -> u32 {
    let id = index.nodes.len() as u32;
    node.parent = parent_id;
    let prev_first = index.nodes[parent_id as usize].first_child;
    node.next_sibling = prev_first;
    index.nodes.push(node);
    index.nodes[parent_id as usize].first_child = id;
    id
}

fn ensure_chain_node(index: &mut StorageIndex, target: &Path, cfg: &ScanConfig) -> Option<u32> {
    if target == index.root_path {
        return Some(0);
    }
    let rel = target.strip_prefix(&index.root_path).ok()?;
    let mut cur = 0u32;
    let mut cur_path = index.root_path.clone();
    for comp in rel.components() {
        let seg = comp.as_os_str().to_string_lossy();
        cur_path.push(seg.as_ref());
        let mut child = index.nodes[cur as usize].first_child;
        let mut matched = None;
        while child != u32::MAX {
            if index.node_name(child) == seg.as_ref() {
                matched = Some(child);
                break;
            }
            child = index.nodes[child as usize].next_sibling;
        }
        if let Some(found) = matched {
            cur = found;
        } else {
            let (cls, rule_idx) = classify_path_indexed(
                &cur_path,
                &cfg.home_path,
                cfg.brew_prefix.as_deref(),
                &cfg.rules,
            );
            let (off, len) = index.push_name(seg.as_ref());
            let flags = if seg.starts_with('.') { FLAG_HIDDEN } else { 0 };
            let node = make_node(
                cur,
                off,
                len,
                if is_macos_package_name(seg.as_ref()) {
                    NodeKind::Package
                } else {
                    NodeKind::Dir
                },
                ClassTag {
                    category: cls.category,
                    safety: cls.safety,
                    rule_idx,
                },
                flags,
            );
            cur = append_child(index, cur, node);
        }
    }
    Some(cur)
}

fn classify_entry(
    entry_path: &Path,
    name: &str,
    is_dir: bool,
    parent_class: ClassTag,
    cfg: &ScanConfig,
) -> (ClassTag, bool) {
    if is_sensitive_name(name) || cfg.rules.is_protected(entry_path) {
        return (
            ClassTag {
                category: StorageCategory::Projects,
                safety: SafetyClass::Protected,
                rule_idx: RULE_PROTECTED,
            },
            true,
        );
    }
    if !is_dir && parent_class.rule_idx != RULE_NONE {
        return (parent_class, parent_class.safety == SafetyClass::Protected);
    }
    let (cls, rule_idx) = classify_path_indexed(
        entry_path,
        &cfg.home_path,
        cfg.brew_prefix.as_deref(),
        &cfg.rules,
    );
    (
        ClassTag {
            category: cls.category,
            safety: cls.safety,
            rule_idx,
        },
        cls.safety == SafetyClass::Protected,
    )
}

/// Scans `cfg.roots` in parallel and constructs an APFS-aware `StorageIndex`.
pub fn build_index<F>(
    cfg: &ScanConfig,
    cancel: &AtomicBool,
    on_progress: F,
) -> Result<StorageIndex, String>
where
    F: Fn(IndexProgress) + Sync + Send,
{
    let started = Instant::now();
    let indexed_at = unix_secs_now();

    let mut index = StorageIndex::new_empty(
        cfg.generation,
        indexed_at,
        cfg.root_path.clone(),
        cfg.home_path.clone(),
        cfg.volume,
    );

    let root_name = cfg
        .root_path
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    let (root_off, root_len) = index.push_name(&root_name);
    let (root_cls, root_rule) = classify_path_indexed(
        &cfg.root_path,
        &cfg.home_path,
        cfg.brew_prefix.as_deref(),
        &cfg.rules,
    );
    index.nodes.push(make_node(
        u32::MAX,
        root_off,
        root_len,
        NodeKind::Dir,
        ClassTag {
            category: root_cls.category,
            safety: root_cls.safety,
            rule_idx: root_rule,
        },
        0,
    ));

    index.home_id = ensure_chain_node(&mut index, &cfg.home_path, cfg);

    let deduped_roots = deduplicate_roots(cfg.roots.clone());
    let mut initial_tasks = Vec::new();
    for r in deduped_roots {
        let Ok(meta) = fs::symlink_metadata(&r) else {
            continue;
        };
        if !meta.file_type().is_dir() {
            continue;
        }
        if is_tcc_guarded_path(&r, &cfg.home_path, cfg.volume.has_full_disk_access) {
            if let Some(id) = ensure_chain_node(&mut index, &r, cfg) {
                index.nodes[id as usize].kind = NodeKind::Locked;
                index.locked_paths.push(LockedEntry {
                    path: r.to_string_lossy().into_owned(),
                    reason: "full_disk_access".to_string(),
                });
            }
            continue;
        }
        let Some(dir_id) = ensure_chain_node(&mut index, &r, cfg) else {
            continue;
        };
        let n = &index.nodes[dir_id as usize];
        initial_tasks.push(DirTask {
            dir_id,
            dir_path: r,
            expected_dev: meta.dev(),
            dir_class: ClassTag {
                category: n.category,
                safety: n.safety,
                rule_idx: n.rule_idx,
            },
        });
    }

    let work_mutex = Mutex::new(WorkQueue {
        queue: initial_tasks.into_iter().collect(),
        active: 0,
        done: false,
    });
    let work_cv = Condvar::new();
    let index_mutex = Mutex::new(index);
    let files_scanned = AtomicU64::new(0);
    let dirs_scanned = AtomicU64::new(0);
    let allocated_bytes = AtomicU64::new(0);
    let last_emit = Mutex::new(Instant::now());

    let num_threads = cfg.num_threads.clamp(1, 16);
    std::thread::scope(|scope| {
        for _ in 0..num_threads {
            scope.spawn(|| loop {
                if cancel.load(Ordering::Relaxed) {
                    work_cv.notify_all();
                    break;
                }

                let task = {
                    let mut st = match work_mutex.lock() {
                        Ok(g) => g,
                        Err(_) => break,
                    };
                    loop {
                        if cancel.load(Ordering::Relaxed) {
                            st.done = true;
                            work_cv.notify_all();
                            return;
                        }
                        if let Some(t) = st.queue.pop_front() {
                            st.active += 1;
                            break Some(t);
                        }
                        if st.active == 0 || st.done {
                            st.done = true;
                            work_cv.notify_all();
                            break None;
                        }
                        let (guard, _) = match work_cv.wait_timeout(st, Duration::from_millis(25)) {
                            Ok(res) => res,
                            Err(_) => return,
                        };
                        st = guard;
                    }
                };

                let Some(task) = task else {
                    break;
                };

                dirs_scanned.fetch_add(1, Ordering::Relaxed);
                let mut entries_buf: Vec<PendingChild> = Vec::new();
                let mut dir_locked_reason: Option<&'static str> = None;

                match fs::read_dir(&task.dir_path) {
                    Ok(rd) => {
                        for (idx, entry_res) in rd.enumerate() {
                            if idx & 0xff == 0 && cancel.load(Ordering::Relaxed) {
                                break;
                            }
                            let Ok(entry) = entry_res else {
                                continue;
                            };
                            let entry_path = entry.path();
                            let name = entry.file_name().to_string_lossy().into_owned();
                            let Ok(meta) = fs::symlink_metadata(&entry_path) else {
                                continue;
                            };
                            let ft = meta.file_type();
                            let dev = meta.dev();
                            let ino = meta.ino();
                            let mtime = meta.mtime();
                            let atime = meta.atime();
                            let hidden = name.starts_with('.');

                            if ft.is_symlink() {
                                let (class, prot) =
                                    classify_entry(&entry_path, &name, false, task.dir_class, cfg);
                                let mut flags = if hidden { FLAG_HIDDEN } else { 0 };
                                if prot {
                                    flags |= FLAG_PROTECTED;
                                }
                                entries_buf.push(PendingChild {
                                    name,
                                    kind: NodeKind::Symlink,
                                    dev,
                                    ino,
                                    nlink: meta.nlink() as u32,
                                    raw_allocated_bytes: 0,
                                    apparent_bytes: meta.len(),
                                    dataless_bytes: 0,
                                    mtime,
                                    atime,
                                    class,
                                    flags,
                                    locked_reason: None,
                                    descend_path: None,
                                    expected_dev: task.expected_dev,
                                });
                                continue;
                            }

                            if ft.is_dir() {
                                if is_skipped_system_path(&entry_path) {
                                    continue;
                                }
                                let (class, prot) =
                                    classify_entry(&entry_path, &name, true, task.dir_class, cfg);
                                let mut flags = if hidden { FLAG_HIDDEN } else { 0 };
                                if prot {
                                    flags |= FLAG_PROTECTED;
                                }

                                if dev != task.expected_dev {
                                    entries_buf.push(PendingChild {
                                        name,
                                        kind: NodeKind::MountBoundary,
                                        dev,
                                        ino,
                                        nlink: 1,
                                        raw_allocated_bytes: 0,
                                        apparent_bytes: 0,
                                        dataless_bytes: 0,
                                        mtime,
                                        atime,
                                        class,
                                        flags,
                                        locked_reason: None,
                                        descend_path: None,
                                        expected_dev: dev,
                                    });
                                    continue;
                                }

                                if is_tcc_guarded_path(
                                    &entry_path,
                                    &cfg.home_path,
                                    cfg.volume.has_full_disk_access,
                                ) {
                                    entries_buf.push(PendingChild {
                                        name,
                                        kind: NodeKind::Locked,
                                        dev,
                                        ino,
                                        nlink: 1,
                                        raw_allocated_bytes: 0,
                                        apparent_bytes: 0,
                                        dataless_bytes: 0,
                                        mtime,
                                        atime,
                                        class,
                                        flags,
                                        locked_reason: Some("full_disk_access"),
                                        descend_path: None,
                                        expected_dev: dev,
                                    });
                                    continue;
                                }

                                let kind = if is_macos_package_name(&name) {
                                    NodeKind::Package
                                } else {
                                    NodeKind::Dir
                                };
                                entries_buf.push(PendingChild {
                                    name,
                                    kind,
                                    dev,
                                    ino,
                                    nlink: 1,
                                    raw_allocated_bytes: 0,
                                    apparent_bytes: 0,
                                    dataless_bytes: 0,
                                    mtime,
                                    atime,
                                    class,
                                    flags,
                                    locked_reason: None,
                                    descend_path: Some(entry_path),
                                    expected_dev: task.expected_dev,
                                });
                                continue;
                            }

                            if ft.is_file() {
                                let (class, prot) =
                                    classify_entry(&entry_path, &name, false, task.dir_class, cfg);
                                let raw_alloc = meta.blocks().saturating_mul(512);
                                let apparent = meta.len();
                                let (mut flags, dataless_bytes, effective_alloc) =
                                    classify_file_flags(st_flags_of(&meta), apparent, raw_alloc);
                                if hidden {
                                    flags |= FLAG_HIDDEN;
                                }
                                if prot {
                                    flags |= FLAG_PROTECTED;
                                }
                                files_scanned.fetch_add(1, Ordering::Relaxed);
                                allocated_bytes.fetch_add(effective_alloc, Ordering::Relaxed);

                                entries_buf.push(PendingChild {
                                    name,
                                    kind: NodeKind::File,
                                    dev,
                                    ino,
                                    nlink: meta.nlink() as u32,
                                    raw_allocated_bytes: effective_alloc,
                                    apparent_bytes: apparent,
                                    dataless_bytes,
                                    mtime,
                                    atime,
                                    class,
                                    flags,
                                    locked_reason: None,
                                    descend_path: None,
                                    expected_dev: task.expected_dev,
                                });
                            }
                        }
                    }
                    Err(e) if e.kind() == ErrorKind::PermissionDenied => {
                        dir_locked_reason = Some("permission_denied");
                    }
                    Err(_) => {}
                }

                // Append gathered children under brief lock cleanly keeping `parent < child_id`.
                let mut subtasks = Vec::new();
                if let Ok(mut idx_guard) = index_mutex.lock() {
                    if let Some(reason) = dir_locked_reason {
                        idx_guard.nodes[task.dir_id as usize].kind = NodeKind::Locked;
                        idx_guard.locked_paths.push(LockedEntry {
                            path: task.dir_path.to_string_lossy().into_owned(),
                            reason: reason.to_string(),
                        });
                    }
                    for entry in entries_buf {
                        if let Some(reason) = entry.locked_reason {
                            let child_path = task.dir_path.join(&entry.name);
                            idx_guard.locked_paths.push(LockedEntry {
                                path: child_path.to_string_lossy().into_owned(),
                                reason: reason.to_string(),
                            });
                        }
                        let (off, len) = idx_guard.push_name(&entry.name);
                        let mut node =
                            make_node(task.dir_id, off, len, entry.kind, entry.class, entry.flags);
                        node.dev = entry.dev;
                        node.ino = entry.ino;
                        node.nlink = entry.nlink;
                        node.raw_allocated_bytes = entry.raw_allocated_bytes;
                        node.allocated_bytes = entry.raw_allocated_bytes;
                        node.apparent_bytes = entry.apparent_bytes;
                        node.exclusive_bytes = entry.raw_allocated_bytes;
                        node.dataless_bytes = entry.dataless_bytes;
                        node.mtime = entry.mtime;
                        node.atime = entry.atime;
                        let child_id = append_child(&mut idx_guard, task.dir_id, node);
                        if let Some(sub_path) = entry.descend_path {
                            subtasks.push(DirTask {
                                dir_id: child_id,
                                dir_path: sub_path,
                                expected_dev: entry.expected_dev,
                                dir_class: entry.class,
                            });
                        }
                    }
                }

                // Push discovered subdirectories and update active counter.
                if let Ok(mut st) = work_mutex.lock() {
                    let pushed = !subtasks.is_empty();
                    for sub in subtasks {
                        st.queue.push_back(sub);
                    }
                    st.active = st.active.saturating_sub(1);
                    if st.queue.is_empty() && st.active == 0 {
                        st.done = true;
                        work_cv.notify_all();
                    } else if pushed {
                        work_cv.notify_all();
                    }
                }

                // Rate-limit progress emissions cleanly to ~10 Hz.
                if let Ok(mut last) = last_emit.try_lock() {
                    if last.elapsed() >= Duration::from_millis(100) {
                        *last = Instant::now();
                        drop(last);
                        on_progress(IndexProgress {
                            generation: cfg.generation,
                            phase: "scanning".to_string(),
                            files_scanned: files_scanned.load(Ordering::Relaxed),
                            dirs_scanned: dirs_scanned.load(Ordering::Relaxed),
                            allocated_bytes: allocated_bytes.load(Ordering::Relaxed),
                            current_path: task.dir_path.to_string_lossy().into_owned(),
                            elapsed_ms: started.elapsed().as_millis() as u64,
                        });
                    }
                }
            });
        }
    });

    if cancel.load(Ordering::Relaxed) {
        return Err("Index scan cancelled".to_string());
    }

    on_progress(IndexProgress {
        generation: cfg.generation,
        phase: "aggregating".to_string(),
        files_scanned: files_scanned.load(Ordering::Relaxed),
        dirs_scanned: dirs_scanned.load(Ordering::Relaxed),
        allocated_bytes: allocated_bytes.load(Ordering::Relaxed),
        current_path: String::new(),
        elapsed_ms: started.elapsed().as_millis() as u64,
    });

    let mut index = index_mutex
        .into_inner()
        .map_err(|_| "Index lock poisoned".to_string())?;
    index.finalize_accounting();
    index.duration_ms = started.elapsed().as_millis() as u64;

    on_progress(IndexProgress {
        generation: cfg.generation,
        phase: "done".to_string(),
        files_scanned: index.file_count,
        dirs_scanned: index.dir_count,
        allocated_bytes: index.nodes.first().map_or(0, |n| n.allocated_bytes),
        current_path: String::new(),
        elapsed_ms: index.duration_ms,
    });

    Ok(index)
}
