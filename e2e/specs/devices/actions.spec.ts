import { test, expect } from '../../fixtures/test';
import { DevicesPage } from '../../pages/DevicesPage';
import { CMD } from '@/shared/tauri/commands';

const IPAD = 'iPad Pro 13-inch (M4)';
const IPHONE = 'iPhone 16 Pro';

test.describe('Devices › simulator actions', () => {
  test('boots a shut-down simulator', async ({ page, mock, app }) => {
    await mock.reset('default');
    const devices = new DevicesPage(page);
    await app.goto('devices');

    await devices.action(IPAD, 'Boot').click();

    await expect(devices.action(IPAD, 'Shutdown')).toBeVisible();
    expect(await mock.calls(CMD.DEVICES_CONTROL_IOS)).toEqual([
      expect.objectContaining({
        args: { udid: 'F5C82A11-D14C-4E23-92AB-872BCF1A5B34', action: 'boot' },
      }),
    ]);
  });

  test('erases simulator data only for the chosen device', async ({ page, mock, app }) => {
    await mock.reset('default');
    const devices = new DevicesPage(page);
    await app.goto('devices');

    await devices.action(IPHONE, 'Erase Simulator Data').click();

    await expect
      .poll(() => mock.calls(CMD.DEVICES_CONTROL_IOS))
      .toEqual([
        expect.objectContaining({
          args: { udid: 'E3B94D99-A05E-4B02-86FD-311DFA3C9A12', action: 'erase' },
        }),
      ]);
  });

  test('stays silent when the erase confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    const devices = new DevicesPage(page);
    await app.goto('devices');
    await mock.failNext(CMD.DEVICES_CONTROL_IOS, { kind: 'cancelled', message: 'dismissed' });

    await devices.action(IPHONE, 'Erase Simulator Data').click();

    await expect.poll(() => mock.calls(CMD.DEVICES_CONTROL_IOS)).toHaveLength(1);
    await expect(devices.action(IPHONE, 'Shutdown')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps the device shut down when boot fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/simctl timed out/);
    await mock.reset('default');
    const devices = new DevicesPage(page);
    await app.goto('devices');
    await mock.failNext(CMD.DEVICES_CONTROL_IOS, { kind: 'timeout', message: 'simctl timed out' });

    await devices.action(IPAD, 'Boot').click();

    await expect(
      app
        .toast()
        .withText(/simctl timed out/)
        .first(),
    ).toBeVisible();
    await expect(devices.action(IPAD, 'Boot')).toBeVisible();
  });
});
