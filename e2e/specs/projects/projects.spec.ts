import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { ProjectsPage } from '../../pages/ProjectsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Projects › feature suite', () => {
  test('renders discovered projects', async ({ page, mock, app }) => {
    await mock.reset('default');
    const projects = new ProjectsPage(page);
    await app.goto('projects');
    await projects.expectLoaded();

    await expect(page.getByText('Stackroost').first()).toBeVisible();
  });

  test('renders empty state when no projects are discovered', async ({ page, mock }) => {
    await mock.initScenario('empty');
    const app = new AppShell(page);
    await app.expectLoaded();
    const projects = new ProjectsPage(page);
    await app.goto('projects');
    await projects.expectLoaded();

    await expect(page.getByText('~/Developer/Stackroost')).toHaveCount(0);
  });

  test('shows loading then content when projects_discover is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.PROJECTS_DISCOVER, 1500);
    await app.goto('projects');

    await expect(page.getByRole('heading', { name: /Projects/i }).first()).toBeVisible();
    await expect(page.getByText('Stackroost').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when projects_discover fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/projects_discover unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.PROJECTS_DISCOVER,
      { kind: 'io', message: 'projects_discover unavailable' },
      2,
    );
    await app.goto('projects');

    await expect(
      app
        .toast()
        .withText(/projects_discover unavailable/)
        .first(),
    ).toBeVisible();
  });
});
