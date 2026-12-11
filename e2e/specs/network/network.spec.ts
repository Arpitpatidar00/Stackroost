import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { NetworkPage } from '../../pages/NetworkPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Network › feature suite', () => {
  test('renders network interfaces and bandwidth', async ({ page, mock, app }) => {
    await mock.reset('default');
    const network = new NetworkPage(page);
    await app.goto('network');
    await network.expectLoaded();

    await expect(page.getByText(/en0|192\.168\.1\.150/i).first()).toBeVisible();
  });

  test('flushes DNS cache and records IPC call', async ({ page, mock, app }) => {
    await mock.reset('default');
    const network = new NetworkPage(page);
    await app.goto('network');
    await network.expectLoaded();

    await mock.delay(CMD.NETWORK_FLUSH_DNS, 800);
    await page.getByRole('button', { name: 'Flush DNS Cache' }).click();

    await expect(page.getByRole('button', { name: 'Flushing...' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Flush DNS Cache' })).toBeEnabled();
    expect(await mock.calls(CMD.NETWORK_FLUSH_DNS)).toEqual([
      expect.objectContaining({ args: {} }),
    ]);
  });

  test('surfaces query error toast when network_get_interfaces fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/network_get_interfaces unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.NETWORK_GET_INTERFACES,
      { kind: 'io', message: 'network_get_interfaces unavailable' },
      2,
    );
    await app.goto('network');

    await expect(
      app
        .toast()
        .withText(/network_get_interfaces unavailable/)
        .first(),
    ).toBeVisible();
  });
});
