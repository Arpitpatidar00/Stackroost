import { test, expect } from '../../fixtures/test';
import { DockerPage } from '../../pages/DockerPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Docker › container actions', () => {
  test('stops a running container and offers to start it', async ({ page, mock, app }) => {
    await mock.reset('default');
    const docker = new DockerPage(page);
    await app.goto('docker');

    await docker.action('stackroost-db', 'Stop').click();

    await expect(docker.action('stackroost-db', 'Start')).toBeVisible();
    await expect(docker.row('stackroost-db')).toContainText(/Exited/);
    expect(await mock.calls(CMD.DOCKER_CONTAINER_ACTION)).toEqual([
      expect.objectContaining({ args: { name: 'stackroost-db', action: 'stop' } }),
    ]);
  });

  test('removes a stopped container from the list', async ({ page, mock, app }) => {
    await mock.reset('default');
    const docker = new DockerPage(page);
    await app.goto('docker');

    await docker.action('monitoring-prometheus', 'Remove').click();

    await expect(docker.row('monitoring-prometheus')).toHaveCount(0);
    await expect(docker.row('stackroost-db')).toBeVisible();
    expect(await mock.calls(CMD.DOCKER_CONTAINER_ACTION)).toEqual([
      expect.objectContaining({ args: { name: 'monitoring-prometheus', action: 'remove' } }),
    ]);
  });

  test('keeps the container when the remove confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    const docker = new DockerPage(page);
    await app.goto('docker');
    await mock.failNext(CMD.DOCKER_CONTAINER_ACTION, { kind: 'cancelled', message: 'dismissed' });

    await docker.action('monitoring-prometheus', 'Remove').click();

    await expect.poll(() => mock.calls(CMD.DOCKER_CONTAINER_ACTION)).toHaveLength(1);
    await expect(docker.row('monitoring-prometheus')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and leaves the container running when stop fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/daemon not responding/);
    await mock.reset('default');
    const docker = new DockerPage(page);
    await app.goto('docker');
    await mock.failNext(CMD.DOCKER_CONTAINER_ACTION, {
      kind: 'shell',
      message: 'daemon not responding',
    });

    await docker.action('stackroost-db', 'Stop').click();

    await expect(
      app
        .toast()
        .withText(/daemon not responding/)
        .first(),
    ).toBeVisible();
    await expect(docker.action('stackroost-db', 'Stop')).toBeVisible();
  });
});
