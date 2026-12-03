import { expect, type Page } from '@playwright/test';

export class ReleasesPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Release/i }).first()).toBeVisible();
  }
}
