import { test, expect } from '../../fixtures/test';
import { PackagesPage } from '../../pages/PackagesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Packages › feature suite', () => {
  test('renders installed packages and filters by search', async ({ page, mock, app }) => {
    await mock.reset('default');
    const packages = new PackagesPage(page);
    await app.goto('packages');
    await packages.expectLoaded();

    await expect(page.getByText('node@22').first()).toBeVisible();
    await packages.searchBox().fill('redis');
    await expect(page.getByText('redis').first()).toBeVisible();
    await expect(page.getByText('node@22')).toHaveCount(0);
  });

  test('renders empty state when no packages are installed', async ({ page, mock, app }) => {
    await mock.reset('empty');
    const packages = new PackagesPage(page);
    await app.goto('packages');
    await packages.expectLoaded();

    await expect(page.getByText(/0 installed/i).first()).toBeVisible();
  });

  test('shows loading then content when list_packages is delayed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.LIST_PACKAGES, 1500);
    await app.goto('packages');

    await expect(page.getByRole('heading', { name: /Packages/i }).first()).toBeVisible();
    await expect(page.getByText('node@22').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when list_packages fails', async ({
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/brew list failed/i);
    await mock.reset('default');
    await app.goto('settings');
    await mock.failNext(CMD.LIST_PACKAGES, { kind: 'io', message: 'brew list failed' }, 2);
    await app.goto('packages');

    await expect(
      app
        .toast()
        .withText(/brew list failed/i)
        .first(),
    ).toBeVisible();
  });

  test('filters 5,000 packages responsively in large scenario', async ({ page, mock, app }) => {
    await mock.reset('large');
    const packages = new PackagesPage(page);
    await app.goto('packages');
    await packages.expectLoaded();

    await packages.searchBox().fill('pkg-4999');
    await expect(page.getByText('pkg-4999').first()).toBeVisible();
  });
});
