import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Projects › running dev server', () => {
  test('stops the running process', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('projects');
    const running = page.getByRole('listitem').filter({ hasText: 'Running on localhost:3000' });
    await expect(running).toBeVisible();

    await running.getByRole('button', { name: 'Stop' }).click();

    await expect(running).toHaveCount(0);
    expect(await mock.calls(CMD.PROJECTS_STOP_PROCESS)).toEqual([
      expect.objectContaining({ args: expect.objectContaining({ pid: 4242 }) }),
    ]);
  });

  test('keeps it running when the stop confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('projects');
    await mock.failNext(CMD.PROJECTS_STOP_PROCESS, { kind: 'cancelled', message: 'dismissed' });
    const running = page.getByRole('listitem').filter({ hasText: 'Running on localhost:3000' });

    await running.getByRole('button', { name: 'Stop' }).click();

    await expect.poll(() => mock.calls(CMD.PROJECTS_STOP_PROCESS)).toHaveLength(1);
    await expect(running).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps running when stopping it fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/process not responding/);
    await mock.reset('default');
    await app.goto('projects');
    await mock.failNext(CMD.PROJECTS_STOP_PROCESS, {
      kind: 'io',
      message: 'process not responding',
    });
    const running = page.getByRole('listitem').filter({ hasText: 'Running on localhost:3000' });

    await running.getByRole('button', { name: 'Stop' }).click();

    await expect(
      app
        .toast()
        .withText(/process not responding/)
        .first(),
    ).toBeVisible();
    await expect(running).toBeVisible();
  });
});
