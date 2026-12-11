import { expect, type Page } from '@playwright/test';

export class ToolboxPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: /Dev Toolbox|Toolbox/i }).first(),
    ).toBeVisible();
  }
}
