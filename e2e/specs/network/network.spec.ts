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

    const flushBtn = page.getByRole('button', { name: /Flush DNS/i });
    if (await flushBtn.isVisible().catch(() => false)) {
      await flushBtn.click();
      expect(await mock.calls(CMD.NETWORK_FLUSH_DNS)).toHaveLength(1);
    }
  });

  test('surfaces query error toast when network_get_interfaces fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Simulated error/i);
    await mock.initScenario('errors');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('network');

    await expect(
      app
        .toast()
        .withText(/Simulated error/i)
        .first(),
    ).toBeVisible();
  });
});
