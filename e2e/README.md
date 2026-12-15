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

## Real-app tests (agent-desktop)

The Playwright suite drives the UI against the mock. `npm run test:real-app` drives the **real
desktop app** (the `npm start` dev build with the real Rust backend) through the macOS
accessibility API using [agent-desktop](https://github.com/vercel-labs/agent-desktop). WebDriver
can't do this on macOS: `tauri-driver` has no macOS support, and it couldn't reach native dialogs anyway.

**Setup (once):** `npm i -g agent-desktop`, then `agent-desktop permissions --guide` to grant
Accessibility to your terminal or editor.

**Run:** quit any running `npm start`, then `npm run test:real-app` (`-- --keep` leaves the app
open). The suite starts its own `npm start`, runs, quits the app and stops the dev server.

| Check                      | What it proves                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| window opens               | launch works and the UI renders without a crash                                                                                                  |
| every page renders         | each enabled hub/tab renders its page with the real backend (disabled modules are reported, not failed)                                          |
| native confirm             | "Create Database Backup?" (a Rust `NSAlert`) appears for a sentinel DB name, its title is verified, **Cancel** is pressed, and no backup appears |
| tray                       | the status item shows `running/total` and its menu has Active Services, Open Dashboard and Quit                                                  |
| close-to-tray, Dock reopen | closing hides the window and the app keeps running; a Dock click brings it back                                                                  |
| reopened window operable   | known bug **BUG-A11Y-12**, expected to fail; the suite fails if it starts passing                                                                |
| quit                       | tray › Quit Stackroost exits the process                                                                                                         |

**Safety.** This acts on your real Mac. `stackroost.mjs` refuses any click that isn't on its
allowlist: nav, tabs, Create backup, a verified Cancel, the window Close button, and the tray's
Open Dashboard and Quit. Tray service rows (which start and stop real services) and buttons such as
Services → "Start all" (no confirm) can never be clicked. Destructive flows are only started and then
cancelled, after the dialog's title and target have been verified. Anything unexpected stops the run
and leaves the dialog for you.

**Gotchas.**

- It runs headed: React inputs ignore accessibility value writes, so typing uses real keystrokes and
  the window comes to the front. Don't type while it runs.
- agent-desktop sees only windows on the current Space. The suite reopens through the Dock when needed.
- Once the window has been hidden, its web content can't be acted on (BUG-A11Y-12). That's why the
  suite needs a fresh launch and runs close/reopen last.
- Output is element names only. No screenshots are written, because the desktop can contain private data.
