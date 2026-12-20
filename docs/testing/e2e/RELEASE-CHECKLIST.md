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
3. **Real-app suite (`npm run test:real-app`)**: drives the real dev build through macOS
   accessibility. It covers launch, every page against the real backend, a native `NSAlert`
   (opened and cancelled), the tray menu, close-to-tray, Dock reopen and quit. Quit any running
   `npm start` first, and don't type while it runs (it is headed). See `e2e/README.md`.
4. **Still manual**
   - No white flash on launch (visual; the suite only proves the window appears).
   - VoiceOver can operate the window after reopening it from the tray (BUG-A11Y-12).
   - A real destructive action's NSAlert shows the right title and blast radius (the suite only
     exercises the backup confirm).
   - Updater: Settings → Check for updates.
5. **Signing and notarization** (setup: `docs/release/SIGNING.md`)
   - `sh scripts/release/verify-macos.sh <Stackroost.app> <Stackroost.dmg>` must print PASS
     (CI runs it on every tag and refuses to publish otherwise).
   - Open the downloaded `.dmg` on a second Mac: no Gatekeeper warning.
   - From an older installed version, Settings › Check for updates finds and installs it.
6. **Manual verification (when signing/notarization secrets are configured)**
   - Verify Gatekeeper / `spctl --assess --type execute` on the signed `.app`.
   - Open `About Stackroost` / Settings diagnostics and confirm `core::diag` reports healthy status.
