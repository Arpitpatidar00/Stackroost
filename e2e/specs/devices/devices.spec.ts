import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { DevicesPage } from '../../pages/DevicesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Devices › feature suite', () => {
  test('renders iOS simulators and Android AVDs', async ({ page, mock, app }) => {
    await mock.reset('default');
    const devices = new DevicesPage(page);
    await app.goto('devices');
    await devices.expectLoaded();

    await expect(page.getByText('iPhone 16 Pro').first()).toBeVisible();
    await page.getByRole('button', { name: /Android/i }).click();
    await expect(page.getByText('Pixel_8_API_34').first()).toBeVisible();
  });

  test('renders empty state when no simulators or AVDs exist', async ({ page, mock }) => {
    await mock.initScenario('empty');
    const app = new AppShell(page);
    await app.expectLoaded();
    const devices = new DevicesPage(page);
    await app.goto('devices');
    await devices.expectLoaded();

    await expect(page.getByText('iPhone 16 Pro')).toHaveCount(0);
  });

  test('shows loading then content when devices_list_ios is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.DEVICES_LIST_IOS, 1500);
    await app.goto('devices');

    await expect(page.getByRole('heading', { name: /Simulators|Devices/i }).first()).toBeVisible();
    await expect(page.getByText('iPhone 16 Pro').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when devices_list_ios fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/devices_list_ios unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.DEVICES_LIST_IOS,
      { kind: 'io', message: 'devices_list_ios unavailable' },
      2,
    );
    await app.goto('devices');

    await expect(
      app
        .toast()
        .withText(/devices_list_ios unavailable/)
        .first(),
    ).toBeVisible();
  });
});
