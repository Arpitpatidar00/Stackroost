# E2E Automation — Blockers

## BLOCKER-1: Pre-existing `cargo test` failures in `services::local_docker::tests`

- **Phase / Task:** 0.1 (Baseline gates)
- **What:** Two existing Rust unit tests fail on a clean checkout:
  - `services::local_docker::tests::compose_action_on_a_missing_project_reports_why` (`src-tauri/src/services/local_docker/mod.rs:249` panicked on `unwrap_err()` receiving `Ok(())`)
  - `services::local_docker::tests::remove_on_a_missing_container_retries_with_force_and_still_reports_why` (`src-tauri/src/services/local_docker/mod.rs:214` panicked on `unwrap_err()` receiving `Ok(())`)
- **Why:** On this machine's Docker CLI, `docker rm -f <missing>` and `docker compose -p <missing> stop` exit with code 0 when the target doesn't exist (or when Docker returns success on no-op), whereas the tests assume a non-zero exit.
- **What was tried:** Verified on a clean checkout of `feat/database-explorer` (`52b116d`) before any edits.
- **What a human must decide:** Whether to fix `local_docker` tests to tolerate exit-0 / mark them `#[ignore]` (like other real-tool tests) or adjust the Docker environment. Per `PLAN.md` §3 Phase 0.1, pre-existing failures are logged here and not hidden.

## BLOCKER-2 (RESOLVED 2026-11-29): `npx tauri build` blocked by pre-existing Tauri plugin version mismatch

- **Phase / Task:** 9.1 (Live `.app` execution of `scripts/e2e/app-smoke.sh`)
- **What:** `npx tauri build --bundles app` fails before compiling with:
  - `tauri-plugin-notification (v2.7.0) : @tauri-apps/plugin-notification (v2.3.3)`
  - `tauri-plugin-store (v2.5.0) : @tauri-apps/plugin-store (v2.4.3)`
- **Why:** Pre-existing minor version skew between `src-tauri/Cargo.lock` and `package.json` on `feat/database-explorer`.
- **What was tried:** Verified `sh -n scripts/e2e/app-smoke.sh` passes; attempted `npx tauri build --bundles app`.
- **What a human must decide:** Align `@tauri-apps/plugin-notification` / `@tauri-apps/plugin-store` minor versions with `Cargo.lock` (or pass `--no-sign` / update deps) so `npm run release` can bundle `.app` and execute `scripts/e2e/app-smoke.sh`.
- **Update 2026-11-29:** `npm start` (`tauri dev`) only _warns_ about the same version mismatch and
  runs, so real-app testing (`npm run test:real-app`) does not wait on this blocker. Release bundling
  (`npm run release`, `app-smoke.sh`) still does.
- **Resolved 2026-11-29:** `@tauri-apps/plugin-notification` → ~2.7.0 and `@tauri-apps/plugin-store` → ~2.5.0,
  matching the Rust crates in `Cargo.lock` (2.7.0 / 2.5.0). `npx tauri build --bundles app` now succeeds
  (2m27s), and `scripts/e2e/app-smoke.sh` passes on the bundle (launch, 1 window, clean quit).
