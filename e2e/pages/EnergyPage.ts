import { expect, type Locator, type Page } from '@playwright/test';

export class EnergyPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Energy/i }).first()).toBeVisible();
  }

  searchBox(): Locator {
    return this.page.getByPlaceholder(/Search process or PID/i);
  }
}
