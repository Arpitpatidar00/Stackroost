// Driver for the REAL Stackroost app (real Rust backend, real Mac) via agent-desktop.
//
// SAFETY: this acts on the user's machine. `click()` refuses any element that is
// not on ALLOWED below, so a selector mistake can never start/stop a service,
// kill a process or delete data. Destructive flows are only ever *started* and
// then cancelled in the native NSAlert after its title has been verified.
import { spawn } from 'node:child_process';
import { openSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ad, nodes, sleep, waitFor } from './ad.mjs';

/** Process / Dock name. `npm start` runs `target/debug/stackroost`. */
export const APP = process.env.STACKROOST_APP ?? 'stackroost';

/** Hub → tab labels exactly as the UI names them (mirrors e2e/pages/AppShell.ts). */
export const HUBS = {
  Local: ['Services', 'Packages', 'Sessions', 'Ports', 'Containers', 'Databases', 'Kafka'],
  Servers: ['Servers', 'Backups'],
  Projects: ['Projects', 'Release Config', 'Secrets Scanner'],
  'This Mac': ['Doctor', 'Storage', 'Memory', 'Energy', 'Simulators & AVDs', 'Network & Chaos'],
  'Cloud & Web': ['Domains & Uptime', 'Cloud AWS'],
  Tools: ['Claude Chats', 'Dev Toolbox'],
};
const NAV = ['Home', 'Settings', ...Object.keys(HUBS)];
const TABS = Object.values(HUBS).flat();

/** Sentinel database name: cannot exist, so even a mistaken confirm only fails pg_dump. */
export const SENTINEL_DB = 'sr_e2e_nonexistent';

// role → names that may be clicked. Anything else throws before delivery.
const ALLOWED = {
  button: new Set([
    ...NAV,
    'Create backup',
    'Cancel',
    'Close',
    'Switch to light theme',
    'Switch to dark theme',
    'Open command palette (⌘K)',
  ]),
  radiobutton: new Set(TABS),
  dockitem: new Set([APP]),
  menuitem: new Set(['Open Dashboard', 'Quit Stackroost']),
};

// Command-palette suggestions: navigation only ("Go to …"), never actions.
const ALLOWED_PATTERNS = { button: /^Go to / };

function assertAllowed(node, extra) {
  const ok =
    ALLOWED[node.role]?.has(node.name) ||
    ALLOWED_PATTERNS[node.role]?.test(node.name ?? '') ||
    extra?.(node);
  if (!ok)
    throw new Error(`SAFETY: refusing to click ${node.role} "${node.name}" (not allowlisted)`);
}

// ─── observation ────────────────────────────────────────────────────────────

export function windows() {
  return ad(['list-windows', '--app', APP]);
}

/** Main window (the dialog is a separate, untitled window). */
export function mainWindow() {
  return windows().find((w) => w.title === 'Stackroost' && w.accessible);
}

export function snapshot(surface = 'window', { interactive = false } = {}) {
  const args = ['snapshot', '--app', APP, '--surface', surface, '--compact', '--max-depth', '45'];
  args.push('--timeout-ms', '8000');
  if (interactive) args.push('-i');
  return nodes(ad(args).tree);
}

/** Actionable refs only come from interactive (-i) snapshots. */
export function find(role, name, surface = 'window') {
  return snapshot(surface, { interactive: true }).filter((n) => n.role === role && n.name === name);
}

export function findOne(role, name, surface = 'window') {
  const hits = find(role, name, surface).filter((n) => n.ref_id);
  if (hits.length !== 1)
    throw new Error(`expected 1 ${role} "${name}" in ${surface}, found ${hits.length}`);
  return hits[0];
}

// ─── actions ────────────────────────────────────────────────────────────────

export function click(node, { extra, headed = false } = {}) {
  assertAllowed(node, extra);
  if (node.states?.includes('disabled')) throw new Error(`${node.role} "${node.name}" is disabled`);
  ad(headed ? ['click', '--headed', node.ref_id] : ['click', node.ref_id]);
}

/**
 * Resolve and click by role+name, re-resolving when React re-renders the
 * element between snapshot and click (kAXErrorInvalidUIElement / STALE_REF).
 */
export async function clickNamed(role, name, { surface = 'window', ...opts } = {}) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return click(findOne(role, name, surface), opts);
    } catch (e) {
      if (/SAFETY|disabled/.test(e.message)) throw e;
      last = e;
      await sleep(300);
    }
  }
  throw last;
}

/**
 * Real keystrokes (headed): React controlled inputs ignore AX value writes.
 * Focus can lag on a busy machine, so focus failures are retried with a fresh ref.
 */
export async function typeInto(role, name, text, { replace = false } = {}) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const node = findOne(role, name);
      if (replace) {
        // Focus the field, then select-all so typing replaces the old value.
        ad(['type', '--headed', node.ref_id, '']);
        ad(['press', '--app', APP, '--headed', 'cmd+a']);
      }
      ad(['type', '--headed', node.ref_id, text]);
      return;
    } catch (e) {
      if (!/TIMEOUT|STALE_REF|focused|InvalidUIElement/i.test(e.message)) throw e;
      last = e;
      await sleep(500);
    }
  }
  throw last;
}

/** Text of the open native confirm sheet, or null when none is open. */
export function sheetTexts() {
  try {
    return snapshot('sheet')
      .filter((n) => n.role === 'statictext')
      .map((n) => n.name);
  } catch (e) {
    if (e.code === 'ELEMENT_NOT_FOUND') return null;
    throw e;
  }
}

/** Current theme, read from the toggle's label (it names the *other* theme). */
export function currentTheme() {
  const all = find('button', 'Switch to light theme').length ? 'dark' : null;
  if (all) return all;
  if (find('button', 'Switch to dark theme').length) return 'light';
  throw new Error('theme toggle not found');
}

// ─── diagnostics log (core::diag) ───────────────────────────────────────────

const DIAG = join(
  process.env.HOME ?? '',
  'Library/Application Support/com.vss.stackroost/errors.json',
);

/** Entries the app's own error log holds (newest first in the file). */
export function diagEntries() {
  try {
    return JSON.parse(readFileSync(DIAG, 'utf8')).data?.entries ?? [];
  } catch {
    return [];
  }
}

/**
 * Bring the window onto the current Space. agent-desktop lists only on-screen
 * windows, so after the user switches Space (or the window went to the tray)
 * the Dock "reopen" is what makes it reachable again.
 */
export async function activate() {
  if (mainWindow()) return;
  const dock = nodes(ad(['snapshot', '--surface', 'dock', '-i', '--compact']).tree).filter(
    (n) => n.role === 'dockitem' && n.name === APP,
  );
  if (dock.length !== 1) throw new Error(`expected 1 Dock item "${APP}", found ${dock.length}`);
  click(dock[0]); // macOS "reopen" — RunEvent::Reopen shows the hidden window
  await waitFor(() => mainWindow(), { timeout: 10_000, what: 'main window after Dock reopen' });
}

/** Tabs the hub actually shows — depends on the license and enabled modules. */
export function visibleTabs(hub) {
  const all = snapshot();
  const strip = all.find((n) => n.role === 'tablist' && n.name === hub);
  if (!strip) return [];
  return nodes(strip)
    .filter((n) => n.role === 'radiobutton')
    .map((n) => n.name);
}

export async function gotoTab(hub, tab) {
  await activate();
  await clickNamed('button', hub);
  if (tab) {
    await waitFor(() => find('radiobutton', tab).length === 1, { what: `${hub} › ${tab} tab` });
    await clickNamed('radiobutton', tab);
  }
  await expectHeading(tab ?? hub);
}

/** The header's level-1 heading names the active page. */
export async function expectHeading(name, timeout = 15_000) {
  await waitFor(
    // AX reports the heading level as a string ("1").
    () => snapshot().some((n) => n.role === 'heading' && Number(n.value) === 1 && n.name === name),
    { timeout, what: `heading "${name}"` },
  );
}

/** Text the root error boundary or a page-level crash would render. */
export function crashText() {
  return snapshot()
    .map((n) => n.name ?? '')
    .find((t) =>
      /Something went wrong|Stackroost crashed|Importing a module script failed/i.test(t),
    );
}

// ─── tray ───────────────────────────────────────────────────────────────────

/** The app's status item (its name is the running count, e.g. "0/6"). */
export function trayItem() {
  const items = snapshot('menu-bar-extras', { interactive: true }).filter(
    (n) => n.role === 'menuitem' && n.ref_id && /^\d+\/\d+$/.test(n.name ?? ''),
  );
  if (items.length !== 1) throw new Error(`expected 1 tray item, found ${items.length}`);
  return items[0];
}

/**
 * Open the tray menu and return its items. Service rows are never clicked.
 * agent-desktop resolves an app's menu-bar items only while it has a window,
 * so the window must be up (it is reopened via the Dock when hidden).
 */
export async function openTrayMenu() {
  let last;
  // The window can drop off the current Space mid-run (another app takes focus);
  // the tray is only reachable with a window, so re-activate and retry.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await activate();
      // The title ("running/total") is set once services load.
      const item = await waitFor(() => trayItem(), { timeout: 20_000, what: 'tray item' });
      // A status-item menu only opens on physical input (headless never opens menus).
      click(item, { extra: (n) => /^\d+\/\d+$/.test(n.name), headed: true });
      return await waitFor(
        () => {
          const items = snapshot('menu-bar-extras').filter((n) => n.role === 'menuitem' && n.name);
          return items.some(isShownQuit) && items;
        },
        { timeout: 6_000, what: 'tray menu' },
      );
    } catch (e) {
      if (/SAFETY/.test(e.message)) throw e;
      last = e;
      await sleep(800);
    }
  }
  throw last;
}

/** Quit through the tray menu and wait for the process to exit. */
export async function quitViaTray() {
  const menu = await openTrayMenu();
  click(menu.find((n) => n.name === 'Quit Stackroost'));
  await waitForExit();
}

/**
 * Once opened, the menu's items stay in the AX tree; a closed menu marks them
 * `offscreen` (zero bounds). So "open" = Quit is present and not offscreen.
 */
const isShownQuit = (n) => n.name === 'Quit Stackroost' && !n.states?.includes('offscreen');

/** Close the open tray menu: Escape, else click the status item again (it toggles). */
export async function closeMenu() {
  const open = () => snapshot('menu-bar-extras').some(isShownQuit);
  ad(['press', '--headed', 'escape']); // the menu-tracking loop takes global keys
  await sleep(500);
  if (open()) click(trayItem(), { extra: (n) => /^\d+\/\d+$/.test(n.name), headed: true });
  await waitFor(() => !open(), { what: 'tray menu to close' });
}

// ─── lifecycle ──────────────────────────────────────────────────────────────

export function isRunning() {
  return ad(['list-apps']).apps.some((a) => a.name === APP);
}

/** Start `npm start` (tauri dev) unless the app is already up. Returns a stopper. */
export async function ensureRunning(root, { timeout = 300_000 } = {}) {
  if (isRunning()) return { spawned: false, stop: () => {} };
  const log = join(tmpdir(), `stackroost-real-app-${Date.now()}.log`);
  const fd = openSync(log, 'a');
  const child = spawn('npm', ['start'], { cwd: root, detached: true, stdio: ['ignore', fd, fd] });
  child.unref(); // never keep the test process alive
  await waitFor(() => isRunning(), { timeout, interval: 2000, what: `app to start (log: ${log})` });
  return {
    spawned: true,
    log,
    stop: () => {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        /* already exited */
      }
    },
  };
}

export async function waitForExit(timeout = 20_000) {
  await waitFor(() => !isRunning(), { timeout, what: 'app to exit' });
  await sleep(500);
}
