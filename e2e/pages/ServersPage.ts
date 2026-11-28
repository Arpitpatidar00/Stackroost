import { expect, type Locator, type Page } from '@playwright/test';

export class ServersPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Servers/i }).first()).toBeVisible();
  }

  host(label: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${label} `) });
  }

  async removeSelectedHost(): Promise<void> {
    await this.page.getByRole('button', { name: 'Edit server' }).click();
    await this.page
      .getByRole('dialog')
      .getByRole('button', { name: 'Remove from Servers' })
      .click();
  }
}
