import { test, expect } from '../../fixtures/test';
import { PortsPage } from '../../pages/PortsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Ports › feature suite', () => {
  test('kills a listening process and removes it from the table', async ({ page, mock, app }) => {
    await mock.reset('default');
    const ports = new PortsPage(page);
    await app.goto('ports');
    await ports.expectLoaded();

    await expect(page.getByText('3000').first()).toBeVisible();
    await ports.kill('node');

    await expect(page.getByText('3000')).toHaveCount(0);
    expect(await mock.calls(CMD.KILL_PROCESS)).toEqual([
      expect.objectContaining({ args: expect.objectContaining({ pid: 14210 }) }),
    ]);
  });

  test('renders empty state when no ports are listening', async ({ page, mock, app }) => {
    await mock.reset('empty');
    const ports = new PortsPage(page);
    await app.goto('ports');
    await ports.expectLoaded();

    await expect(page.getByText(/0 listening ports/i).first()).toBeVisible();
  });

  test('shows loading then content when list_ports is delayed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.LIST_PORTS, 1500);
    await app.goto('ports');

    await expect(page.getByRole('heading', { name: /Ports/i }).first()).toBeVisible();
    await expect(page.getByText('5432').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when list_ports fails', async ({
    mock,
    app,
    page,
    consoleGuard,
  }) => {
    consoleGuard.allow(/lsof failed/i);
    await mock.reset('default');
    const ports = new PortsPage(page);
    await app.goto('ports');
    await ports.expectLoaded();
    await mock.failNext(CMD.LIST_PORTS, { kind: 'io', message: 'lsof failed' }, 2);
    await page.getByRole('button', { name: 'Refresh' }).click();

    await expect(
      app
        .toast()
        .withText(/lsof failed/i)
        .first(),
    ).toBeVisible();
  });

  test('leaves process alive and shows no toast on cancelled kill', async ({ mock, app, page }) => {
    await mock.reset('default');
    const ports = new PortsPage(page);
    await app.goto('ports');
    await ports.expectLoaded();
    await mock.failNext(CMD.KILL_PROCESS, { kind: 'cancelled', message: 'dismissed' });

    await ports.kill('node');

    await expect(page.getByText('3000').first()).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('filters 2,000 ports responsively in large scenario', async ({ page, mock, app }) => {
    await mock.reset('large');
    const ports = new PortsPage(page);
    await app.goto('ports');
    await ports.expectLoaded();

    await ports.searchBox().fill('4999');
    await expect(page.getByText('4999').first()).toBeVisible();
  });
});
