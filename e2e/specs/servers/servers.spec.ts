import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { ServersPage } from '../../pages/ServersPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Servers › feature suite', () => {
  test('renders remote hosts and snapshot details', async ({ page, mock, app }) => {
    await mock.reset('default');
    const servers = new ServersPage(page);
    await app.goto('servers');
    await servers.expectLoaded();

    await expect(page.getByText(/Production API Gateway|api-prod/i).first()).toBeVisible();
  });

  test('renders empty state when no remote hosts exist', async ({ page, mock }) => {
    await mock.initScenario('empty');
    const app = new AppShell(page);
    await app.expectLoaded();
    const servers = new ServersPage(page);
    await app.goto('servers');
    await servers.expectLoaded();

    await expect(page.getByText(/Production API Gateway/i)).toHaveCount(0);
  });

  test('shows loading then content when remote_state is delayed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.REMOTE_STATE, 1500);
    await app.goto('servers');

    await expect(page.getByRole('heading', { name: /Servers/i }).first()).toBeVisible();
    await expect(page.getByText(/Production API Gateway|api-prod/i).first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('surfaces query error toast when remote_state fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Simulated error/i);
    await mock.initScenario('errors');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('servers');

    await expect(
      app
        .toast()
        .withText(/Simulated error/i)
        .first(),
    ).toBeVisible();
  });
});
