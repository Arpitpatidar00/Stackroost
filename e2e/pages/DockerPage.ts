import { expect, type Locator, type Page } from '@playwright/test';

export class DockerPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: /Containers|Docker/i }).first(),
    ).toBeVisible();
  }

  row(container: string): Locator {
    return this.page.getByRole('row', { name: new RegExp(`^${container} `) });
  }

  action(container: string, label: 'Stop' | 'Start' | 'Restart' | 'Remove'): Locator {
    return this.row(container).getByRole('button', { name: `${label} container`, exact: true });
  }
}
