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

    await expect(page.getByRole('region', { name: 'Privacy' })).toBeVisible();
    const diagnostics = page.getByRole('region', { name: 'Diagnostics' });
    await diagnostics.getByRole('button', { name: 'Copy diagnostics' }).click();

    await expect.poll(() => mock.calls(CMD.DIAG_REPORT)).toHaveLength(1);
  });
});
