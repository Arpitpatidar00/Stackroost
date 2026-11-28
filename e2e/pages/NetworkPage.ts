import { expect, type Locator, type Page } from '@playwright/test';

export class NetworkPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Network/i }).first()).toBeVisible();
  }

  async openHostsEditor(): Promise<void> {
    await this.page.getByRole('button', { name: '/etc/hosts Editor' }).click();
  }

  removeEntryButtons(): Locator {
    return this.page.getByRole('button', { name: 'Remove entry' });
  }

  saveButton(): Locator {
    return this.page.getByRole('button', { name: 'Save changes' });
  }
}
