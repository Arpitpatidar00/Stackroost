import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Domains › uptime monitors', () => {
  test('deletes a monitor', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('domains');
    await page.getByRole('button', { name: 'Uptime Monitors' }).click();
    await expect(page.getByText('https://stackroost.dev')).toBeVisible();

    await page.getByRole('button', { name: 'Delete monitor' }).click();

    await expect(page.getByText('https://stackroost.dev')).toHaveCount(0);
    expect(await mock.calls(CMD.UPTIME_DELETE_MONITOR)).toEqual([
      expect.objectContaining({ args: { id: expect.any(String) } }),
    ]);
  });

  test('keeps the monitor when the delete confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('domains');
    await page.getByRole('button', { name: 'Uptime Monitors' }).click();
    await mock.failNext(CMD.UPTIME_DELETE_MONITOR, { kind: 'cancelled', message: 'dismissed' });

    await page.getByRole('button', { name: 'Delete monitor' }).click();

    await expect.poll(() => mock.calls(CMD.UPTIME_DELETE_MONITOR)).toHaveLength(1);
    await expect(page.getByText('https://stackroost.dev')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps the monitor when deleting it fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/storage write error/);
    await mock.reset('default');
    await app.goto('domains');
    await page.getByRole('button', { name: 'Uptime Monitors' }).click();
    await mock.failNext(CMD.UPTIME_DELETE_MONITOR, { kind: 'io', message: 'storage write error' });

    await page.getByRole('button', { name: 'Delete monitor' }).click();

    await expect(
      app
        .toast()
        .withText(/storage write error/)
        .first(),
    ).toBeVisible();
    await expect(page.getByText('https://stackroost.dev')).toBeVisible();
  });
});
