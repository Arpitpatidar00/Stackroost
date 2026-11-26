import { expect, type Page } from '@playwright/test';

export class DevicesPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: /Simulators|Devices/i }).first(),
    ).toBeVisible();
  }
}
