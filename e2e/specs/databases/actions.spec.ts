import { test, expect } from '../../fixtures/test';
import { DatabasesPage } from '../../pages/DatabasesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Databases › connection actions', () => {
  test('removes a saved connection', async ({ page, mock, app }) => {
    await mock.reset('default');
    const db = new DatabasesPage(page);
    await app.goto('databases');
    await db.openList();

    await db.removeConnection('Local Dev Postgres');

    await expect(db.connection('Local Dev Postgres')).toHaveCount(0);
    expect(await mock.calls(CMD.DB_REMOVE_CONNECTION)).toEqual([
      expect.objectContaining({ args: { id: 'local-postgres' } }),
    ]);
  });

  test('keeps the connection when the remove confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    const db = new DatabasesPage(page);
    await app.goto('databases');
    await db.openList();
    await mock.failNext(CMD.DB_REMOVE_CONNECTION, { kind: 'cancelled', message: 'dismissed' });

    await db.removeConnection('Local Dev Postgres');

    await expect.poll(() => mock.calls(CMD.DB_REMOVE_CONNECTION)).toHaveLength(1);
    await expect(db.connection('Local Dev Postgres')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps the connection when removing it fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/vault locked/);
    await mock.reset('default');
    const db = new DatabasesPage(page);
    await app.goto('databases');
    await db.openList();
    await mock.failNext(CMD.DB_REMOVE_CONNECTION, { kind: 'io', message: 'vault locked' });

    await db.removeConnection('Local Dev Postgres');

    await expect(
      app
        .toast()
        .withText(/vault locked/)
        .first(),
    ).toBeVisible();
    await expect(db.connection('Local Dev Postgres')).toBeVisible();
  });
});
