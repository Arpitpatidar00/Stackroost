import { test, expect } from '../../fixtures/test';
import { ServicesPage } from '../../pages/ServicesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Services › stop', () => {
  test('stops a running service and shows it as stopped @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();

    await services.stop('redis');

    await expect(
      services
        .card('redis')
        .getByText(/stopped/i)
        .first(),
    ).toBeVisible();
    expect(await mock.calls(CMD.STOP_SERVICE)).toEqual([
      expect.objectContaining({ args: expect.objectContaining({ name: 'redis' }) }),
    ]);
  });

  test('leaves the service running and shows no toast when the confirm is dismissed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();
    await mock.failNext(CMD.STOP_SERVICE, { kind: 'cancelled', message: 'dismissed' });

    await services.stop('redis');

    await expect(
      services
        .card('redis')
        .getByText(/running/i)
        .first(),
    ).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });
});
