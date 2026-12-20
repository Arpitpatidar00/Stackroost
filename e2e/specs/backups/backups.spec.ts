import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { BackupsPage } from '../../pages/BackupsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Backups › feature suite', () => {
  test('renders backup history', async ({ page, mock, app }) => {
    await mock.reset('default');
    const backups = new BackupsPage(page);
    await app.goto('backups');
    await backups.expectLoaded();
    await expect(page.getByRole('main')).toBeVisible();
  });

  test('renders empty state when no backups exist', async ({ page, mock }) => {
    await mock.initScenario('empty');
    const app = new AppShell(page);
    await app.expectLoaded();
    const backups = new BackupsPage(page);
    await app.goto('backups');
    await backups.expectLoaded();
  });

  test('shows loading then content when backup_list_history is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.BACKUP_LIST_HISTORY, 1500);
    await app.goto('backups');
    await expect(page.getByRole('heading', { name: /Backups/i }).first()).toBeVisible();
  });

  test('surfaces query error toast when backup_list_history fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/backup_list_history unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.BACKUP_LIST_HISTORY,
      { kind: 'io', message: 'backup_list_history unavailable' },
      2,
    );
    await app.goto('backups');

    await expect(
      app
        .toast()
        .withText(/backup_list_history unavailable/)
        .first(),
    ).toBeVisible();
  });
});
