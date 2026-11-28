import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { DockerPage } from '../../pages/DockerPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Docker › feature suite', () => {
  test('renders local containers and runtime status', async ({ page, mock, app }) => {
    await mock.reset('default');
    const docker = new DockerPage(page);
    await app.goto('docker');
    await docker.expectLoaded();

    await expect(page.getByText('stackroost-db').first()).toBeVisible();
  });

  test('renders empty/stopped runtime state when docker is not running', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('empty');
    const docker = new DockerPage(page);
    await app.goto('docker');
    await docker.expectLoaded();

    await expect(page.getByText('stackroost-db')).toHaveCount(0);
  });

  test('shows loading then content when docker_list_containers is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.DOCKER_LIST_CONTAINERS, 1500);
    await app.goto('docker');

    await expect(page.getByRole('heading', { name: /Containers|Docker/i }).first()).toBeVisible();
    await expect(page.getByText('stackroost-db').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when docker_list_containers fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/docker_list_containers unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.DOCKER_LIST_CONTAINERS,
      { kind: 'io', message: 'docker_list_containers unavailable' },
      2,
    );
    await app.goto('docker');

    await expect(
      app
        .toast()
        .withText(/docker_list_containers unavailable/)
        .first(),
    ).toBeVisible();
  });
});
