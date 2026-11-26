import { expect, type Page } from '@playwright/test';
import type { Tab } from '@/shared/state/uiSlice';
import { ToastComponent } from '../components/Toast';

export class AppShell {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await this.page.goto('/');
    const inTauri = await this.page.evaluate(() => '__TAURI_INTERNALS__' in window);
    expect(inTauri, 'E2E tests must never run inside Tauri').toBe(false);

    const nav = this.page.getByRole('navigation', { name: 'Main Navigation' });
    const continueBtn = this.page.getByRole('button', { name: /^Continue$/i });

    await expect(nav.or(continueBtn)).toBeVisible({ timeout: 15_000 });
    if (await continueBtn.isVisible()) {
      const everythingBtn = this.page.getByRole('button', { name: /^Everything$/i });
      if (await everythingBtn.isVisible()) {
        await everythingBtn.click();
      }
      await continueBtn.click();
    }

    await expect(nav).toBeVisible();
  }

  async goto(tab: Tab): Promise<void> {
    await this.openCommandPalette();
    const dialog = this.page.getByRole('dialog', { name: 'Command palette' });
    const input = dialog.getByPlaceholder(/Search actions/i);
    await input.fill(tab);
    await input.press('Enter');
    await expect(dialog).toBeHidden();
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
