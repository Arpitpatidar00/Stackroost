# Stackroost E2E Tests

Playwright (WebKit) end-to-end test suite running against the Vite dev server (`npm run dev`, port 1420) and the stateful, golden-seeded mock backend (`src/shared/tauri/mock/`).

## Running

```bash
npm run test:e2e          # run full suite on WebKit
npm run test:e2e:smoke    # fast @smoke tier
npm run test:e2e:ui       # interactive Playwright UI mode
npm run test:e2e:report   # open HTML report from last run
npm run test:e2e:update   # update @visual baselines (macOS only)
```

## Debugging

- Run a single spec: `npx playwright test -c e2e/playwright.config.ts e2e/specs/services/stop.spec.ts`
- Debug in Chromium: add `@debug` temporarily and run `--project=chromium-debug`
- Inspect failed traces: `npx playwright show-trace test-results/<dir>/trace.zip`

## Writing a test

1. Use locators in preference order: `getByRole` → `getByLabel` → `getByText` → `getByTestId`.
2. Never use `waitForTimeout`, CSS/XPath selectors, or `test.only`.
3. Every test starts from `await mock.reset('default')` (or another scenario) and asserts both visible UI outcomes and `mock.calls(CMD.X)` on mutations.
4. New specs must pass `--repeat-each=5` locally before marking done.

## Tags

- `@smoke`: fast per-tab and shell health checks (< 60 s total)
- `@a11y`: axe-core WCAG 2.0 A/AA scans in light and dark themes
- `@visual`: full-page screenshot regression (macOS WebKit baselines)
- `@perf`: cold-load and tab-switch latency budgets
- `@known-bug:<ID>`: `test.fail()` regression tests linked to `docs/testing/e2e/BUGS.md`

## Flake policy

- A test that passes only on retry is reported as flaky in CI job summaries.
- Nightly flake rate > 1% blocks new feature specs until fixed at root cause.
- Quarantine uses `test.fixme` with a `BUG-FLAKE-<n>` ID in the same line (max 14 days).
