import { expect, type Page } from '@playwright/test';

export class DoctorPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Doctor/i }).first()).toBeVisible();
  }

  async scan(): Promise<void> {
    await this.page.getByRole('button', { name: /^Scan$/i }).click();
  }
}
