import { test, expect } from '../../fixtures/test';
import { ServersPage } from '../../pages/ServersPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Servers › host actions', () => {
  test('connects the selected server', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('servers');

    await page.getByRole('button', { name: 'Connect', exact: true }).click();

    await expect(new ServersPage(page).host('Staging Cluster')).toHaveAccessibleName(
      /^Staging Cluster Staging Healthy /,
    );
    expect(await mock.calls(CMD.REMOTE_CONNECT)).toEqual([
      expect.objectContaining({ args: { id: 'h-staging' } }),
    ]);
  });

  test('removes a server from the list', async ({ page, mock, app }) => {
    await mock.reset('default');
    const servers = new ServersPage(page);
    await app.goto('servers');

    await servers.removeSelectedHost();

    await expect(servers.host('Staging Cluster')).toHaveCount(0);
    await expect(servers.host('Production API Gateway')).toBeVisible();
    expect(await mock.calls(CMD.REMOTE_REMOVE_HOST)).toEqual([
      expect.objectContaining({ args: { id: 'h-staging' } }),
    ]);
  });

  test('keeps the server when the remove confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    const servers = new ServersPage(page);
    await app.goto('servers');
    await mock.failNext(CMD.REMOTE_REMOVE_HOST, { kind: 'cancelled', message: 'dismissed' });

    await servers.removeSelectedHost();

    await expect.poll(() => mock.calls(CMD.REMOTE_REMOVE_HOST)).toHaveLength(1);
    // The edit dialog stays open so the user can still save or cancel.
    const dialog = page.getByRole('dialog', { name: 'Edit Staging Cluster' });
    await expect(dialog).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(servers.host('Staging Cluster')).toBeVisible();
  });

  test('explains how to trust an unknown host key instead of connecting', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Host key verification failed/);
    await mock.reset('default');
    await app.goto('servers');
    await mock.failNext(CMD.REMOTE_CONNECT, {
      kind: 'hostKey',
      message: 'Host key verification failed',
    });

    await page.getByRole('button', { name: 'Connect', exact: true }).click();

    await expect(page.getByText('Host key verification failed', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect again' })).toBeVisible();
    await expect(new ServersPage(page).host('Staging Cluster')).toHaveAccessibleName(
      /Host key not trusted/,
    );
    await expect(app.toast().any()).toHaveCount(0);
  });
});
