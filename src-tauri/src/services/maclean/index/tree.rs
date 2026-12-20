// Arena-backed storage tree and accounting types for the unified APFS-aware indexer.
// Parent indices are guaranteed strictly smaller than child indices (enforced by
// `walker.rs` when populating nodes), allowing linear reverse passes for aggregation.

use crate::services::maclean::catalog::registry::{
    rule_id_from_idx, SafetyClass, StorageCategory, RULE_NONE,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub const FLAG_DATALESS: u8 = 1 << 0;
pub const FLAG_COMPRESSED: u8 = 1 << 1;
pub const FLAG_SPARSE: u8 = 1 << 2;
pub const FLAG_PROTECTED: u8 = 1 << 3;
pub const FLAG_HIDDEN: u8 = 1 << 4;
pub const FLAG_HARDLINK: u8 = 1 << 5;

/// macOS `SF_DATALESS` from `<sys/stat.h>` (`0x40000000`).
pub const SF_DATALESS: u32 = 0x4000_0000;
/// macOS `UF_COMPRESSED` from `<sys/stat.h>` (`0x00000020`).
pub const UF_COMPRESSED: u32 = 0x0000_0020;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
#[serde(rename_all = "snake_case")]
pub enum NodeKind {
    Dir = 0,
    File = 1,
    Symlink = 2,
    Package = 3,
    Locked = 4,
    MountBoundary = 5,
}

impl NodeKind {
    pub fn is_dir_like(self) -> bool {
        matches!(self, Self::Dir | Self::Package)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
#[derive(Default)]
pub enum ChildrenSort {
    #[default]
    AllocatedDesc,
    ApparentDesc,
    NameAsc,
    MtimeDesc,
    MtimeAsc,
}

#[derive(Debug, Clone)]
pub struct IndexNode {
    pub parent: u32,
    pub first_child: u32,
    pub next_sibling: u32,
    pub name_off: u32,
    pub name_len: u16,
    pub dev: u64,
    pub ino: u64,
    pub nlink: u32,
    pub raw_allocated_bytes: u64,
    pub allocated_bytes: u64,
    pub apparent_bytes: u64,
    pub exclusive_bytes: u64,
    pub shared_bytes: u64,
    pub dataless_bytes: u64,
    pub item_count: u32,
    pub mtime: i64,
    pub atime: i64,
    pub kind: NodeKind,
    pub category: StorageCategory,
    pub safety: SafetyClass,
    pub rule_idx: u16,
    pub flags: u8,
}

impl IndexNode {
    pub fn is_leaf_entry(&self) -> bool {
        !self.kind.is_dir_like()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexNodeSummary {
    pub id: u32,
    pub parent_id: Option<u32>,
    pub name: String,
    pub path: String,
    pub kind: NodeKind,
    pub category: StorageCategory,
    pub safety: SafetyClass,
    pub rule_id: Option<String>,
    pub allocated_bytes: u64,
    pub apparent_bytes: u64,
    pub exclusive_bytes: u64,
    pub shared_bytes: u64,
    pub dataless_bytes: u64,
    pub item_count: u32,
    pub mtime: i64,
    pub atime: i64,
    pub compressed: bool,
    pub dataless: bool,
    pub sparse: bool,
    pub protected: bool,
    pub hardlinked: bool,
    pub has_children: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexBreadcrumb {
    pub id: u32,
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexChildrenPage {
    pub parent: IndexNodeSummary,
    pub breadcrumbs: Vec<IndexBreadcrumb>,
    pub children: Vec<IndexNodeSummary>,
    pub total_children: usize,
    pub offset: usize,
    pub limit: usize,
    pub has_more: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockedEntry {
    pub path: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryTotal {
    pub category: StorageCategory,
    pub id: String,
    pub label: String,
    pub allocated_bytes: u64,
    pub apparent_bytes: u64,
    pub dataless_bytes: u64,
    pub cleanable_bytes: u64,
    pub item_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexProgress {
    pub generation: u64,
    pub phase: String,
    pub files_scanned: u64,
    pub dirs_scanned: u64,
    pub allocated_bytes: u64,
    pub current_path: String,
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, Copy, Default)]
pub struct VolumeSnapshot {
    pub total_capacity_bytes: u64,
    pub used_bytes: u64,
    pub data_used_bytes: u64,
    pub free_bytes: u64,
    pub purgeable_bytes: u64,
    pub snapshot_count: usize,
    pub has_full_disk_access: bool,
    pub partial: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexSummary {
    pub generation: u64,
    pub indexed_at: u64,
    pub duration_ms: u64,
    pub root_id: u32,
    pub home_id: Option<u32>,
    pub node_count: usize,
    pub file_count: u64,
    pub dir_count: u64,
    pub total_capacity_bytes: u64,
    pub used_bytes: u64,
    pub free_bytes: u64,
    pub purgeable_bytes: u64,
    pub snapshot_count: usize,
    pub indexed_allocated_bytes: u64,
    pub indexed_apparent_bytes: u64,
    pub dataless_bytes: u64,
    pub compressed_files: u64,
    pub hardlink_saved_bytes: u64,
    pub system_volumes_bytes: u64,
    pub unindexed_other_bytes: u64,
    pub categories: Vec<CategoryTotal>,
    pub locked_paths: Vec<LockedEntry>,
    pub has_full_disk_access: bool,
    pub partial: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeFileEntry {
    pub node_id: u32,
    pub name: String,
    pub path: String,
    pub allocated_bytes: u64,
    pub apparent_bytes: u64,
    pub mtime: i64,
    pub atime: i64,
    pub category: StorageCategory,
    pub safety: SafetyClass,
    pub dataless: bool,
    pub compressed: bool,
}

#[derive(Debug)]
pub struct StorageIndex {
    pub generation: u64,
    pub indexed_at: u64,
    pub duration_ms: u64,
    pub root_path: PathBuf,
    pub home_path: PathBuf,
    pub home_id: Option<u32>,
    pub nodes: Vec<IndexNode>,
    pub names: Vec<u8>,
    pub volume: VolumeSnapshot,
    pub file_count: u64,
    pub dir_count: u64,
    pub compressed_files: u64,
    pub hardlink_saved_bytes: u64,
    pub locked_paths: Vec<LockedEntry>,
    pub category_totals: Vec<CategoryTotal>,
}

impl StorageIndex {
    pub fn node_name(&self, id: u32) -> &str {
        let Some(node) = self.nodes.get(id as usize) else {
            return "";
        };
        let start = node.name_off as usize;
        let end = start + usize::from(node.name_len);
        std::str::from_utf8(&self.names[start..end]).unwrap_or("")
    }

    pub fn node_path(&self, id: u32) -> PathBuf {
        if id == 0 {
            return self.root_path.clone();
        }
        let mut parts: Vec<&str> = Vec::new();
        let mut cur = id;
        while cur != u32::MAX && cur != 0 {
            let name = self.node_name(cur);
            if !name.is_empty() {
                parts.push(name);
            }
            cur = self.nodes.get(cur as usize).map_or(u32::MAX, |n| n.parent);
        }
        let mut out = self.root_path.clone();
        for seg in parts.into_iter().rev() {
            out.push(seg);
        }
        out
    }

    pub fn find_path(&self, path: &Path) -> Option<u32> {
        if self.nodes.is_empty() {
            return None;
        }
        if path == self.root_path {
            return Some(0);
        }
        let rel = path.strip_prefix(&self.root_path).ok()?;
        let mut cur = 0u32;
        for comp in rel.components() {
            let target = comp.as_os_str().to_string_lossy();
            let mut child = self.nodes.get(cur as usize)?.first_child;
            let mut found = None;
            while child != u32::MAX {
                if self.node_name(child) == target.as_ref() {
                    found = Some(child);
                    break;
                }
                child = self.nodes.get(child as usize)?.next_sibling;
            }
            cur = found?;
        }
        Some(cur)
    }

    pub fn dir_bytes(&self, path: &Path) -> Option<u64> {
        let id = self.find_path(path)?;
        self.nodes.get(id as usize).map(|n| n.allocated_bytes)
    }

    pub fn node_summary(&self, id: u32) -> Option<IndexNodeSummary> {
        let n = self.nodes.get(id as usize)?;
        let display_name = if id == 0 {
            self.root_path
                .file_name()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_else(|| "/".to_string())
        } else {
            self.node_name(id).to_string()
        };
        Some(IndexNodeSummary {
            id,
            parent_id: (n.parent != u32::MAX).then_some(n.parent),
            name: display_name,
            path: self.node_path(id).to_string_lossy().into_owned(),
            kind: n.kind,
            category: n.category,
            safety: n.safety,
            rule_id: rule_id_from_idx(n.rule_idx).map(str::to_string),
            allocated_bytes: n.allocated_bytes,
            apparent_bytes: n.apparent_bytes,
            exclusive_bytes: n.exclusive_bytes,
            shared_bytes: n.shared_bytes,
            dataless_bytes: n.dataless_bytes,
            item_count: n.item_count,
            mtime: n.mtime,
            atime: n.atime,
            compressed: (n.flags & FLAG_COMPRESSED) != 0,
            dataless: (n.flags & FLAG_DATALESS) != 0,
            sparse: (n.flags & FLAG_SPARSE) != 0,
            protected: (n.flags & FLAG_PROTECTED) != 0 || n.safety == SafetyClass::Protected,
            hardlinked: (n.flags & FLAG_HARDLINK) != 0,
            has_children: n.first_child != u32::MAX,
        })
    }

    pub fn children_page(
        &self,
        node_id: u32,
        offset: usize,
        limit: usize,
        sort: ChildrenSort,
    ) -> Option<IndexChildrenPage> {
        let parent_summary = self.node_summary(node_id)?;

        let mut breadcrumbs = Vec::new();
        let mut cur = node_id;
        while cur != u32::MAX {
            if let Some(s) = self.node_summary(cur) {
                breadcrumbs.push(IndexBreadcrumb {
                    id: cur,
                    name: s.name,
                    path: s.path,
                });
            }
            cur = self.nodes.get(cur as usize).map_or(u32::MAX, |n| n.parent);
        }
        breadcrumbs.reverse();

        let mut child_ids = Vec::new();
        let mut c = self.nodes.get(node_id as usize)?.first_child;
        while c != u32::MAX {
            child_ids.push(c);
            c = self.nodes.get(c as usize)?.next_sibling;
        }

        child_ids.sort_by(|&a, &b| {
            let na = &self.nodes[a as usize];
            let nb = &self.nodes[b as usize];
            match sort {
                ChildrenSort::AllocatedDesc => nb
                    .allocated_bytes
                    .cmp(&na.allocated_bytes)
                    .then_with(|| nb.apparent_bytes.cmp(&na.apparent_bytes))
                    .then_with(|| self.node_name(a).cmp(self.node_name(b))),
                ChildrenSort::ApparentDesc => nb
                    .apparent_bytes
                    .cmp(&na.apparent_bytes)
                    .then_with(|| self.node_name(a).cmp(self.node_name(b))),
                ChildrenSort::NameAsc => self
                    .node_name(a)
                    .to_ascii_lowercase()
                    .cmp(&self.node_name(b).to_ascii_lowercase())
                    .then_with(|| self.node_name(a).cmp(self.node_name(b))),
                ChildrenSort::MtimeDesc => nb
                    .mtime
                    .cmp(&na.mtime)
                    .then_with(|| nb.allocated_bytes.cmp(&na.allocated_bytes)),
                ChildrenSort::MtimeAsc => na
                    .mtime
                    .cmp(&nb.mtime)
                    .then_with(|| nb.allocated_bytes.cmp(&na.allocated_bytes)),
            }
        });

        let total_children = child_ids.len();
        let clamped_limit = limit.clamp(1, 500);
        let start = offset.min(total_children);
        let end = start.saturating_add(clamped_limit).min(total_children);
        let children = child_ids[start..end]
            .iter()
            .filter_map(|&cid| self.node_summary(cid))
            .collect();

        Some(IndexChildrenPage {
            parent: parent_summary,
            breadcrumbs,
            children,
            total_children,
            offset: start,
            limit: clamped_limit,
            has_more: end < total_children,
        })
    }

    pub fn summary(&self) -> IndexSummary {
        let root = self.nodes.first();
        let indexed_allocated_bytes = root.map_or(0, |n| n.allocated_bytes);
        let indexed_apparent_bytes = root.map_or(0, |n| n.apparent_bytes);
        let dataless_bytes = root.map_or(0, |n| n.dataless_bytes);

        let system_volumes_bytes = self
            .volume
            .used_bytes
            .saturating_sub(self.volume.data_used_bytes.max(indexed_allocated_bytes));
        let unindexed_other_bytes = self
            .volume
            .used_bytes
            .saturating_sub(indexed_allocated_bytes)
            .saturating_sub(system_volumes_bytes);

        IndexSummary {
            generation: self.generation,
            indexed_at: self.indexed_at,
            duration_ms: self.duration_ms,
            root_id: 0,
            home_id: self.home_id,
            node_count: self.nodes.len(),
            file_count: self.file_count,
            dir_count: self.dir_count,
            total_capacity_bytes: self.volume.total_capacity_bytes,
            used_bytes: self.volume.used_bytes,
            free_bytes: self.volume.free_bytes,
            purgeable_bytes: self.volume.purgeable_bytes,
            snapshot_count: self.volume.snapshot_count,
            indexed_allocated_bytes,
            indexed_apparent_bytes,
            dataless_bytes,
            compressed_files: self.compressed_files,
            hardlink_saved_bytes: self.hardlink_saved_bytes,
            system_volumes_bytes,
            unindexed_other_bytes,
            categories: self.category_totals.clone(),
            locked_paths: self.locked_paths.clone(),
            has_full_disk_access: self.volume.has_full_disk_access,
            partial: self.volume.partial,
        }
    }

    /// Walks a subtree cleanly to gather up to `limit` largest regular files >= `min_bytes`.
    pub fn collect_large_files(
        &self,
        scope: Option<u32>,
        min_bytes: u64,
        limit: usize,
    ) -> Vec<LargeFileEntry> {
        let start = scope.unwrap_or(0);
        if (start as usize) >= self.nodes.len() {
            return Vec::new();
        }
        let mut stack = vec![start];
        let mut files: Vec<(u64, u32)> = Vec::new();

        while let Some(id) = stack.pop() {
            let n = &self.nodes[id as usize];
            if n.kind == NodeKind::File {
                if n.allocated_bytes >= min_bytes {
                    files.push((n.allocated_bytes, id));
                }
                continue;
            }
            let mut c = n.first_child;
            while c != u32::MAX {
                let cn = &self.nodes[c as usize];
                if cn.kind == NodeKind::File {
                    if cn.allocated_bytes >= min_bytes {
                        files.push((cn.allocated_bytes, c));
                    }
                } else if cn.kind.is_dir_like() && cn.allocated_bytes >= min_bytes {
                    stack.push(c);
                }
                c = cn.next_sibling;
            }
        }

        files.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
        files.truncate(limit);

        files
            .into_iter()
            .filter_map(|(_, id)| {
                let n = self.nodes.get(id as usize)?;
                Some(LargeFileEntry {
                    node_id: id,
                    name: self.node_name(id).to_string(),
                    path: self.node_path(id).to_string_lossy().into_owned(),
                    allocated_bytes: n.allocated_bytes,
                    apparent_bytes: n.apparent_bytes,
                    mtime: n.mtime,
                    atime: n.atime,
                    category: n.category,
                    safety: n.safety,
                    dataless: (n.flags & FLAG_DATALESS) != 0,
                    compressed: (n.flags & FLAG_COMPRESSED) != 0,
                })
            })
            .collect()
    }

    /// Collects the top `limit` heaviest directories by allocated bytes across the tree.
    /// Excludes the root node (0) so child subtrees are returned.
    pub fn collect_top_directories(&self, limit: usize) -> Vec<(String, u64)> {
        let mut dirs: Vec<(u64, u32)> = Vec::new();
        for (id, node) in self.nodes.iter().enumerate().skip(1) {
            if node.kind.is_dir_like() && node.allocated_bytes > 0 {
                dirs.push((node.allocated_bytes, id as u32));
            }
        }
        dirs.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
        dirs.truncate(limit);
        dirs.into_iter()
            .map(|(bytes, id)| (self.node_path(id).to_string_lossy().into_owned(), bytes))
            .collect()
    }

    /// Deduplicates hardlinks across `(dev, ino)` preferring canonical store locations first,
    /// then aggregates size, item counts, mtime, and category totals bottom-up.
    pub fn finalize_accounting(&mut self) {
        if self.nodes.is_empty() {
            return;
        }

        // Group multi-link files by `(dev, ino)` to pick a single canonical owner.
        let mut inodes: HashMap<(u64, u64), Vec<u32>> = HashMap::new();
        for (idx, n) in self.nodes.iter().enumerate() {
            if n.kind == NodeKind::File && n.nlink > 1 && n.dev != 0 && n.ino != 0 {
                inodes.entry((n.dev, n.ino)).or_default().push(idx as u32);
            }
        }

        let mut hardlink_saved = 0u64;
        for ids in inodes.values_mut() {
            ids.sort_by_key(|&id| {
                let n = &self.nodes[id as usize];
                (canonical_priority(n.category, n.rule_idx), id)
            });
            if let Some((&canonical, duplicates)) = ids.split_first() {
                let raw = self.nodes[canonical as usize].raw_allocated_bytes;
                let nlink = self.nodes[canonical as usize].nlink;
                self.nodes[canonical as usize].allocated_bytes = raw;
                self.nodes[canonical as usize].shared_bytes = raw;
                self.nodes[canonical as usize].exclusive_bytes = 0;
                self.nodes[canonical as usize].flags |= FLAG_HARDLINK;
                for &dup in duplicates {
                    let dn = &mut self.nodes[dup as usize];
                    dn.allocated_bytes = 0;
                    dn.shared_bytes = dn.raw_allocated_bytes;
                    dn.exclusive_bytes = 0;
                    dn.flags |= FLAG_HARDLINK;
                    hardlink_saved = hardlink_saved.saturating_add(dn.raw_allocated_bytes);
                }
                if nlink as usize > ids.len() && duplicates.is_empty() {
                    // Single indexed hardlink whose peer lives outside indexed roots:
                    // keep `allocated_bytes = raw`, mark as shared & hardlinked.
                    self.nodes[canonical as usize].flags |= FLAG_HARDLINK;
                }
            }
        }
        self.hardlink_saved_bytes = hardlink_saved;

        // Bottom-up pass: parent < child guarantees children precede parents in reverse order.
        let mut file_count = 0u64;
        let mut dir_count = 0u64;
        let mut compressed_files = 0u64;
        let mut cat_alloc = [0u64; 14];
        let mut cat_app = [0u64; 14];
        let mut cat_dataless = [0u64; 14];
        let mut cat_cleanable = [0u64; 14];
        let mut cat_items = [0u32; 14];

        for id in (0..self.nodes.len()).rev() {
            let (
                kind,
                is_comp,
                cat_idx,
                safety,
                alloc,
                app,
                excl,
                shared,
                dataless,
                item_c,
                mtime,
                parent,
            ) = {
                let n = &self.nodes[id];
                (
                    n.kind,
                    (n.flags & FLAG_COMPRESSED) != 0,
                    n.category as usize,
                    n.safety,
                    n.allocated_bytes,
                    n.apparent_bytes,
                    n.exclusive_bytes,
                    n.shared_bytes,
                    n.dataless_bytes,
                    n.item_count,
                    n.mtime,
                    n.parent,
                )
            };

            if kind.is_dir_like() {
                dir_count += 1;
            } else {
                if kind == NodeKind::File {
                    file_count += 1;
                    if is_comp {
                        compressed_files += 1;
                    }
                }
                if cat_idx < 14 {
                    cat_alloc[cat_idx] = cat_alloc[cat_idx].saturating_add(alloc);
                    cat_app[cat_idx] = cat_app[cat_idx].saturating_add(app);
                    cat_dataless[cat_idx] = cat_dataless[cat_idx].saturating_add(dataless);
                    if safety.is_cleanable() {
                        cat_cleanable[cat_idx] = cat_cleanable[cat_idx].saturating_add(alloc);
                    }
                    cat_items[cat_idx] = cat_items[cat_idx].saturating_add(1);
                }
            }

            if parent != u32::MAX && (parent as usize) < id {
                let p = &mut self.nodes[parent as usize];
                p.allocated_bytes = p.allocated_bytes.saturating_add(alloc);
                p.apparent_bytes = p.apparent_bytes.saturating_add(app);
                p.exclusive_bytes = p.exclusive_bytes.saturating_add(excl);
                p.shared_bytes = p.shared_bytes.saturating_add(shared);
                p.dataless_bytes = p.dataless_bytes.saturating_add(dataless);
                let add_items = if kind.is_dir_like() {
                    item_c.saturating_add(1)
                } else {
                    1
                };
                p.item_count = p.item_count.saturating_add(add_items);
                if mtime > p.mtime {
                    p.mtime = mtime;
                }
            }
        }

        self.file_count = file_count;
        self.dir_count = dir_count;
        self.compressed_files = compressed_files;

        let mut totals: Vec<CategoryTotal> = StorageCategory::ALL
            .iter()
            .enumerate()
            .filter_map(|(idx, &cat)| {
                let allocated_bytes = cat_alloc[idx];
                let apparent_bytes = cat_app[idx];
                let dataless_bytes = cat_dataless[idx];
                let item_count = cat_items[idx];
                if allocated_bytes == 0 && apparent_bytes == 0 && dataless_bytes == 0 {
                    return None;
                }
                Some(CategoryTotal {
                    category: cat,
                    id: cat.id().to_string(),
                    label: cat.label().to_string(),
                    allocated_bytes,
                    apparent_bytes,
                    dataless_bytes,
                    cleanable_bytes: cat_cleanable[idx],
                    item_count,
                })
            })
            .collect();

        totals.sort_by_key(|a| std::cmp::Reverse(a.allocated_bytes));
        self.category_totals = totals;
    }

    pub fn new_empty(
        generation: u64,
        indexed_at: u64,
        root_path: PathBuf,
        home_path: PathBuf,
        volume: VolumeSnapshot,
    ) -> Self {
        Self {
            generation,
            indexed_at,
            duration_ms: 0,
            root_path,
            home_path,
            home_id: None,
            nodes: Vec::new(),
            names: Vec::new(),
            volume,
            file_count: 0,
            dir_count: 0,
            compressed_files: 0,
            hardlink_saved_bytes: 0,
            locked_paths: Vec::new(),
            category_totals: Vec::new(),
        }
    }

    pub fn push_name(&mut self, name: &str) -> (u32, u16) {
        let bytes = name.as_bytes();
        let len = bytes.len().min(usize::from(u16::MAX));
        let off = self.names.len().min(u32::MAX as usize) as u32;
        self.names.extend_from_slice(&bytes[..len]);
        (off, len as u16)
    }

    pub fn new_rule_none() -> u16 {
        RULE_NONE
    }
}

/// Prefer attributing shared hardlink physical bytes to canonical content stores
/// rather than consumer `node_modules` or build directories.
fn canonical_priority(category: StorageCategory, rule_idx: u16) -> u8 {
    match (category, rule_id_from_idx(rule_idx)) {
        (_, Some("pnpm_store" | "homebrew" | "cargo_toolchain" | "uv_cache" | "npm_cache")) => 0,
        (StorageCategory::Homebrew | StorageCategory::DevToolchains, _) => 1,
        (StorageCategory::Projects, Some("project_node_modules" | "project_venv")) => 3,
        _ => 2,
    }
}

pub fn is_macos_package_name(name: &str) -> bool {
    const EXTENSIONS: &[&str] = &[
        ".app",
        ".framework",
        ".xcodeproj",
        ".xcworkspace",
        ".xcarchive",
        ".photoslibrary",
        ".avd",
        ".bundle",
        ".kext",
        ".plugin",
        ".prefPane",
    ];
    let lower = name.to_ascii_lowercase();
    EXTENSIONS
        .iter()
        .any(|ext| lower.ends_with(&ext.to_ascii_lowercase()))
}
