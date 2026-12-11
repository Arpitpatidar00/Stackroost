#!/usr/bin/env node
// Real-app tests: drive the actual Stackroost desktop app (real Rust backend)
// through the macOS accessibility API with agent-desktop. Complements the
// Playwright suite (UI + mock) by covering what only exists in the real app:
// launch, native NSAlert confirms, the tray, close-to-tray, quit.
//
//   npm run test:real-app            # all checks
//   npm run test:real-app -- --keep  # leave the app running afterwards
//
// Needs: `npm i -g agent-desktop`, Accessibility permission for your terminal or
// editor (`agent-desktop permissions --guide`). Runs HEADED: typing uses real
// keystrokes and the window comes to the front, so don't type while it runs.
// Prints nothing from your desktop beyond element names; writes no screenshots.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ad, sleep, waitFor } from './ad.mjs';
import * as app from './stackroost.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const KEEP = process.argv.includes('--keep');

const checks = [];
const DIAG_START = Date.now();

/** Open the backup confirm for `db`, verify it names `db`, return its texts. */
async function openBackupConfirm(db) {
  await app.typeInto('textfield', 'my_app_production', db, { replace: true });
  await waitFor(() => !app.findOne('button', 'Create backup').states?.includes('disabled'), {
    what: 'Create backup to enable',
  });
  await app.clickNamed('button', 'Create backup');
  const texts = await waitFor(() => app.sheetTexts(), { what: 'native confirm sheet' });
  if (!texts.includes('Create Database Backup?') || !texts.some((t) => t.includes(`“${db}”`))) {
    throw new Error(`unexpected dialog ${JSON.stringify(texts)} — left open for you to answer`);
  }
  return texts;
}

async function expectSheetClosedAndNoBackup(db) {
  await waitFor(() => app.sheetTexts() === null, { what: 'confirm sheet to close' });
  await sleep(1000);
  if (app.snapshot().some((n) => n.role === 'row' && (n.name ?? '').includes(db))) {
    throw new Error(`a backup of ${db} appeared after dismissing the confirm`);
  }
}
const check = (name, fn, { knownBug } = {}) => checks.push({ name, fn, knownBug });

check('window opens and the UI renders', async () => {
  await app.activate();
  await waitFor(() => app.find('navigation', 'Main Navigation').length === 1, {
    timeout: 30_000,
    what: 'Main Navigation',
  });
  const crash = app.crashText();
  if (crash) throw new Error(`UI shows a crash: ${crash}`);
});

check('every page renders against the real backend', async () => {
  const failed = [];
  const hidden = [];
  for (const [hub, tabs] of Object.entries(app.HUBS)) {
    await app.activate();
    await app.clickNamed('button', hub);
    const shown = await waitFor(() => app.visibleTabs(hub).length > 0 && app.visibleTabs(hub), {
      what: `${hub} tab strip`,
    }).catch(() => []);
    hidden.push(...tabs.filter((t) => !shown.includes(t)).map((t) => `${hub} › ${t}`));
    for (const tab of tabs.filter((t) => shown.includes(t))) {
      try {
        await app.gotoTab(hub, tab);
        const crash = app.crashText();
        if (crash) failed.push(`${hub} › ${tab}: ${crash}`);
      } catch (e) {
        failed.push(`${hub} › ${tab}: ${e.message}`);
      }
    }
  }
  for (const page of ['Settings', 'Home']) {
    try {
      await app.gotoTab(page);
    } catch (e) {
      failed.push(`${page}: ${e.message}`);
    }
  }
  if (failed.length) throw new Error(`\n      ${failed.join('\n      ')}`);
  return hidden.length ? `not enabled on this Mac: ${hidden.join(', ')}` : undefined;
});

check('native confirm: cancelling "Create Database Backup?" changes nothing', async () => {
  await app.gotoTab('Servers', 'Backups');
  await app.typeInto('textfield', 'my_app_production', app.SENTINEL_DB);
  await waitFor(() => !app.findOne('button', 'Create backup').states?.includes('disabled'), {
    what: 'Create backup to enable',
  });
  await app.clickNamed('button', 'Create backup');

  // The NSAlert from core::mutation — verify it is exactly the one we expect.
  const sheet = await waitFor(() => app.snapshot('sheet'), { what: 'native confirm sheet' });
  const texts = sheet.filter((n) => n.role === 'statictext').map((n) => n.name);
  if (!texts.includes('Create Database Backup?')) {
    throw new Error(`unexpected dialog ${JSON.stringify(texts)} — left open for you to answer`);
  }
  if (!texts.some((t) => t.includes(`“${app.SENTINEL_DB}”`))) {
    throw new Error(
      `dialog does not name ${app.SENTINEL_DB}: ${JSON.stringify(texts)} — left open`,
    );
  }
  const cancel = sheet.filter((n) => n.role === 'button' && n.name === 'Cancel');
  if (cancel.length !== 1) throw new Error('no single Cancel button — left open');
  app.click(cancel[0]);

  await waitFor(
    async () => {
      try {
        app.snapshot('sheet');
        return false;
      } catch (e) {
        return e.code === 'ELEMENT_NOT_FOUND';
      }
    },
    { what: 'confirm sheet to close' },
  );
  await sleep(1000);
  const listed = app
    .snapshot()
    .some((n) => (n.name ?? '').includes(app.SENTINEL_DB) && n.role === 'row');
  if (listed) throw new Error(`a backup of ${app.SENTINEL_DB} appeared after Cancel`);
});

check('edge: Escape on the native confirm is a cancel', async () => {
  await app.gotoTab('Servers', 'Backups');
  await openBackupConfirm(app.SENTINEL_DB);
  ad(['press', '--app', app.APP, '--headed', 'escape']);
  await expectSheetClosedAndNoBackup(app.SENTINEL_DB);
});

check('edge: a hostile database name is shown literally and nothing runs on Cancel', async () => {
  const hostile = 'e2e;echo pwned';
  await app.gotoTab('Servers', 'Backups');
  const texts = await openBackupConfirm(hostile);
  const cancel = app.snapshot('sheet').filter((n) => n.role === 'button' && n.name === 'Cancel');
  if (cancel.length !== 1) throw new Error('no single Cancel button — left open');
  app.click(cancel[0]);
  await expectSheetClosedAndNoBackup(hostile);
  // The name is only validated (DbName) after the confirm — see release notes.
  return `dialog showed ${JSON.stringify(texts[1])} before validation`;
});

// The input has no label of its own; AX names it from nearby text ("Search" + the esc hint).
const PALETTE_FIELD = 'Search esc';

check('edge: the command palette navigates (⌘K, search, Go to …)', async () => {
  await app.gotoTab('Home');
  ad(['press', '--app', app.APP, '--headed', 'cmd+k']);
  await waitFor(() => app.find('textfield', PALETTE_FIELD).length === 1, {
    what: 'palette search field',
  });
  await app.typeInto('textfield', PALETTE_FIELD, 'Go to Ports');
  const goto = await waitFor(
    () =>
      app
        .snapshot('window', { interactive: true })
        .find((n) => n.role === 'button' && /^Go to Ports\b/.test(n.name ?? '')),
    { what: '"Go to Ports" suggestion' },
  );
  // Physical click: an AX press on a suggestion does not run it (BUG-A11Y-13).
  app.click(goto, { headed: true });
  await app.expectHeading('Ports');
});

check('edge: rapid tab switching under the real backend does not crash', async () => {
  await app.gotoTab('Local', 'Services');
  const tabs = app.visibleTabs('Local');
  for (let round = 0; round < 3; round++) {
    for (const tab of tabs) await app.clickNamed('radiobutton', tab);
  }
  await app.clickNamed('radiobutton', 'Ports');
  await app.expectHeading('Ports');
  const crash = app.crashText();
  if (crash) throw new Error(`crash after rapid switching: ${crash}`);
  return `${tabs.length * 3 + 1} switches`;
});

check('tray shows the running count and its menu', async () => {
  await app.activate();
  const item = app.trayItem();
  if (!/^\d+\/\d+$/.test(item.name))
    throw new Error(`tray title "${item.name}" is not "running/total"`);
  const menu = await app.openTrayMenu();
  const names = menu.map((n) => n.name);
  await app.closeMenu();
  for (const want of ['Active Services', 'Open Dashboard', 'Quit Stackroost']) {
    if (!names.includes(want))
      throw new Error(`tray menu lacks "${want}": ${JSON.stringify(names)}`);
  }
});

// Hiding the window breaks AX actions on its web content (BUG-A11Y-12), so the
// close/reopen checks run last, just before quit.
check('closing the window hides it to the tray; the app keeps running', async () => {
  await app.activate();
  await app.clickNamed('button', 'Close');
  await waitFor(() => !app.mainWindow(), { what: 'window to hide' });
  await sleep(1500);
  if (!app.isRunning()) throw new Error('app exited instead of hiding to the tray');
});

check('a Dock click reopens the hidden window', async () => {
  await app.activate(); // RunEvent::Reopen → show_main
});

check(
  'the reopened window is still operable through accessibility',
  async () => {
    await app.clickNamed('button', 'Servers');
    await app.expectHeading('Servers');
  },
  { knownBug: 'BUG-A11Y-12' },
);

check('Quit Stackroost exits the app', async () => {
  if (KEEP) return 'skipped (--keep)';
  await app.quitViaTray();
});

check('edge: 3 cold launches — window appears by itself; theme survives restarts', async () => {
  if (KEEP) return 'skipped (--keep)';
  // A failed earlier quit must not leave a stale (BUG-A11Y-12) instance behind.
  if (app.isRunning()) await app.quitViaTray();
  const seen = [];
  let original;
  for (let i = 1; i <= 3; i++) {
    const r = await app.ensureRunning(ROOT);
    try {
      // No Dock click: the window must show on its own after launch.
      await waitFor(() => app.mainWindow(), { timeout: 45_000, what: `window on launch #${i}` });
      await waitFor(() => app.find('navigation', 'Main Navigation').length === 1, {
        timeout: 30_000,
        what: `UI on launch #${i}`,
      });
      const theme = app.currentTheme();
      seen.push(theme);
      if (i === 1) original = theme;
      if (i === 2 && theme === original)
        throw new Error(`theme toggled before restart did not persist (still ${theme})`);
      if (i === 3 && theme !== original)
        throw new Error(`theme restored before restart did not persist (${theme})`);
      if (i < 3) {
        await app.clickNamed(
          'button',
          theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        );
        await waitFor(() => app.currentTheme() !== theme, { what: 'theme to flip' });
        await sleep(800); // persistence is a debounced listener write
      }
    } finally {
      await app.quitViaTray();
      r.stop();
    }
  }
  return `themes per launch: ${seen.join(' → ')}`;
});

check('backend logged no contract/parse/unknown/panic errors during the run', async () => {
  const fresh = app.diagEntries().filter((e) => e.epochMs >= DIAG_START);
  const bad = fresh.filter(
    (e) => ['contract', 'parse', 'unknown'].includes(e.kind) || e.source === 'panic',
  );
  if (bad.length) {
    throw new Error(bad.map((e) => `${e.kind} ${e.command ?? '-'}: ${e.message}`).join('\n      '));
  }
  const other = [...new Set(fresh.map((e) => `${e.kind} ${e.command ?? '-'}`))];
  return other.length ? `environment errors only: ${other.join(', ')}` : 'none';
});

// ─── runner ─────────────────────────────────────────────────────────────────

async function main() {
  ad(['status']); // fails fast if agent-desktop is missing
  if (app.isRunning()) {
    // A window that was ever hidden has stale AX elements (BUG-A11Y-12), so
    // reusing a running instance would fail for reasons unrelated to the change.
    console.error(`${app.APP} is already running — quit it (tray › Quit Stackroost) and rerun.`);
    process.exit(2);
  }
  console.log(`Real-app tests — ${app.APP} (real backend, headed). Don't type while it runs.\n`);
  const runner = await app.ensureRunning(ROOT);
  console.log(`  started npm start (log: ${runner.log})\n`);

  let failures = 0;
  for (const { name, fn, knownBug } of checks) {
    const t0 = Date.now();
    const ms = () => `${Date.now() - t0}ms`;
    try {
      const note = await fn();
      if (knownBug) {
        failures++;
        console.log(
          `  ! ${name} — passed, but ${knownBug} expects it to fail: close the bug (${ms()})`,
        );
      } else {
        console.log(`  ✓ ${name}${note ? ` — ${note}` : ''} (${ms()})`);
      }
    } catch (e) {
      if (knownBug) {
        console.log(`  ✓ ${name} — fails as expected (${knownBug}) (${ms()})`);
        continue;
      }
      failures++;
      console.log(`  ✗ ${name} (${ms()})\n      ${e.message}`);
      if (/SAFETY|left open/.test(e.message)) break; // never continue past a safety stop
    }
  }

  if (!KEEP) runner.stop();
  console.log(`\n${checks.length - failures}/${checks.length} passed`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(2);
});
