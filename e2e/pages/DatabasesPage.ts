import { expect, type Locator, type Page } from '@playwright/test';

export class DatabasesPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Databases/i }).first()).toBeVisible();
  }

  connection(name: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^Open connection ${name} `) });
  }

  async openList(): Promise<void> {
    await this.page.getByRole('button', { name: 'Databases', exact: true }).last().click();
  }

  async removeConnection(name: string): Promise<void> {
    await this.page.getByRole('button', { name: `Actions for ${name}` }).click();
    await this.page.getByRole('menuitem', { name: 'Remove Connection' }).click();
  }
}
