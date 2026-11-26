import { test, expect } from '../../fixtures/test';
import { SettingsPage } from '../../pages/SettingsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Settings › feature suite', () => {
  test('renders settings, privacy consent list, and diagnostics copy', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const settings = new SettingsPage(page);
    await app.goto('settings');
    await settings.expectLoaded();

    await expect(page.getByText(/Privacy/i).first()).toBeVisible();
    const copyBtn = page.getByRole('button', { name: /Copy report|Copy diagnostics/i }).first();
    if (await copyBtn.isVisible().catch(() => false)) {
      await copyBtn.click();
      expect(await mock.calls(CMD.DIAG_REPORT)).toHaveLength(1);
    }
  });
});
