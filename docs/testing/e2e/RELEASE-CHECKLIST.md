# Stackroost Release Smoke & Verification Checklist

Run before cutting or publishing any `v*` release tag:

1. **Pre-release automated gates**
   - `npm run lint && npm run format:check && npm run typecheck && npm test`
   - `npm run build` (verify initial chunk size and zero `INEFFECTIVE_DYNAMIC_IMPORT` warnings)
   - `npm run test:e2e` (WebKit full E2E suite green)
   - `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`
   - `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
   - `cargo test --manifest-path src-tauri/Cargo.toml`
2. **Packaged macOS `.app` smoke (`scripts/e2e/app-smoke.sh`)**
   - Build release bundle: `npm run release`
   - Run smoke script: `sh scripts/e2e/app-smoke.sh src-tauri/target/release/bundle/macos/Stackroost.app`
   - Verify clean launch, >= 1 window (when Accessibility is granted), clean quit, and zero orphan processes.
3. **Manual verification (when signing/notarization secrets are configured)**
   - Verify Gatekeeper / `spctl --assess --type execute` on the signed `.app`.
   - Open `About Stackroost` / Settings diagnostics and confirm `core::diag` reports healthy status.
