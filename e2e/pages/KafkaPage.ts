import { expect, type Locator, type Page } from '@playwright/test';

export class KafkaPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: /Kafka/i }).first()).toBeVisible();
  }

  cluster(name: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${name} \\S+:\\d+`) });
  }

  removeButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Remove ${name}`, exact: true });
  }
}
