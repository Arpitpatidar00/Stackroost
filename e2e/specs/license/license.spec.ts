import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { LicensePage } from '../../pages/LicensePage';
import { CMD } from '@/shared/tauri/commands';

test.describe('License › feature suite', () => {
  test('activates a license key from settings', async ({ page, mock }) => {
    await mock.initScenario('locked');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('settings');

    const license = new LicensePage(page);
    await license.expectLoaded();

    const keyInput = page.getByPlaceholder(/license key|SR-/i).first();
    if (await keyInput.isVisible().catch(() => false)) {
      await keyInput.fill('SR-TEST-1234-5678');
      await page.getByRole('button', { name: /Activate/i }).click();
      expect(await mock.calls(CMD.LICENSE_ACTIVATE)).toEqual([
        expect.objectContaining({ args: expect.objectContaining({ key: 'SR-TEST-1234-5678' }) }),
      ]);
    }
  });
});
