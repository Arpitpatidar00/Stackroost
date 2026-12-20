import type { Locator, Page } from '@playwright/test';

export class ToastComponent {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  any(): Locator {
    return this.page
      .getByRole('region', { name: /Notifications/i })
      .getByRole('listitem')
      .or(this.page.getByRole('status'))
      .or(this.page.getByRole('alert'));
  }

  withText(text: string | RegExp): Locator {
    return this.any().filter({ hasText: text });
  }
}
