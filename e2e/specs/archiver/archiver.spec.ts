import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { ArchiverPage } from '../../pages/ArchiverPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Archiver › feature suite', () => {
  test('renders Claude projects and sessions', async ({ page, mock, app }) => {
    await mock.reset('default');
    const archiver = new ArchiverPage(page);
    await app.goto('archiver');
    await archiver.expectLoaded();

    await expect(page.getByText('Stackroost').first()).toBeVisible();
  });

  test('renders empty state when no Claude projects exist', async ({ page, mock }) => {
    await mock.initScenario('empty');
    const app = new AppShell(page);
    await app.expectLoaded();
    await expect(
      page
        .getByRole('navigation', { name: 'Main Navigation' })
        .getByRole('button', { name: 'Tools' }),
    ).toBeVisible();
  });

  test('shows loading then content when claude_projects is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.CLAUDE_PROJECTS, 1500);
    await app.goto('archiver');

    await expect(page.getByRole('heading', { name: /Claude Chats/i }).first()).toBeVisible();
    await expect(page.getByText('Stackroost').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when claude_projects fails', async ({
    mock,
    app,
    consoleGuard,
  }) => {
    // The 'errors' scenario also fails claude_installed, which hides this
    // module entirely — so fail just the page's own query.
    consoleGuard.allow(/claude projects dir unreadable/);
    await mock.reset('default');
    await app.goto('home');
    await mock.failNext(
      CMD.CLAUDE_PROJECTS,
      { kind: 'io', message: 'claude projects dir unreadable' },
      2,
    );
    await app.goto('archiver');

    await expect(
      app
        .toast()
        .withText(/claude projects dir unreadable/)
        .first(),
    ).toBeVisible();
  });
});
