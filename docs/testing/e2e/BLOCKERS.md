# E2E Automation — Blockers

## BLOCKER-1: Pre-existing `cargo test` failures in `services::local_docker::tests`

- **Phase / Task:** 0.1 (Baseline gates)
- **What:** Two existing Rust unit tests fail on a clean checkout:
  - `services::local_docker::tests::compose_action_on_a_missing_project_reports_why` (`src-tauri/src/services/local_docker/mod.rs:249` panicked on `unwrap_err()` receiving `Ok(())`)
  - `services::local_docker::tests::remove_on_a_missing_container_retries_with_force_and_still_reports_why` (`src-tauri/src/services/local_docker/mod.rs:214` panicked on `unwrap_err()` receiving `Ok(())`)
- **Why:** On this machine's Docker CLI, `docker rm -f <missing>` and `docker compose -p <missing> stop` exit with code 0 when the target doesn't exist (or when Docker returns success on no-op), whereas the tests assume a non-zero exit.
- **What was tried:** Verified on a clean checkout of `feat/database-explorer` (`52b116d`) before any edits.
- **What a human must decide:** Whether to fix `local_docker` tests to tolerate exit-0 / mark them `#[ignore]` (like other real-tool tests) or adjust the Docker environment. Per `PLAN.md` §3 Phase 0.1, pre-existing failures are logged here and not hidden.
