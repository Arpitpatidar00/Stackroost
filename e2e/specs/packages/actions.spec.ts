import { test, expect } from '../../fixtures/test';
import { PackagesPage } from '../../pages/PackagesPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Packages › actions', () => {
  test('upgrades an outdated formula and clears its upgrade action', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const packages = new PackagesPage(page);
    await app.goto('packages');

    await packages.upgradeButton('redis').click();

    await expect(packages.upgradeButton('redis')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Upgrade all/ })).toHaveCount(0);
    expect(await mock.calls(CMD.UPGRADE_PACKAGE)).toEqual([
      expect.objectContaining({ args: { name: 'redis' } }),
    ]);
  });

  test('keeps the formula outdated and toasts when the upgrade fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/brew upgrade failed/);
    await mock.reset('default');
    const packages = new PackagesPage(page);
    await app.goto('packages');
    await mock.failNext(CMD.UPGRADE_PACKAGE, { kind: 'shell', message: 'brew upgrade failed' });

    await packages.upgradeButton('redis').click();

    await expect(
      app
        .toast()
        .withText(/brew upgrade failed/)
        .first(),
    ).toBeVisible();
    await expect(packages.upgradeButton('redis')).toBeVisible();
  });

  test('changes nothing and stays silent when the upgrade confirm is dismissed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const packages = new PackagesPage(page);
    await app.goto('packages');
    await mock.failNext(CMD.UPGRADE_PACKAGE, { kind: 'cancelled', message: 'dismissed' });

    await packages.upgradeButton('redis').click();

    await expect.poll(() => mock.calls(CMD.UPGRADE_PACKAGE)).toHaveLength(1);
    await expect(packages.upgradeButton('redis')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('pins a formula from its actions menu', async ({ page, mock, app }) => {
    await mock.reset('default');
    const packages = new PackagesPage(page);
    await app.goto('packages');

    await packages.pin('redis');

    await expect(page.getByRole('button', { name: 'redis formula pinned' })).toBeVisible();
    expect(await mock.calls(CMD.PACKAGE_PIN)).toEqual([
      expect.objectContaining({ args: { name: 'redis' } }),
    ]);
  });
});
