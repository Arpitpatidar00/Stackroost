import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { DatabasesPage } from '../../pages/DatabasesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Databases › feature suite', () => {
  test('renders database connections and discovered services', async ({ page, mock, app }) => {
    await mock.reset('default');
    const databases = new DatabasesPage(page);
    await app.goto('databases');
    await databases.expectLoaded();

    await expect(page.getByText(/Local Dev Postgres/i).first()).toBeVisible();
  });

  test('renders empty state when no connections exist', async ({ page, mock, app }) => {
    await mock.reset('empty');
    const databases = new DatabasesPage(page);
    await app.goto('databases');
    await databases.expectLoaded();

    await expect(page.getByText(/Local Dev Postgres/i)).toHaveCount(0);
  });

  test('shows loading then content when db_list_connections is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.DB_LIST_CONNECTIONS, 1500);
    await app.goto('databases');

    await expect(page.getByRole('heading', { name: /Databases/i }).first()).toBeVisible();
    await expect(page.getByText(/Local Dev Postgres/i).first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when db_list_connections fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/db_list_connections unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.DB_LIST_CONNECTIONS,
      { kind: 'io', message: 'db_list_connections unavailable' },
      2,
    );
    await app.goto('databases');

    await expect(
      app
        .toast()
        .withText(/db_list_connections unavailable/)
        .first(),
    ).toBeVisible();
  });
});
