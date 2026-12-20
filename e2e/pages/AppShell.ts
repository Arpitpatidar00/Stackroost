import { expect, type Page } from '@playwright/test';
import { MODULE_IDS } from '@/shared/modules/modules.config';
import type { Tab } from '@/shared/state/uiSlice';
import { ToastComponent } from '../components/Toast';

const TAB_NAV: Record<Tab, { hub?: string; label: string }> = {
  home: { label: 'Stackroost Home' },
  settings: { label: 'Settings' },
  services: { hub: 'Local', label: 'Services' },
  packages: { hub: 'Local', label: 'Packages' },
  sessions: { hub: 'Local', label: 'History' },
  ports: { hub: 'Local', label: 'Ports' },
  docker: { hub: 'Local', label: 'Containers' },
  databases: { hub: 'Local', label: 'Databases' },
  kafka: { hub: 'Local', label: 'Kafka' },
  servers: { hub: 'Servers', label: 'Servers' },
  backups: { hub: 'Servers', label: 'Backups' },
  projects: { hub: 'Projects', label: 'Projects' },
  releases: { hub: 'Projects', label: 'Release Config' },
  secrets: { hub: 'Projects', label: 'Secrets Scanner' },
  doctor: { hub: 'This Mac', label: 'Health check' },
  storage: { hub: 'This Mac', label: 'Storage' },
  memory: { hub: 'This Mac', label: 'Memory' },
  energy: { hub: 'This Mac', label: 'Energy' },
  devices: { hub: 'This Mac', label: 'Simulators & AVDs' },
  network: { hub: 'This Mac', label: 'Network & Chaos' },
  domains: { hub: 'Cloud & Web', label: 'Domains & Uptime' },
  cloud: { hub: 'Cloud & Web', label: 'Cloud AWS' },
  archiver: { hub: 'Tools', label: 'Claude Chats' },
  toolbox: { hub: 'Tools', label: 'Dev Toolbox' },
};

/** Header h1 per tab; equals the nav label except where the header shortens it. */
const TAB_HEADING: Record<Tab, string> = {
  ...(Object.fromEntries(Object.entries(TAB_NAV).map(([tab, { label }]) => [tab, label])) as Record<
    Tab,
    string
  >),
  home: 'Home',
};

export class AppShell {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await this.page.addInitScript(
      (modules) => {
        const key = 'stackroost_shim_settings.json';
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, JSON.stringify({ settings: { enabledModules: modules } }));
        }
      },
      [...MODULE_IDS],
    );

    await this.page.goto('/');
    const nav = this.page.getByRole('navigation', { name: 'Main Navigation' });
    await expect(nav).toBeVisible({ timeout: 15_000 });

    const inTauri = await this.page.evaluate(() => '__TAURI_INTERNALS__' in window);
    expect(inTauri, 'E2E tests must never run inside Tauri').toBe(false);
  }

  async goto(tab: Tab): Promise<void> {
    const entry = TAB_NAV[tab];
    const nav = this.page.getByRole('navigation', { name: 'Main Navigation' });
    if (!entry.hub) {
      await nav.getByRole('button', { name: entry.label, exact: true }).click();
      await this.expectOn(tab);
      return;
    }
    await nav.getByRole('button', { name: entry.hub, exact: true }).click();
    // HubTabs renders the strip only for hubs with 2+ visible tabs; every hub in
    // TAB_NAV has that in all scenarios, so a missing strip is a real failure.
    const tablist = this.page.getByRole('tablist', { name: entry.hub });
    await tablist.getByRole('tab', { name: entry.label, exact: true }).click();
    await this.expectOn(tab);
  }

  /** The header's level-1 heading names the active tab — proof the new page rendered. */
  async expectOn(tab: Tab): Promise<void> {
    await expect(
      this.page.getByRole('heading', { level: 1, name: TAB_HEADING[tab], exact: true }).first(),
    ).toBeVisible();
  }

  /**
   * Wait until the lazy page has replaced its Suspense spinner and the DOM has
   * stopped changing (queries resolved, lists rendered). Whole-page checks such
   * as axe scans and screenshots must run after this, or they inspect a
   * half-rendered page and pass for the wrong reason.
   */
  async waitForSettled(quietMs = 300): Promise<void> {
    // Same 10 s ceiling as the settle wait below: the full CI tier runs 4 shards × 3 repeats
    // on one runner, and a lazy chunk can take longer than the default 5 s to arrive there.
    // Visible spinners only: kept-alive panels hold hidden ones that never resolve.
    await expect(
      this.page.getByRole('main').getByLabel('Loading', { exact: true }).filter({ visible: true }),
    ).toHaveCount(0, {
      timeout: 10_000,
    });
    await this.page.evaluate(
      (quiet) =>
        new Promise<void>((resolve, reject) => {
          let timer = setTimeout(done, quiet);
          const giveUp = setTimeout(() => {
            observer.disconnect();
            reject(new Error('DOM did not settle within 10s'));
          }, 10_000);
          const observer = new MutationObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(done, quiet);
          });
          function done() {
            observer.disconnect();
            clearTimeout(giveUp);
            resolve();
          }
          observer.observe(document.body, { subtree: true, childList: true, attributes: true });
        }),
      quietMs,
    );
  }

  async openCommandPalette(): Promise<void> {
    await this.page.getByRole('button', { name: /Open command palette/i }).click();
    await expect(this.page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  }

  async toggleTheme(): Promise<void> {
    await this.page.getByRole('button', { name: /Switch to (dark|light) theme/i }).click();
  }

  toast(): ToastComponent {
    return new ToastComponent(this.page);
  }
}
