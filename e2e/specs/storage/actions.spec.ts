import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Storage › clean up', () => {
  test('cleans only the selected categories', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('storage');
    await page.getByRole('button', { name: 'Free up space', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Clean npm cache' })).toBeChecked();
    await expect(
      page.getByRole('checkbox', { name: 'Clean Unused Docker images' }),
    ).not.toBeChecked();

    await page.getByRole('button', { name: 'Clean selected…' }).click();

    await expect(page.getByRole('checkbox', { name: 'Clean npm cache' })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Clean Unused Docker images' })).toBeVisible();
    expect(await mock.calls(CMD.MACLEAN_CLEAN)).toEqual([
      expect.objectContaining({ args: { ids: ['npm'] } }),
    ]);
  });

  test('deletes nothing and stays silent when the clean confirm is dismissed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('storage');
    await page.getByRole('button', { name: 'Free up space', exact: true }).click();
    await mock.failNext(CMD.MACLEAN_CLEAN, { kind: 'cancelled', message: 'dismissed' });

    await page.getByRole('button', { name: 'Clean selected…' }).click();

    await expect.poll(() => mock.calls(CMD.MACLEAN_CLEAN)).toHaveLength(1);
    await expect(page.getByRole('checkbox', { name: 'Clean npm cache' })).toBeChecked();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps the category when cleaning fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/npm cache locked/);
    await mock.reset('default');
    await app.goto('storage');
    await page.getByRole('button', { name: 'Free up space', exact: true }).click();
    await mock.failNext(CMD.MACLEAN_CLEAN, { kind: 'busy', message: 'npm cache locked' });

    await page.getByRole('button', { name: 'Clean selected…' }).click();

    await expect(
      app
        .toast()
        .withText(/npm cache locked/)
        .first(),
    ).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Clean npm cache' })).toBeVisible();
  });
});
