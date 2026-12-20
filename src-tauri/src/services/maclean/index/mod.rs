// Unified APFS-aware disk index module.

pub mod derive;
pub mod tree;
pub mod walker;

pub use derive::{
    collect_system_scan_config, dir_bytes_or_walk, subtree_allocated_excluding,
    walk_allocated_paths,
};
pub use tree::{
    CategoryTotal, ChildrenSort, IndexBreadcrumb, IndexChildrenPage, IndexNode, IndexNodeSummary,
    IndexProgress, IndexSummary, LargeFileEntry, LockedEntry, NodeKind, StorageIndex,
    VolumeSnapshot, FLAG_COMPRESSED, FLAG_DATALESS, FLAG_HARDLINK, FLAG_PROTECTED, FLAG_SPARSE,
    SF_DATALESS, UF_COMPRESSED,
};
pub use walker::{build_index, classify_file_flags, ScanConfig};

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::maclean::catalog::registry::SafetyClass;
    use crate::services::maclean::store::Rules;
    use std::fs::{self, hard_link, File};
    use std::io::Write;
    use std::os::unix::fs::{symlink, MetadataExt, PermissionsExt};
    use std::path::{Path, PathBuf};
    use std::sync::atomic::AtomicBool;
    use std::time::{SystemTime, UNIX_EPOCH};

    struct TestDir(PathBuf);

    impl TestDir {
        fn new(label: &str) -> Self {
            let unique = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_or(0, |d| d.as_nanos());
            let dir = std::env::temp_dir().join(format!(
                "stackroost-idx-{label}-{}-{unique}",
                std::process::id()
            ));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            restore_perms(&self.0);
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn restore_perms(dir: &Path) {
        if let Ok(rd) = fs::read_dir(dir) {
            for e in rd.flatten() {
                let p = e.path();
                if let Ok(m) = fs::symlink_metadata(&p) {
                    if m.is_dir() {
                        let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o755));
                        restore_perms(&p);
                    }
                }
            }
        }
        let _ = fs::set_permissions(dir, fs::Permissions::from_mode(0o755));
    }

    fn make_cfg(root: &Path, home: &Path, volume: VolumeSnapshot) -> ScanConfig {
        ScanConfig {
            generation: 1,
            root_path: root.to_path_buf(),
            home_path: home.to_path_buf(),
            brew_prefix: None,
            roots: vec![home.to_path_buf()],
            rules: Rules::default(),
            volume,
            num_threads: 2,
        }
    }

    #[test]
    fn deduplicates_hardlinks_and_credits_canonical_store() {
        let tmp = TestDir::new("hardlinks");
        let root = tmp.path();
        let home = root.join("home");
        let store_dir = home.join("Library/pnpm/store/v3");
        let nm_dir = home.join("Projects/demo/node_modules/pkg");
        fs::create_dir_all(&store_dir).unwrap();
        fs::create_dir_all(&nm_dir).unwrap();

        let store_blob = store_dir.join("blob.bin");
        {
            let mut f = File::create(&store_blob).unwrap();
            f.write_all(&vec![b'A'; 64 * 1024]).unwrap();
            f.sync_all().unwrap();
        }
        let link_blob = nm_dir.join("blob.bin");
        hard_link(&store_blob, &link_blob).unwrap();

        let expected_blob_alloc = fs::metadata(&store_blob).unwrap().blocks() * 512;
        assert!(expected_blob_alloc > 0);

        let cancel = AtomicBool::new(false);
        let cfg = make_cfg(
            root,
            &home,
            VolumeSnapshot {
                total_capacity_bytes: expected_blob_alloc + 1_000_000,
                used_bytes: expected_blob_alloc + 500_000,
                data_used_bytes: expected_blob_alloc + 200_000,
                free_bytes: 500_000,
                has_full_disk_access: true,
                ..Default::default()
            },
        );
        let idx = build_index(&cfg, &cancel, |_| {}).unwrap();

        let store_node = idx
            .node_summary(idx.find_path(&store_blob).unwrap())
            .unwrap();
        let link_node = idx
            .node_summary(idx.find_path(&link_blob).unwrap())
            .unwrap();
        assert!(store_node.hardlinked);
        assert!(link_node.hardlinked);
        assert_eq!(store_node.allocated_bytes, expected_blob_alloc);
        assert_eq!(link_node.allocated_bytes, 0);
        assert_eq!(link_node.shared_bytes, expected_blob_alloc);
        assert_eq!(link_node.exclusive_bytes, 0);

        let summary = idx.summary();
        assert_eq!(summary.indexed_allocated_bytes, expected_blob_alloc);
        assert_eq!(summary.hardlink_saved_bytes, expected_blob_alloc);

        // Accounting identity holds identically.
        let cat_sum: u64 = summary.categories.iter().map(|c| c.allocated_bytes).sum();
        assert_eq!(cat_sum, summary.indexed_allocated_bytes);
        assert_eq!(
            cat_sum + summary.system_volumes_bytes + summary.unindexed_other_bytes,
            summary.used_bytes
        );
    }

    #[test]
    fn classifies_dataless_compressed_and_sparse_files_cleanly() {
        let (dl_flags, dl_bytes, dl_alloc) = classify_file_flags(SF_DATALESS, 50_000_000, 0);
        assert_ne!(dl_flags & FLAG_DATALESS, 0);
        assert_eq!(dl_flags & FLAG_SPARSE, 0);
        assert_eq!(dl_bytes, 50_000_000);
        assert_eq!(dl_alloc, 0);

        let (cmp_flags, cmp_dl, _) = classify_file_flags(UF_COMPRESSED, 100_000, 20_480);
        assert_ne!(cmp_flags & FLAG_COMPRESSED, 0);
        assert_eq!(cmp_flags & FLAG_SPARSE, 0);
        assert_eq!(cmp_dl, 0);

        let tmp = TestDir::new("sparse");
        let root = tmp.path();
        let home = root.join("home");
        fs::create_dir_all(&home).unwrap();
        let sparse_path = home.join("sparse.img");
        {
            let f = File::create(&sparse_path).unwrap();
            f.set_len(4 * 1024 * 1024).unwrap();
            f.sync_all().unwrap();
        }
        let meta = fs::metadata(&sparse_path).unwrap();
        let raw_alloc = meta.blocks() * 512;
        assert!(raw_alloc < 4 * 1024 * 1024);

        let idx = build_index(
            &make_cfg(root, &home, VolumeSnapshot::default()),
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap();
        let node = idx
            .node_summary(idx.find_path(&sparse_path).unwrap())
            .unwrap();
        assert_eq!(node.apparent_bytes, 4 * 1024 * 1024);
        assert_eq!(node.allocated_bytes, raw_alloc);
        assert!(node.sparse);
        assert!(!node.dataless);
    }

    #[test]
    fn survives_symlink_loops_and_marks_protected_and_locked_dirs() {
        let tmp = TestDir::new("safety-loop");
        let root = tmp.path();
        let home = root.join("home");
        let proj = home.join("Projects/app");
        let git_dir = proj.join(".git");
        let locked_dir = home.join("secret_locked");
        let mail_dir = home.join("Library/Mail");
        fs::create_dir_all(&git_dir).unwrap();
        fs::create_dir_all(&locked_dir).unwrap();
        fs::create_dir_all(&mail_dir).unwrap();

        fs::write(git_dir.join("HEAD"), b"ref: refs/heads/main\n").unwrap();
        fs::write(proj.join(".env.local"), b"SECRET=123\n").unwrap();
        fs::write(locked_dir.join("inside.txt"), b"cannot read").unwrap();
        fs::write(mail_dir.join("db.sqlite"), b"mail").unwrap();
        symlink(&home, proj.join("loop_to_home")).unwrap();

        // Restrict permissions on `locked_dir` so non-root encounters `PermissionDenied`.
        fs::set_permissions(&locked_dir, fs::Permissions::from_mode(0o000)).unwrap();

        let idx = build_index(
            &make_cfg(
                root,
                &home,
                VolumeSnapshot {
                    has_full_disk_access: false,
                    ..Default::default()
                },
            ),
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap();

        // Restoring permissions immediately so teardown never leaks.
        let _ = fs::set_permissions(&locked_dir, fs::Permissions::from_mode(0o755));

        let loop_node = idx
            .node_summary(idx.find_path(&proj.join("loop_to_home")).unwrap())
            .unwrap();
        assert_eq!(loop_node.kind, NodeKind::Symlink);

        let git_head = idx
            .node_summary(idx.find_path(&git_dir.join("HEAD")).unwrap())
            .unwrap();
        assert!(git_head.protected);
        assert_eq!(git_head.safety, SafetyClass::Protected);

        let env_node = idx
            .node_summary(idx.find_path(&proj.join(".env.local")).unwrap())
            .unwrap();
        assert!(env_node.protected);

        let mail_node = idx.node_summary(idx.find_path(&mail_dir).unwrap()).unwrap();
        assert_eq!(mail_node.kind, NodeKind::Locked);
        assert!(idx
            .locked_paths
            .iter()
            .any(|l| l.path == mail_dir.to_string_lossy() && l.reason == "full_disk_access"));

        // Verify `locked_dir` is marked `Locked` when running as non-root.
        if unsafe { libc::geteuid() } != 0 {
            let locked_node = idx
                .node_summary(idx.find_path(&locked_dir).unwrap())
                .unwrap();
            assert_eq!(locked_node.kind, NodeKind::Locked);
        }
    }

    #[test]
    fn paginates_sorts_collects_large_files_and_exclusions() {
        let tmp = TestDir::new("paging");
        let root = tmp.path();
        let home = root.join("home");
        let docs = home.join("Documents");
        let caches = home.join("Library/Caches/bigapp");
        fs::create_dir_all(&docs).unwrap();
        fs::create_dir_all(&caches).unwrap();

        {
            let mut f = File::create(docs.join("alpha.bin")).unwrap();
            f.write_all(&vec![1u8; 32 * 1024]).unwrap();
        }
        {
            let mut f = File::create(caches.join("cache.bin")).unwrap();
            f.write_all(&vec![2u8; 64 * 1024]).unwrap();
        }
        fs::write(docs.join("beta.txt"), b"tiny").unwrap();

        let idx = build_index(
            &make_cfg(root, &home, VolumeSnapshot::default()),
            &AtomicBool::new(false),
            |_| {},
        )
        .unwrap();

        let docs_id = idx.find_path(&docs).unwrap();
        let page1 = idx
            .children_page(docs_id, 0, 1, ChildrenSort::AllocatedDesc)
            .unwrap();
        assert_eq!(page1.total_children, 2);
        assert!(page1.has_more);
        assert_eq!(page1.children[0].name, "alpha.bin");

        let page2 = idx
            .children_page(docs_id, 1, 1, ChildrenSort::NameAsc)
            .unwrap();
        assert!(!page2.has_more);
        assert_eq!(page2.children[0].name, "beta.txt");

        let large = idx.collect_large_files(None, 20 * 1024, 10);
        assert_eq!(large.len(), 2);
        assert_eq!(large[0].name, "cache.bin");

        // Exclusion lookup skips `Library` entirely without running any subprocesses.
        let home_id = idx.home_id.unwrap();
        let docs_only = subtree_allocated_excluding(&idx, home_id, &["Library"]);
        assert_eq!(docs_only, idx.dir_bytes(&docs).unwrap());
    }

    #[test]
    fn honors_cancellation_immediately() {
        let tmp = TestDir::new("cancel");
        let root = tmp.path();
        let home = root.join("home");
        fs::create_dir_all(&home).unwrap();
        let cancel = AtomicBool::new(true);
        let res = build_index(
            &make_cfg(root, &home, VolumeSnapshot::default()),
            &cancel,
            |_| {},
        );
        assert!(res.is_err());
    }
}
