import { expect, type Locator, type Page } from '@playwright/test';

export class CloudPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Cloud/i }).first()).toBeVisible();
  }

  row(instance: string): Locator {
    return this.page.getByRole('row', { name: new RegExp(`^${instance} `) });
  }

  action(instance: string, label: 'Stop' | 'Start' | 'Reboot'): Locator {
    return this.row(instance).getByRole('button', { name: `${label} instance` });
  }
}
