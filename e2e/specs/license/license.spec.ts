import { test, expect } from '../../fixtures/test';
import { LicensePage } from '../../pages/LicensePage';
import { CMD } from '@/shared/tauri/commands';

test.describe('License › feature suite', () => {
  test('signs in with Google from settings, without a key', async ({ page, mock, app }) => {
    await mock.reset('default'); // unactivated license
    await app.goto('settings');
    const region = page.getByRole('region', { name: 'License' });
    await region.getByRole('button', { name: 'Continue with Google' }).click();

    await expect.poll(() => mock.calls(CMD.LICENSE_CONNECT)).toHaveLength(1);
    await expect(region.getByText(/^Active\. Next check due by/)).toBeVisible();
    await expect(region.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0);
  });

  test('activates a license key from settings', async ({ page, mock, app }) => {
    await mock.reset('default'); // unactivated license
    await app.goto('settings');
    const license = new LicensePage(page);
    await license.expectLoaded();

    const region = page.getByRole('region', { name: 'License' });
    const activate = region.getByRole('button', { name: 'Activate' });
    await expect(activate).toBeDisabled();
    await region.getByRole('textbox', { name: 'License key' }).fill('SR-TEST-1234-5678');
    await activate.click();

    // commands/license.rs: license_activate(license_key) → camelCase `licenseKey`.
    await expect
      .poll(() => mock.calls(CMD.LICENSE_ACTIVATE))
      .toEqual([
        expect.objectContaining({
          args: expect.objectContaining({ licenseKey: 'SR-TEST-1234-5678' }),
        }),
      ]);
    await expect(region.getByText(/^Active\. Next check due by/)).toBeVisible();
    await expect(region.getByRole('textbox', { name: 'License key' })).toHaveCount(0);
  });
});
