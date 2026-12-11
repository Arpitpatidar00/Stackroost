import { expect, type Locator, type Page } from '@playwright/test';

export class DevicesPage {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectLoaded(): Promise<void> {
    await expect(
      this.page.getByRole('heading', { name: /Simulators|Devices/i }).first(),
    ).toBeVisible();
  }

  row(device: string): Locator {
    return this.page.getByRole('row', { name: new RegExp(`^${device.replace(/[()]/g, '\\$&')} `) });
  }

  action(device: string, label: 'Boot' | 'Shutdown' | 'Erase Simulator Data'): Locator {
    return this.row(device).getByRole('button', { name: label, exact: true });
  }
}
