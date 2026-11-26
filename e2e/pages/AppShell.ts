import { expect, type Page } from '@playwright/test';
import { MODULE_IDS } from '@/shared/modules/modules.config';
import type { Tab } from '@/shared/state/uiSlice';
import { ToastComponent } from '../components/Toast';

const TAB_NAV: Record<Tab, { hub?: string; label: string }> = {
  home: { label: 'Stackroost Home' },
  settings: { label: 'Settings' },
  services: { hub: 'Local', label: 'Services' },
  packages: { hub: 'Local', label: 'Packages' },
  sessions: { hub: 'Local', label: 'Sessions' },
  ports: { hub: 'Local', label: 'Ports' },
  docker: { hub: 'Local', label: 'Containers' },
  databases: { hub: 'Local', label: 'Databases' },
  kafka: { hub: 'Local', label: 'Kafka' },
  servers: { hub: 'Servers', label: 'Servers' },
  backups: { hub: 'Servers', label: 'Backups' },
  projects: { hub: 'Projects', label: 'Projects' },
  releases: { hub: 'Projects', label: 'Release Config' },
  secrets: { hub: 'Projects', label: 'Secrets Scanner' },
  doctor: { hub: 'This Mac', label: 'Doctor' },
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
    const inTauri = await this.page.evaluate(() => '__TAURI_INTERNALS__' in window);
    expect(inTauri, 'E2E tests must never run inside Tauri').toBe(false);

    const nav = this.page.getByRole('navigation', { name: 'Main Navigation' });
    await expect(nav).toBeVisible({ timeout: 15_000 });
  }

  async goto(tab: Tab): Promise<void> {
    const entry = TAB_NAV[tab];
    const nav = this.page.getByRole('navigation', { name: 'Main Navigation' });
    if (!entry.hub) {
      await nav.getByRole('button', { name: entry.label, exact: true }).click();
      return;
    }
    await nav.getByRole('button', { name: entry.hub, exact: true }).click();
    const tablist = this.page.getByRole('tablist', { name: entry.hub });
    if (await tablist.isVisible().catch(() => false)) {
      await tablist.getByRole('tab', { name: entry.label, exact: true }).click();
    }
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
