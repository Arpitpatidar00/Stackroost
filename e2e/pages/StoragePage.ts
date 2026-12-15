import { expect, type Page } from '@playwright/test';

export class StoragePage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Storage/i }).first()).toBeVisible();
  }

  async openView(view: 'Overview' | 'Free up space' | 'Explore'): Promise<void> {
    await this.page.getByRole('button', { name: view, exact: true }).click();
  }
}
