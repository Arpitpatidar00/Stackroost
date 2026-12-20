import { expect, type Locator, type Page } from '@playwright/test';

export class BackupsPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Backups/i }).first()).toBeVisible();
  }

  row(source: string): Locator {
    return this.page.getByRole('row', { name: new RegExp(`^${source} `) });
  }

  deleteButton(source: string): Locator {
    return this.row(source).getByRole('button', { name: `Delete backup ${source}` });
  }

  async createDatabaseBackup(database: string): Promise<void> {
    await this.page.getByPlaceholder('my_app_production').fill(database);
    await this.page.getByRole('button', { name: 'Create backup' }).click();
  }
}
