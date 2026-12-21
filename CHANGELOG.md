# Changelog

Generated from commit history by `npm run changelog` — do not edit by hand.

## 0.2.2 — 2026-12-21

_No user-facing changes._

## 0.2.1 — 2026-12-21

### Added

- **license:** continue with Google from the app
- force update, feature gates and release automation
- **mock:** stateful golden-seeded mock backend v2 with 100% CMD contract tests (Phase 2)
- **e2e:** add DEV-only browser shims, unit tests, and prod-strip guard (Phase 1)
- add payment flow in it
- add database and kafka as an fearture
- add kafka and database feature in it
- **ui:** add top-right to bottom-left liquid theme toggle animation
- **databases:** performance qualification and release readiness (phase 8)
- **databases:** final UX integration, accessibility, and scope hardening (phase 7)
- **databases:** security, credential lifecycle, and safe failure behavior (phase 6)
- **databases:** bounded concurrency, caching, and connection health (phase 5)
- **databases:** cross-database detail view context and navigation trail (phase 4)
- **databases:** trustworthy cross-database relationship detection and persistence (phase 3)
- **databases:** engine capability contracts and mixed-engine correctness (phase 2)
- **databases:** group-based workspace and connection management (phase 1)
- **databases:** baseline, contracts, fixtures, and regression safety (phase 0)
- **projects:** run any project from the app; fix secret-scanner false positives
- **maclean:** Projects and Apps & AI storage tools, one-click selections
- **databases:** Compass-style explorer, ER diagrams and multi-database map

### Fixed

- **release:** sign unsigned builds ad hoc so the DMG opens
- storage manager fully
- **app:** double-submit guards, Dock reopen, DataTable ARIA, audit journal
- **mock:** match Rust command args and DTO shapes; enforce with contract tests
- testing bug fixes and improvements implentations
- **databases:** eliminate repeated Keychain modals with persistent encrypted vault and native in-process Security framework
- **build:** align tauri-plugin-notification and tauri-plugin-store crate versions with NPM packages
- **settings:** align segmented controls and tab layouts across all settings sections
- **databases:** cache connection passwords in memory and relax Keychain ACL to stop repeated prompts
- **databases:** allow user-configured remote database endpoints in network policy
- code review fixes and audit fixes
- **audit:** Fix-6 — unfreeze Backups, Hosts editor, EC2 actions, Deploy; build Uptime UI
- **audit:** Fix-5 design language from AUDIT-2026-10-24 — zero-visual-risk items
- **audit:** Fix-4 hardening from AUDIT-2026-10-24 — flaky tests, thin coverage, ARC-02
- **audit:** Fix-1/2/3 from AUDIT-2026-10-24 — contracts, CI, data safety, behaviour
- **servers:** IPC contracts, sticky disconnect, real logs, nginx and UI rework
- confirm-crash, scroll/overlay UI, service diagnosis, QA audit fixes

### Docs

- **testing:** real-app suite, bug ledger, resolved BLOCKER-2, release checklist
- **e2e:** complete flake hardening, coverage matrix, and final report (phase 10)
- **e2e:** complete phase 0 (0.3) and start phase 1.1
- **e2e:** complete INVENTORY.md (0.2)
- **audit:** mark Fix-6 (ARC-05, T-29/T-30) closed in AUDIT-2026-10-24
- **audit:** mark Fix-5 zero-visual-risk items closed in AUDIT-2026-10-24
- **audit:** mark most of Fix-4 closed in AUDIT-2026-10-24
- **audit:** mark Fix-1/2/3 closed in AUDIT-2026-10-24, update scorecard

## 0.2.0 — 2026-10-22

### Added

- **audit:** complete Phase G release readiness (G.1-G.5)
- **audit:** complete Phase F product improvement (F.1-F.8)
- **audit:** complete Phase E architecture consolidation (E.1-E.7)
- **audit:** complete Phase C tests and verification
- **audit:** complete Phase B truth remediations (T-09..T-15, P-03, P-06)
- **audit:** complete Phase A safety foundations, S1 defect fixes, and guard tests
- **audit:** complete Phase 0 baseline, freeze unsafe features, and docs (0.1-0.6)
- **roadmap:** complete Phase 13 devices releases and local ai explain
- **roadmap:** complete Phase 12 cloud backups and network
- **roadmap:** complete Phase 11 dev toolbox and security
- **roadmap:** complete Phase 10 blueprint and maintenance
- **roadmap:** complete Phase 9 mac health
- **roadmap:** complete Phase 8 claude chats upgrades
- **roadmap:** complete Phase 7 projects and workspaces
- **roadmap:** complete Phase 6 local data
- **roadmap:** complete Phase 5 parity and ship
- **roadmap:** complete Phase 4 servers depth
- **roadmap:** complete Phase 3 SSH tunnels
- **roadmap:** complete Phase 2 command palette and action registry
- **roadmap:** complete Phase 1 quick wins and safety
- **roadmap:** complete Phase 0 (0.1–0.6) fix and tidy
- **ui:** redesign entire UI with Stackroost Smoked Glass design system
- **maclean:** P6 scheduled cleanup + low-disk warning (opt-in, tray)
- **maclean:** P5 deep scan, drill-down, large files, simulators, backups
- **maclean:** P4 Memory tab — composition, pressure, swap, top apps
- **maclean:** P3 Storage tab, Mac Clean module, rules in Settings
- **maclean:** P2 clean engine — whitelisted items, safe_rm, one confirm, journal
- **maclean:** P1 storage report (read side) — mac-clean.sh as data
- **remote:** P7 background health, Check all, CPU/RAM sparklines
- **remote:** P6 SSH testbed + integration tests; fix ControlPath length
- **remote:** P5 docker actions, journal, remote terminals
- **remote:** P4 frontend — Servers module, consent, import, host detail
- **remote:** P3 findings — rules over HostSnapshot
- **remote:** P2 probe — probe.sh, section parsers, remote_snapshot
- **remote:** P1 ssh core — store, transport, config scan, host commands

### Fixed

- **audit:** complete Phase D partial features and verification
- **build:** align @tauri-apps/api and @tauri-apps/cli to 2.12 to match tauri crate
- **ui:** add top window controls spacer to prevent sidebar collision with close and minimize buttons
- **ui:** upgrade sidebar tooltip to radix portal with smoked glass styling

### Changed

- **backend:** restructure src-tauri into production commands, services, models, database, and core layers
- modularize frontend, clean unused assets, and rename app to Stackroost

### Docs

- **roadmap:** refresh README and FEATURES for full roadmap v2 completion
- FEATURES.md — every feature, end to end, in one file

## 0.1.0 — 2026-10-18

### Other

- Ignore real-machine doctor tests in CI
- Removed fixtures
- Updated readme
- Fixed rust warnings
- Added feature screen, Modular architecture & bug fixes
- Fixed brew lock flags
- Prettier fixes
- App cleanup & optimisation
- Repo setup
