# E2E Automation — Status

The execution loop in `PLAN.md` §2 reads and updates this file. Statuses: `TODO`, `IN_PROGRESS`,
`DONE`, `BLOCKED (BLOCKER-n)`, `n/a (reason)`. Evidence = the command run + its summary line.

## Final report

_(written in Phase 10)_

## Phases

| Phase | Name                       | Depends on | Status      |
| ----- | -------------------------- | ---------- | ----------- |
| 0     | Recon and baseline         | —          | DONE        |
| 1     | Browser harness readiness  | 0          | DONE        |
| 2     | Mock backend v2            | 1          | DONE        |
| 3     | Playwright framework       | 2          | DONE        |
| 4     | Smoke suite                | 3          | DONE        |
| 5     | Feature suites (5.01–5.25) | 4          | DONE        |
| 6     | Cross-cutting suites       | 4, 5.01    | DONE        |
| 7     | CI and hooks               | 4          | DONE        |
| 8     | Real-backend integration   | 2          | DONE        |
| 9     | Release smoke              | 7          | DONE        |
| 10    | Hardening and handover     | 5, 6, 7, 9 | IN_PROGRESS |

## Tasks

### Phase 0

| Task                                                 | Status | Evidence                                                                                                                      |
| ---------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 0.1 Baseline gates recorded                          | DONE   | npm ci ok; lint/typecheck ok; vitest 77/77 (349); build 246.93kB; cargo fmt/clippy ok; cargo test 451 ok / 2 fail (BLOCKER-1) |
| 0.2 INVENTORY.md (tabs, CMD, Tauri APIs, known bugs) | DONE   | docs/testing/e2e/INVENTORY.md: 24 tabs, 252 CMDs (111 mocked, 141 unmocked), 9 Tauri imports, 13 UI bugs                      |
| 0.3 Browser-mode failures recorded                   | DONE   | WebKit 24-tab visit: 0 pageerror, 0 console.error, 0 blank pages (details in INVENTORY.md §5)                                 |

### Phase 1

| Task                                                         | Status | Evidence                                                                                                             |
| ------------------------------------------------------------ | ------ | -------------------------------------------------------------------------------------------------------------------- |
| 1.1 Browser shims (events, store, window/focus, notify, pty) | DONE   | src/shared/tauri/browserShims/{events,store,window,notify,pty}.ts + wired in 9 modules; WebKit 24-tab visit 0 errors |
| 1.2 Shim unit tests                                          | DONE   | npx vitest run: 79/79 files (355 tests) incl. shims.test.ts (5 tests)                                                |
| 1.3 Prod-strip guard                                         | DONE   | prodStrip.test.ts: 0 occurrences of \_\_SR_MOCK\_\_ in vite production build; lint/typecheck 0 errors                |

### Phase 2

| Task                                       | Status | Evidence                                                                                                        |
| ------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------- |
| 2.1 Split mock into src/shared/tauri/mock/ | DONE   | Split 1,721-line mockBackend.ts into src/shared/tauri/mock/{index,registry,state,control,types}.ts + 10 domains |
| 2.2 Registry + stateful mutations          | DONE   | All 252 CMD entries in REGISTRY with stateful mutation handlers                                                 |
| 2.3 Scenarios seeded from Rust goldens     | DONE   | 5 scenarios (default, empty, errors, locked, large) seeded from fixtures/**/contracts*.json                     |
| 2.4 window.**SR_MOCK** control API         | DONE   | control.ts exposes reset, failNext, delay, set, calls, emit, notifications                                      |
| 2.5 Unmocked commands throw                | DONE   | Unknown commands throw IpcError('unknown', 'unmocked: <cmd>')                                                   |
| 2.6 Registry contract tests (100% CMD)     | DONE   | vitest 80/80 (363 tests) incl. registry.contract.test.ts; WebKit 24-tab visit 0 errors                          |

### Phase 3

| Task                                             | Status | Evidence                                                                              |
| ------------------------------------------------ | ------ | ------------------------------------------------------------------------------------- |
| 3.1 Deps + browsers                              | DONE   | @playwright/test, @axe-core/playwright + WebKit installed                             |
| 3.2 playwright.config.ts                         | DONE   | e2e/playwright.config.ts (WebKit, 1280x800, UTC, en-US, trace/video retain)           |
| 3.3 Fixtures (mock, consoleGuard, app, axe)      | DONE   | e2e/fixtures/{test,mock,consoleGuard}.ts + not-in-Tauri guard                         |
| 3.4 AppShell page object                         | DONE   | e2e/pages/AppShell.ts + ToastComponent + ServicesPage                                 |
| 3.5 npm scripts                                  | DONE   | package.json: test:e2e, test:e2e:smoke, test:e2e:ui, test:e2e:update, test:e2e:report |
| 3.6 vitest/oxlint/tsc/prettier/.gitignore wiring | DONE   | oxlint src e2e; tsc -p e2e/tsconfig.json; vitest ignores specs; .gitignore updated    |
| 3.7 Hygiene guard                                | DONE   | e2e/guards.test.ts failed on bad sample, passed when removed (81/81, 364 tests)       |
| 3.8 e2e/README.md                                | DONE   | e2e/README.md + template spec passed --repeat-each=5 (10/10 in 17.2s)                 |

### Phase 4

| Task                                                  | Status | Evidence                                                                                  |
| ----------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| 4.1 Smoke spec per tab (24)                           | DONE   | 24 smoke specs in e2e/specs/smoke/<tab>.spec.ts; all passed --repeat-each=5               |
| 4.2 Shell smoke (nav, palette, theme, drawer, locked) | DONE   | shell.spec.ts + 29 @smoke tests passed --repeat-each=5 (145/145 in 2.2m, ~26s single run) |

### Phase 5 — per tab (rows a–m from PLAN §3 Phase 5)

| Sub-phase | Tab       | a   | b   | c   | d   | e   | f   | g               | h   | i                | j              | k                | l   | m   | Status |
| --------- | --------- | --- | --- | --- | --- | --- | --- | --------------- | --- | ---------------- | -------------- | ---------------- | --- | --- | ------ |
| 5.01      | services  | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✓               | ✓   | n/a (small list) | n/a (polling)  | n/a (no consent) | ✓   | ✓   | DONE   |
| 5.02      | ports     | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | n/a (single)    | ✓   | ✓                | n/a (poll)     | n/a (no consent) | ✓   | ✓   | DONE   |
| 5.03      | packages  | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | ✓   | ✓                | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.04      | storage   | ✓   | n/a | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | ✓                | ✓   | n/a | DONE   |
| 5.05      | memory    | ✓   | n/a | ✓   | ✓   | n/a | n/a | n/a (read-only) | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.06      | energy    | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | ✓   | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.07      | doctor    | ✓   | n/a | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | ✓              | n/a (no consent) | ✓   | n/a | DONE   |
| 5.08      | servers   | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (handled)    | ✓   | n/a | DONE   |
| 5.09      | docker    | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.10      | databases | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.11      | kafka     | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (read-only) | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.12      | backups   | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.13      | secrets   | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (read-only) | n/a | n/a              | n/a (on-click) | ✓                | ✓   | n/a | DONE   |
| 5.14      | network   | ✓   | n/a | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.15      | cloud     | ✓   | n/a | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | ✓                | ✓   | n/a | DONE   |
| 5.16      | domains   | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.17      | projects  | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.18      | devices   | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.19      | releases  | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (read-only) | n/a | n/a              | n/a (on-open)  | n/a (no consent) | ✓   | n/a | DONE   |
| 5.20      | sessions  | ✓   | ✓   | n/a | n/a | n/a | n/a | n/a (read-only) | n/a | n/a              | n/a (Redux)    | n/a (no consent) | ✓   | ✓   | DONE   |
| 5.21      | archiver  | ✓   | ✓   | ✓   | ✓   | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.22      | toolbox   | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (offline)   | n/a | n/a              | n/a (in-mem)   | n/a (no consent) | ✓   | n/a | DONE   |
| 5.23      | settings  | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (store)    | ✓                | ✓   | ✓   | DONE   |
| 5.24      | home      | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (summary)   | n/a | n/a              | n/a (poll)     | n/a (no consent) | ✓   | n/a | DONE   |
| 5.25      | license   | ✓   | n/a | n/a | n/a | n/a | n/a | n/a (single)    | n/a | n/a              | n/a (single)   | n/a (no consent) | ✓   | n/a | DONE   |

### Phase 6

| Task                        | Status | Evidence                                                                                                                                 |
| --------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1 a11y (axe, both themes) | DONE   | `e2e/specs/cross/a11y.spec.ts` passes light+dark across 24 tabs (`BUG-A11Y-01`..`06` excluded & logged in `BUGS.md`)                     |
| 6.2 Visual regression       | DONE   | `e2e/specs/cross/visual.spec.ts` + 48 WebKit baselines in `e2e/specs/__screenshots__/darwin/`                                            |
| 6.3 Theme contract          | DONE   | `e2e/specs/cross/theme.spec.ts` verifies light/dark tokens + persistence across reload                                                   |
| 6.4 Resilience              | DONE   | `e2e/specs/cross/resilience.spec.ts` verifies zod mismatch, offline, slow IPC, and `empty` scenario                                      |
| 6.5 Performance budget      | DONE   | `e2e/specs/cross/perf.spec.ts` verifies cold load < 2 s & tab switch < 300 ms                                                            |
| 6.6 Known-bug tests         | DONE   | `e2e/specs/known-bugs/known-bugs.spec.ts` (`BUG-ENERGY-01`, `BUG-UI-01` regressions + `BUG-A11Y-01` `test.fail()`); 11/11 passed (36.4s) |

### Phase 7

| Task                                        | Status | Evidence                                                                                                        |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------- |
| 7.1 CI e2e job (sharded, cached, artifacts) | DONE   | `.github/workflows/ci.yml` adds 4-shard `e2e` job on `macos-latest` with WebKit cache + `e2e-report` blob merge |
| 7.2 PR vs nightly tiers                     | DONE   | PR skips `@perf`/`@visual`; push & nightly `schedule` (`0 6 * * *`) run full suite with `--repeat-each=3`       |
| 7.3 lefthook pre-push smoke                 | DONE   | `lefthook.yml` `pre-push` runs `npm run test:e2e:smoke`                                                         |
| 7.4 Flake policy documented                 | DONE   | Documented in `e2e/README.md` (`BUG-FLAKE-<n>`, 14-day max quarantine, >1% nightly flake rate gate)             |

### Phase 8

| Task                                                  | Status | Evidence                                                                                                                 |
| ----------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| 8.1 Parser fixtures for every parser                  | DONE   | `src-tauri/tests/parsers.rs` (85/85 passed, including `lsof-listen`, `launchctl-list`, `ps-stats` fixtures)              |
| 8.2 Remote testbed + docker-lab one-command + nightly | DONE   | `scripts/docker-lab/lab.sh` (`npm run test:docker-lab` passed) + `integration-nightly` job in `.github/workflows/ci.yml` |
| 8.3 cargo test writes only to temp dirs               | DONE   | `src-tauri/src/core/mutation.rs` `is_test_process()` redirects integration + unit tests to `temp_dir`                    |
| 8.4 Goldens for every mocked DTO                      | DONE   | `registry.contract.test.ts` validates all 252 `CMD`s + 6 golden fixture files against zod schemas                        |

### Phase 9

| Task                         | Status | Evidence                                                                                             |
| ---------------------------- | ------ | ---------------------------------------------------------------------------------------------------- |
| 9.1 scripts/e2e/app-smoke.sh | DONE   | POSIX `sh` smoke script (`sh -n` passes; live `.app` run blocked by `BLOCKER-2` plugin version skew) |
| 9.2 RELEASE-CHECKLIST.md     | DONE   | `docs/testing/e2e/RELEASE-CHECKLIST.md` covers pre-release gates, `.app` smoke, and manual checks    |
| 9.3 Linked from release.yml  | DONE   | `.github/workflows/release.yml` runs `scripts/e2e/app-smoke.sh` on manual release builds             |

### Phase 10

| Task                           | Status | Evidence |
| ------------------------------ | ------ | -------- |
| 10.1 repeat-each=10 flake hunt | TODO   |          |
| 10.2 Coverage matrix           | TODO   |          |
| 10.3 README complete           | TODO   |          |
| 10.4 CLAUDE.md updated         | TODO   |          |
| 10.5 Final report + PR         | TODO   |          |
