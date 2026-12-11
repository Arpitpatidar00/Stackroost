import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

const FINDING = /^VS Code Cached Extensions/;

test.describe('Doctor › fixes', () => {
  test('runs the dedicated fix for a finding and shows its result', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('doctor');
    await page.getByRole('button', { name: 'Check my Mac', exact: true }).click();
    await page.getByRole('button', { name: FINDING }).click();

    await page.getByRole('button', { name: 'Delete orphan caches' }).click();

    await expect(page.getByText(/Removed 3 orphaned VS Code extension directories/)).toBeVisible();
    // vscode_cleanup_orphans has its own command; the generic runner is not used.
    await expect.poll(() => mock.calls(CMD.VSCODE_CLEANUP_ORPHANS)).toHaveLength(1);
    expect(await mock.calls(CMD.DOCTOR_FIX)).toEqual([]);
  });

  test('stays silent and changes nothing when the fix confirm is dismissed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('doctor');
    await page.getByRole('button', { name: 'Check my Mac', exact: true }).click();
    await page.getByRole('button', { name: FINDING }).click();
    await mock.failNext(CMD.VSCODE_CLEANUP_ORPHANS, { kind: 'cancelled', message: 'dismissed' });

    await page.getByRole('button', { name: 'Delete orphan caches' }).click();

    await expect.poll(() => mock.calls(CMD.VSCODE_CLEANUP_ORPHANS)).toHaveLength(1);
    await expect(page.getByRole('button', { name: 'Delete orphan caches' })).toBeEnabled();
    await expect(page.getByText(/Removed 3 orphaned/)).toHaveCount(0);
    await expect(page.getByText('dismissed')).toHaveCount(0);
  });

  test('shows the error inline when the fix fails', async ({ page, mock, app, consoleGuard }) => {
    consoleGuard.allow(/Code is running/);
    await mock.reset('default');
    await app.goto('doctor');
    await page.getByRole('button', { name: 'Check my Mac', exact: true }).click();
    await page.getByRole('button', { name: FINDING }).click();
    await mock.failNext(CMD.VSCODE_CLEANUP_ORPHANS, {
      kind: 'busy',
      message: 'Code is running — quit it first',
    });

    await page.getByRole('button', { name: 'Delete orphan caches' }).click();

    await expect(
      page.getByRole('main').getByText('Code is running — quit it first', { exact: true }),
    ).toBeVisible();
    await expect(app.toast().withText('Code is running — quit it first').first()).toBeVisible();
  });
});
