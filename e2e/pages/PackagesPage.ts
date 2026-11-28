import { expect, type Locator, type Page } from '@playwright/test';

export class PackagesPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Packages/i }).first()).toBeVisible();
  }

  searchBox(): Locator {
    return this.page
      .getByRole('searchbox')
      .or(this.page.getByPlaceholder(/Search/i))
      .first();
  }

  row(name: string): Locator {
    return this.page.getByRole('row').filter({ hasText: name }).first();
  }

  upgradeButton(name: string): Locator {
    return this.row(name).getByRole('button', { name: 'Upgrade', exact: true });
  }

  async pin(name: string): Promise<void> {
    await this.row(name).getByRole('button', { name: 'Package actions' }).click();
    await this.page.getByRole('menuitem', { name: 'Pin formula' }).click();
  }
}
