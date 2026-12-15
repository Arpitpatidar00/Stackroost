import { expect, type Locator, type Page } from '@playwright/test';

export class PortsPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Ports/i }).first()).toBeVisible();
  }

  searchBox(): Locator {
    return this.page.getByRole('searchbox', { name: /Search/i });
  }

  async kill(commandName: string): Promise<void> {
    await this.page
      .getByRole('button', { name: `Kill ${commandName}`, exact: true })
      .first()
      .click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /^Kill$/i }).click();
  }
}
