import { test, expect } from '../../fixtures/test';
import { BackupsPage } from '../../pages/BackupsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Backups › actions', () => {
  test('creates a local postgres backup and lists it', async ({ page, mock, app }) => {
    await mock.reset('default');
    const backups = new BackupsPage(page);
    await app.goto('backups');

    await backups.createDatabaseBackup('app_dev');

    await expect(backups.row('app_dev')).toBeVisible();
    expect(await mock.calls(CMD.BACKUP_CREATE_DB)).toEqual([
      expect.objectContaining({
        args: {
          config: expect.objectContaining({
            source: 'local',
            engine: 'postgres',
            database: 'app_dev',
          }),
        },
      }),
    ]);
  });

  test('deletes a backup from history', async ({ page, mock, app }) => {
    await mock.reset('default');
    const backups = new BackupsPage(page);
    await app.goto('backups');

    await backups.deleteButton('prod_api_db').click();

    await expect(backups.row('prod_api_db')).toHaveCount(0);
    expect(await mock.calls(CMD.BACKUP_DELETE)).toEqual([
      expect.objectContaining({ args: { id: 'bk-123456' } }),
    ]);
  });

  test('keeps the backup when the delete confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    const backups = new BackupsPage(page);
    await app.goto('backups');
    await mock.failNext(CMD.BACKUP_DELETE, { kind: 'cancelled', message: 'dismissed' });

    await backups.deleteButton('prod_api_db').click();

    await expect.poll(() => mock.calls(CMD.BACKUP_DELETE)).toHaveLength(1);
    await expect(backups.row('prod_api_db')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and lists nothing new when the dump fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/pg_dump: connection refused/);
    await mock.reset('default');
    const backups = new BackupsPage(page);
    await app.goto('backups');
    await mock.failNext(CMD.BACKUP_CREATE_DB, {
      kind: 'shell',
      message: 'pg_dump: connection refused',
    });

    await backups.createDatabaseBackup('app_dev');

    await expect(
      app
        .toast()
        .withText(/pg_dump: connection refused/)
        .first(),
    ).toBeVisible();
    await expect(backups.row('app_dev')).toHaveCount(0);
  });
});
