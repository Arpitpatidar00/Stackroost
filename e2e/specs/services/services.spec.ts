import { test, expect } from '../../fixtures/test';
import { ServicesPage } from '../../pages/ServicesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Services › feature suite', () => {
  test('starts a stopped service and shows it as running', async ({ page, mock, app }) => {
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();

    await services.start('nginx');

    await expect(
      services
        .card('nginx')
        .getByText(/running/i)
        .first(),
    ).toBeVisible();
    expect(await mock.calls(CMD.START_SERVICE)).toEqual([
      expect.objectContaining({ args: expect.objectContaining({ name: 'nginx' }) }),
    ]);
  });

  test('renders empty state when no services are installed', async ({ page, mock, app }) => {
    await mock.reset('empty');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();

    await expect(page.getByText(/Nothing is running/i).first()).toBeVisible();
  });

  test('shows loading state while list_services is delayed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('home');
    await mock.delay(CMD.LIST_SERVICES, 1500);
    await app.goto('services');

    await expect(page.getByRole('heading', { name: /Services/i }).first()).toBeVisible();
    await expect(page.getByRole('region', { name: /redis/i })).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error and recovers on retry', async ({ page, mock, app, consoleGuard }) => {
    // Only the simulated failure may reach the console; anything else still fails the test.
    consoleGuard.allow(/brew failed/i);
    await mock.reset('default');
    await app.goto('home');
    // React Query retries once (app/queryClient.ts), so fail both attempts.
    await mock.failNext(CMD.LIST_SERVICES, { kind: 'io', message: 'brew failed' }, 2);
    await app.goto('services');

    await expect(
      app
        .toast()
        .withText(/brew failed/i)
        .first(),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Refresh', exact: true }).first().click();
    await expect(page.getByRole('region', { name: /PostgreSQL/i }).first()).toBeVisible();
  });

  test('rolls back UI and shows toast when start_service fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/failed to start/i);
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();
    await mock.failNext(CMD.START_SERVICE, { kind: 'io', message: 'failed to start nginx' });

    await services.start('nginx');

    await expect(
      app
        .toast()
        .withText(/failed to start nginx/i)
        .first(),
    ).toBeVisible();
    await expect(
      services
        .card('nginx')
        .getByText(/stopped/i)
        .first(),
    ).toBeVisible();
  });

  test('stop all triggers a single aggregated toast', async ({ page, mock, app }) => {
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();

    await services.stopAll();

    await expect(app.toast().any()).toHaveCount(1);
    const stopCalls = await mock.calls(CMD.STOP_SERVICE);
    expect(stopCalls.length).toBeGreaterThanOrEqual(1);
  });

  test('filters by search query and status chips, including no-match', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();

    await services.searchBox().fill('redis');
    await expect(services.card('redis')).toBeVisible();
    await expect(services.card('nginx')).toHaveCount(0);

    await services.searchBox().fill('nonexistent-formula-xyz');
    await expect(services.card('redis')).toHaveCount(0);

    await services.searchBox().fill('');
    await services.filterBy('Stopped');
    await expect(services.card('nginx')).toBeVisible();
    await expect(services.card('redis')).toHaveCount(0);
  });

  test('persists layout toggle across reload', async ({ page, mock, app }) => {
    await mock.reset('default');
    const services = new ServicesPage(page);
    await app.goto('services');
    await services.expectLoaded();

    const listBtn = page.getByRole('button', { name: 'List', exact: true });
    await listBtn.click();
    await expect(listBtn).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Main Navigation' })).toBeVisible();
    await app.goto('services');
    await expect(page.getByRole('button', { name: 'List', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
