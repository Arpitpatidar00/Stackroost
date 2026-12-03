# Mac Clean — Storage Improvement Plan (v2)

> Follow-up to `docs/maclean/PLAN.md` (v1, shipped). Built from the external storage audit plus a
> re-verification against the code on 2026-11-29. Work one phase at a time; each phase ends with
> green gates (`npm run typecheck && npm run lint && npm test`, `cargo clippy -D warnings`,
> `cargo test`, `npm run test:e2e:smoke`) and its own commit(s).
>
> **The problem in one line:** the overview measures ~7 hardcoded folders and dumps the rest into
> "Other users & system data"; drill-down stops at 1 level / 10 children; five separate `du` walks
> disagree with each other; and a few cleaners are unsafe or mislabeled.

---

## 0. Verification status of the audit

| Audit claim                                                                                                                                              | Status        | Evidence                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------- |
| Deep-scan action names mismatch the UI (`users_and_groups`, `grant_fda` vs `open_users_settings`, `open_full_disk_access`); `purge_cache` has no handler | **Confirmed** | `deep.rs:331,506,806` vs `DeepScanCategoryRow.tsx:131-133`  |
| `old_installers` matches every `.zip` in Downloads                                                                                                       | **Confirmed** | `catalog.rs:596`                                            |
| `android_images` deletes every system image, ignoring AVD references                                                                                     | **Confirmed** | `clean.rs:227`, `catalog.rs:574` (no `~/.android/avd` read) |
| Ghost: hardcoded `/Users/devarpit` fallback; cask tokens mixed into bundle-id set; apparent size                                                         | **Confirmed** | `ghost.rs:49,66-74,153,165`                                 |
| Ghost confirm says "permanently delete" but moves to Trash                                                                                               | **Confirmed** | `commands/maclean.rs:615`                                   |
| Trash via `std::fs::rename` (no Put Back, fails on `EXDEV`)                                                                                              | **Confirmed** | `clean.rs:16-28`                                            |
| `project_roots` defaults to `~/Desktop` only, but Projects page promises 4 roots                                                                         | **Confirmed** | `maclean_store.rs:28`, `ProjectsPage.tsx:103`               |
| Trends hardcode `swap_used_bytes: 0`                                                                                                                     | **Confirmed** | `commands/maclean.rs:82`                                    |
| Purgeable via `/usr/bin/swift -e`                                                                                                                        | **Confirmed** | `disk.rs:278`                                               |
| APFS snapshots report `bytes: 0`                                                                                                                         | **Confirmed** | `deep.rs:303`                                               |
| Drill-down truncates at 10 children, 1 level                                                                                                             | **Confirmed** | `explore.rs:88`                                             |
| Large files / duplicates scan only Desktop, Documents, Downloads                                                                                         | **Confirmed** | `explore.rs:101`, `duplicates.rs:40-46`                     |

**Additional findings (not in the audit):**

| Finding                                                                                                                                                                                                                     | Where                                                                                   | Why it matters                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mac Clean bypasses `core::exec::run` almost everywhere: raw `Command::new` with **no timeout** for `df`, `diskutil`, `tmutil`, `swift`, `brew`, `plutil`, `launchctl`, `defaults`, `du`, `ps`, `pmset`, `sysctl`, `vm_stat` | `disk.rs`, `ghost.rs`, `measure.rs`, `catalog.rs`, `energy.rs`, `memory.rs`, `tools.rs` | A hung `diskutil`/`tmutil` blocks a `spawn_blocking` worker forever. CLAUDE.md requires argv + enforced timeouts via `core::exec`. Only `deep.rs` uses it. |
| Ignored command output: `let _ = Command::new("launchctl").args(["unload", …]).status()`                                                                                                                                    | `ghost.rs:419`                                                                          | Violates the "no ignored outputs" rule. `unload` is also deprecated (`bootout gui/<uid>`). The guard test misses it, so the guard needs widening too.      |
| `brew list --cask` is run without `BrewLock` and without the resolved brew prefix                                                                                                                                           | `ghost.rs:66`                                                                           | It may resolve a different brew than the app uses, and it races with brew mutations.                                                                       |
| Thin test coverage where the bugs are: `ghost.rs` 2 tests, `trends.rs` 1, `projects.rs` 3, `duplicates.rs` 3, `store.rs` 0                                                                                                  | services/maclean                                                                        | Every bug above landed in the least-tested files.                                                                                                          |
| A third plan, `docs/storage_analyzer_phased_prompts.md`, overlaps this one                                                                                                                                                  | docs/                                                                                   | Retire or merge it once Phase 3 lands, so there is a single plan.                                                                                          |

---

## 1. Decisions needed before starting (yours to make)

These conflict with decisions recorded in v1 `PLAN.md §2`, so they need an explicit yes or no:

| #   | Question                                                                                                                                                                   | Options                                                                                                                                                        | Recommendation                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| D1  | **Doctor ↔ Mac Clean overlap.** v1 says "Doctor stays untouched". The audit wants Doctor's ollama, vscode, pnpm-orphan and uv logic in Mac Clean.                          | (a) Move them into Mac Clean; (b) **extract shared engines into `services/storage_engines/` that both modules call**; (c) leave as is                          | **(b)**. One implementation, and both UIs keep working.                                                              |
| D2  | **Snapshot deletion / thinning needs root.** v1's non-goal is "nothing deletes as admin".                                                                                  | (a) Keep the non-goal and only show guidance plus a `tmutil` command to copy; (b) allow `tmutil thinlocalsnapshots` (not delete) behind admin + native confirm | **(a)** for now; revisit after Phase 3.                                                                              |
| D3  | **Native Trash** needs `NSFileManager.trashItem`. That means either a new dependency (`objc2-foundation`, or the `trash` crate), or Finder AppleScript through `osascript` | dep vs osascript                                                                                                                                               | **`objc2-foundation`**: it is maintained, and Finder AppleScript wakes Finder and prompts for Automation consent.    |
| D4  | **Unified scanner dependency**: `jwalk` (parallel walk) vs hand-rolled `rayon` + `getattrlistbulk`                                                                         | jwalk / custom                                                                                                                                                 | Start with **`jwalk` + `std::os::unix::fs::MetadataExt`**; switch to `getattrlistbulk` only if benchmarks demand it. |
| D5  | Default project roots                                                                                                                                                      | `~/Desktop` only vs auto-detect existing `~/Desktop ~/Developer ~/Projects ~/Code ~/workspace ~/src`                                                           | **Auto-detect** the ones that exist, and migrate existing settings by adding to them, never replacing.               |

---

## 2. Phases

Each phase has a goal, the work, the files, the tests, and exit criteria. Phases 1–2 are small and
safety-critical, so do them first. Phases 3–4 are the big architectural win.

### Phase 1 — Safety & correctness bugs (≈ 1–2 days) — _do first_

Goal: nothing in Mac Clean can delete the wrong thing or lie about what it did.

1. **`old_installers` `.zip`**: match only `.dmg`, `.pkg` and `.mpkg`, plus `.zip` files whose central directory
   contains a top-level `*.app/` (read the zip listing in Rust; don't extract). Add tests for a
   personal zip (must not match) and an app zip (must match).
2. **`android_images`**: parse `~/.android/avd/*.avd/config.ini` (`image.sysdir.1`). Delete only
   unreferenced `system-images/<api>/<tag>/<abi>` directories, re-checked at clean time. Rename the
   item to "Unreferenced Android system images" and list the kept images in the note.
3. **Ghost scanner**:
   - Remove the `/Users/devarpit` fallback (use `AppContext` home, or error).
   - Build the installed set from bundle IDs only: `/Applications`, `~/Applications`,
     `/Applications/Setapp`, plus `brew info --cask --json=v2 --installed` → `artifacts[].app` →
     read each `Info.plist` `CFBundleIdentifier`. Run under `BrewLock` with the resolved brew path.
   - Tighten `is_third_party_bundle_id`: require ≥ 3 reverse-DNS segments, and drop known CLI/config
     dirs (allowlist file in Rust).
   - Size by allocated blocks (`blocks() * 512`), not `len()`.
   - LaunchAgents: `launchctl bootout gui/<uid> <plist>` through `core::exec::run`, check the result,
     and skip trashing the plist if bootout fails with anything except "not loaded".
   - Fix the confirm copy: "moves … to the Trash".
4. **Deep-scan action names**: put the names in one Rust `enum DeepAction`, serialized as `snake_case`, and mirror it
   as a zod enum (`maclean.schema.ts`). Then the UI switch is exhaustive and the mismatch can't come back.
   Wire `purge_cache`, or remove it if it has no safe action (with D2 = (a), it becomes guidance text).
5. **Trash mover** (`clean.rs::move_to_trash`): handle `EXDEV` by refusing with a clear error until
   Phase 7 brings native trash. Never copy+delete silently.

Tests: a failing test first for each bug (CLAUDE rule), with a temp `$HOME` tree.
Exit: all five bugs have regression tests; manual run of Ghost + Cleanup on this Mac.

### Phase 2 — Execution hygiene & guard hardening (≈ 1 day)

Goal: Mac Clean follows the repo's Rust safety rules everywhere.

1. Replace every raw `Command::new` in `services/maclean/*` with `core::exec::run` (explicit timeout
   per call: `df`/`sysctl` 5 s, `diskutil`/`tmutil` 15 s, `du` measured per path with a cancel token).
2. Replace `/usr/bin/swift -e` purgeable with a native call:
   `URLResourceValues.volumeAvailableCapacityForImportantUsage` via `objc2-foundation` (D3 dep), or
   `getattrlist(ATTR_VOL_SPACEAVAIL…)` + `CacheDelete` unavailable → report "unknown", never guess.
3. Widen the guards: `guard_no_ignored_outputs` must catch `let _ = …status()` / `.output()`; add
   `guard_exec_only` to forbid `Command::new` outside `core::exec` (allowlist the PTY module if
   needed).
4. Fix `swap_used_bytes: 0` in trends by reading the memory sampler that already exists (`memory.rs:255`).

Exit: the new guards pass, `grep Command::new src-tauri/src/services/maclean` is empty, and there are no behaviour changes.

### Phase 3 — Unified APFS-aware scanner (≈ 1–1.5 weeks) — _the core fix_

Goal: one walk, one tree, every number in the app comes from it, and there's no blind spot.

1. New `services/maclean/index/` (arena tree):
   - Node: `name, parent, kind (dir/file/symlink), apparent, allocated (blocks*512), files_count,
mtime, atime, flags (dataless/compressed/hardlinked), category tag`.
   - Hardlinks: track `(dev, ino)` with `nlink > 1` in a set and count allocated bytes once. Store
     the "shared" bytes per node so the UI can say "2.1 GB apparent, ~180 MB freed".
   - `SF_DATALESS` (iCloud evicted) → allocated 0, flagged.
   - Don't cross mount points (`st_dev` change) except into explicitly listed volumes.
   - Roots: `$HOME`, `/Applications`, `/Library`, `/opt/homebrew` or the resolved brew prefix, `/usr/local`.
     TCC-blocked dirs become **explicit "Locked — needs Full Disk Access" nodes** with their own
     row, not silently absorbed into "Other".
2. Streaming: emit `maclean://index-progress` (bytes walked, current dir) and `maclean://index-ready`;
   keep the tree in `State<StorageIndex>` with a generation number; cancellable.
3. Derive everything from it: Storage Map categories, drill-down (any depth), Large Files (any
   scope), Projects artifacts, Apps & AI sizes. Delete `measure::du` callers one by one and keep
   `du` only as a fallback for the root-helper deep scan.
4. Category tagging is data-driven: one registry `catalog/registry.rs` mapping path globs →
   `{category, safety: safe_cache | rebuildable | container_vm | sdk | ai_model | personal | protected}`.
   Overview, explorer badges and cleanup groups all read it.
5. Accounting identity, enforced by a test: `sum(categories) + locked + system_volumes + snapshots/purgeable
== data_volume_used` (± tolerance). The "Other" bucket must shrink to unreadable system paths only.
6. Benchmark on this Mac: the target is a full `$HOME` index in under the current combined Overview +
   Projects + Apps time. Record the numbers in the PR.

IPC (five-place contract per CLAUDE.md): `maclean_index_start`, `maclean_index_cancel`,
`maclean_index_children(nodeId, limit, offset, sort)`, `maclean_index_summary`. Zod schemas, mock
handlers and the registry contract entry are all required. Keep paging server-side (never send the whole tree).

Tests: temp-tree fixtures with hardlinks, sparse files, nested mounts (skip), permission-denied dirs,
symlink loops; accounting-identity test; cancel test.
Exit: Overview's "Other users & system data" on this Mac drops to a level you can explain, and is shown next to the old number in the PR.

### Phase 4 — Interactive Space Explorer UI (≈ 1 week)

Goal: you can see where _every_ GB went and act on it.

1. New `features/maclean/components/SpaceExplorer/`: a squarified treemap (hand-rolled SVG, no chart lib;
   colors from theme tokens per safety class) and a synchronized column/list browser. Unlimited depth,
   breadcrumbs, keyboard nav (←/→/↑/↓, Enter, Backspace), and a hover card (allocated, apparent, files,
   last modified, shared bytes).
2. Node actions: Reveal in Finder, Open in Terminal (existing PTY drawer), Move to Trash (through the
   Rust mutation gate + native confirm; the frontend sends a node id, and Rust re-resolves and re-checks
   protections), and "Clean via tool" when the registry knows a CLI (e.g. `pnpm store prune`).
3. Replace `StorageMap` + `StorageMapDrilldown` with the explorer. Keep `DiskSummary`.
4. Make `WorthALook` / `CausesList` actionable: Empty Trash… (Rust, native confirm), Open Software
   Update, Reveal, Open Docker, Open Devices.
5. E2E: extend `e2e/specs/storage/` with drill 3 levels, keyboard nav, trash-confirm cancel → no change.

Exit: PRODUCT.md bar (no hex, tokens only, dark mode flat), no `INEFFECTIVE_DYNAMIC_IMPORT`, and E2E is green.

### Phase 5 — Developer catalog expansion + shared engines (≈ 1–1.5 weeks)

Goal: every common Mac dev stack's bloat is measured, labeled honestly, and cleanable where safe.
Depends on D1. All entries go into the Phase 3 registry, not new ad-hoc code.

1. **Shared engines** (per D1 = b): extract `doctor/ollama.rs` (deduped blobs, atime, in-use,
   `ollama rm`), `doctor/vscode.rs` (orphan `workspaceStorage`, `VACUUM`), and the `doctor/deepscan.rs`
   pnpm-orphan and uv logic into `services/storage_engines/`. Doctor and Mac Clean both call it.
2. **Containers/VMs**: OrbStack, Colima, Lima, Podman, Rancher, UTM, Parallels (sizes, allocated vs apparent),
   reusing `local_docker` detection. Docker: stopped containers, unused volumes (unticked, and list them by name),
   buildx cache.
3. **Apple**: simulator runtimes (`xcrun simctl runtime list -j`, delete via `simctl runtime delete`
   for unused ones), SwiftUI Previews, SwiftPM caches, watch/tv/visionOS DeviceSupport, Archives
   (keep latest N per app).
4. **Android/JVM**: per-AVD qcow2 sizes (link to Devices), Gradle caches/wrapper/daemon, Maven, Android
   Studio caches.
5. **Toolchains**: cargo registry/git, old rustup toolchains, uv, pip, poetry, conda pkgs, go mod +
   go-build, bun, deno, yarn berry, old nvm/fnm/mise Node versions (never the active/default one),
   Playwright/Puppeteer/Cypress browsers, composer, nuget.
6. **Browsers**: Brave, Edge, Arc, Firefox, Zen, Safari (Safari's cache needs FDA, so it's reported only if locked).
   Reuse `doctor/browser.rs` detection. The "app is open" skip rule applies to each.
7. **AI/ML**: Hugging Face per-model (`hub/models--*`), torch, mlx, LM Studio; per-model Reveal/Trash.
8. **Projects scanner**: shared roots (D5); add Go, SwiftPM `.build`, CMake, Terraform `.terraform`,
   Elixir `_build`/`deps`, Maven `target`, Ruby `vendor/bundle`, Zig `.zig-cache`, .NET `bin`/`obj`
   (only when a `.csproj` is present). Add git safety: dirty-tree warning (`git status --porcelain`
   via exec), bloated `.git` (`git count-objects -v`). Search, sort and filter in `ProjectsPanel`.

Each entry needs: a fixture test for detection, a skip rule if an app holds it open, an honest note about rebuild
cost ("next build re-downloads ~N GB"), and the safety class.

### Phase 6 — Growth tracking: "What ate my disk?" (≈ 4–5 days)

1. Snapshot the top ~500 heaviest directories (from the index) + volume stats + swap into
   `core::store` (`maclean_trends.json`, capped ring, e.g. 60 daily + 48 hourly).
2. A scheduler job (`services::scheduler`, **not** a new thread) takes a cheap snapshot daily and
   pauses on low battery. A light re-walk of only the top-N paths is fine.
3. A "What grew recently" card on Overview: free-space delta over 24 h / 7 d / 30 d with the top
   growers, and each row deep-links into the explorer.
4. Opt-in alerts (off by default): free < threshold (once per crossing), a folder grew > X GB in an hour.
   Optional menu-bar disk indicator.

Tests: diff math, ring cap, "once per crossing", scheduler `due()` cadence.

### Phase 7 — Large files, duplicates, native Trash, uninstaller (≈ 1 week)

1. **Native Trash** (D3): `NSFileManager.trashItem` (supports Put Back and works across volumes). It replaces
   `rename` everywhere and removes the Phase 1 `EXDEV` refusal.
2. **Large Files**: served from the index. Scopes (Home, Projects, Library/Caches, Downloads+Media,
   custom), min size (100 MB / 500 MB / 1 GB), type filters (disk images, video, ML weights, archives,
   logs/DBs). Actions: Reveal, Quick Look (`qlmanage -p` via exec), Move to Trash.
3. **Duplicates**: folder picker + scopes; skip hardlinks (same inode) and **APFS clones**
   (compare extents via `fcntl(F_LOG2PHYS_EXT)` on the first block, and mark "clone — frees 0 B").
4. **Uninstaller**: pick an `.app`, then group its bundle, Application Support, Caches, Preferences,
   Containers, Group Containers, Saved State and LaunchAgents by bundle id, with the total size. Trash it
   behind one native confirm. It reuses the fixed Ghost matching from Phase 1.

### Phase 8 — Cleanup UX: groups, impact, open-app handling (≈ 3–4 days)

1. Group the Cleanup Plan by safety class: Zero-risk caches / Rebuildable artifacts / Containers & SDKs /
   Personal & large files (unticked by default).
2. A pre-clean impact summary: reclaimable now (allocated, hardlink-aware) vs rebuild cost.
3. Open-app rows: re-check live, and add an optional "Quit <App> & clean" that sends a graceful quit via
   `osascript 'quit app id …'` through exec, behind confirm, then re-checks before cleaning.
4. Cross-links: simulator/AVD rows → Devices, Docker rows → Docker, Claude caches → Claude Chats.
5. Retire `docs/storage_analyzer_phased_prompts.md` (merge anything still useful into this file).

---

## 3. Cross-cutting rules for every phase

- Every new command touches all **five** IPC places (Rust command, `lib.rs`, `CMD`, zod schema, mock
  - registry contract) and is mapped in `core::capabilities::command_module()` → `maclean`.
- Every delete goes through `MutationGuard` + native confirm + journal; the frontend sends ids only;
  Rust re-resolves paths, re-checks protections and skip rules at clean time.
- New `~/Library` / FDA-gated reads require `require_consent(DataSource::LibraryScan)` in Rust first.
- Honest tags: storage findings are `Storage`, never `Speed`. Savings shown are **allocated,
  hardlink-deduped** bytes once Phase 3 lands.
- No new loop threads (scheduler jobs only); every write invalidates the relevant caches.
- Fixtures: capture real `simctl`, `docker system df`, `diskutil`, `brew info --json=v2` output into
  `fixtures/maclean/` with the username scrubbed.

## 4. Suggested order and size

| Phase                         | Size | Risk if skipped                               | Depends on       |
| ----------------------------- | ---- | --------------------------------------------- | ---------------- |
| 1 Safety bugs                 | S    | **High** (wrong deletes)                      | —                |
| 2 Exec hygiene                | S    | Medium (hangs, rule violations)               | D3 for purgeable |
| 3 Unified scanner             | L    | High (root cause of "disk mysteriously full") | D4               |
| 4 Space Explorer              | M    | —                                             | 3                |
| 5 Catalog + engines           | L    | —                                             | 3, D1, D5        |
| 6 Growth tracking             | M    | —                                             | 3                |
| 7 Files/dupes/trash/uninstall | M    | —                                             | 3, D3            |
| 8 Cleanup UX                  | S    | —                                             | 5                |

Phases 1 and 2 can ship to users on their own. Phases 4–8 can be reordered after Phase 3 depending on
what you feel most on your own Mac. Phase 6 is the quickest "wow" after the explorer.
