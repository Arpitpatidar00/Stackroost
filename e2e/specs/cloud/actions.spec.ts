import { test, expect } from '../../fixtures/test';
import { CloudPage } from '../../pages/CloudPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Cloud › EC2 instance actions', () => {
  test('stops a running instance with its profile and region', async ({ page, mock, app }) => {
    await mock.reset('default');
    const cloud = new CloudPage(page);
    await app.goto('cloud');

    await cloud.action('api-prod-01', 'Stop').click();

    await expect(cloud.action('api-prod-01', 'Start')).toBeVisible();
    expect(await mock.calls(CMD.AWS_INSTANCE_ACTION)).toEqual([
      expect.objectContaining({
        args: {
          profile: 'default',
          region: 'us-east-1',
          instanceId: 'i-1234567890abcdef0',
          action: 'stop',
        },
      }),
    ]);
  });

  test('keeps the instance running when the stop confirm is dismissed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const cloud = new CloudPage(page);
    await app.goto('cloud');
    await mock.failNext(CMD.AWS_INSTANCE_ACTION, { kind: 'cancelled', message: 'dismissed' });

    await cloud.action('api-prod-01', 'Stop').click();

    await expect.poll(() => mock.calls(CMD.AWS_INSTANCE_ACTION)).toHaveLength(1);
    await expect(cloud.action('api-prod-01', 'Stop')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts when starting an instance is forbidden', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/UnauthorizedOperation/);
    await mock.reset('default');
    const cloud = new CloudPage(page);
    await app.goto('cloud');
    await mock.failNext(CMD.AWS_INSTANCE_ACTION, {
      kind: 'forbidden',
      message: 'UnauthorizedOperation',
    });

    await cloud.action('worker-staging', 'Start').click();

    await expect(
      app
        .toast()
        .withText(/UnauthorizedOperation/)
        .first(),
    ).toBeVisible();
    await expect(cloud.action('worker-staging', 'Start')).toBeVisible();
  });
});
