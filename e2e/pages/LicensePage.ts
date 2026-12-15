import { expect, type Page } from '@playwright/test';

export class LicensePage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByText(/License/i).first()).toBeVisible();
  }
}
