import { expect, type Locator, type Page } from '@playwright/test';

export class ServicesPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Services/i }).first()).toBeVisible();
  }

  card(name: string): Locator {
    return this.page.getByRole('region', { name: new RegExp(name, 'i') });
  }

  async stop(name: string): Promise<void> {
    await this.card(name)
      .getByRole('button', { name: /^Stop$/i })
      .click();
  }

  async start(name: string): Promise<void> {
    await this.card(name)
      .getByRole('button', { name: /^Start$/i })
      .click();
  }
}
