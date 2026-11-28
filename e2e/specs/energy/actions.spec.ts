import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Energy › pause', () => {
  test('offers pause only for services and watchers', async ({ page, mock, app }) => {
    await mock.reset('large'); // 200 'system' processes
    await app.goto('energy');
    await expect(page.getByRole('row', { name: /worker-0\b/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Pause / })).toHaveCount(0);
  });

  test('pauses a watcher and offers to resume it', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('energy');

    await page.getByRole('button', { name: 'Pause node' }).click();

    const row = page.getByRole('row', { name: /^14210 node / });
    await expect(row.getByRole('button', { name: 'Resume' })).toBeVisible();
    expect(await mock.calls(CMD.MACLEAN_PAUSE_SERVICE)).toEqual([
      expect.objectContaining({ args: { pid: 14210 } }),
    ]);
  });

  test('keeps the process running when the pause confirm is dismissed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('energy');
    await mock.failNext(CMD.MACLEAN_PAUSE_SERVICE, { kind: 'cancelled', message: 'dismissed' });

    await page.getByRole('button', { name: 'Pause node' }).click();

    await expect.poll(() => mock.calls(CMD.MACLEAN_PAUSE_SERVICE)).toHaveLength(1);
    await expect(page.getByRole('button', { name: 'Pause node' })).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });
});
