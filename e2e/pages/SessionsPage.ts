import { expect, type Page } from '@playwright/test';

export class SessionsPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Sessions/i }).first()).toBeVisible();
  }
}
