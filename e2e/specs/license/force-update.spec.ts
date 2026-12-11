import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Forced update', () => {
  test('a build below the minimum shows only the update screen', async ({
    page,
    mock,
    app: _loaded,
  }) => {
    // The policy is read once at launch: boot the app already outdated, as a real install would.
    await mock.initScenario('outdated');
    await page.reload();

    const screen = page.getByRole('alertdialog', { name: 'Update required' });
    await expect(screen).toBeVisible();
    await expect(screen).toContainText('You have 0.2.0 · 0.3.0 or later is required');
    // The app behind it is not rendered at all.
    await expect(page.getByRole('navigation')).toHaveCount(0);

    await screen.getByRole('button', { name: 'Update to 0.3.1' }).click();
    await expect.poll(() => mock.calls(CMD.APP_INSTALL_UPDATE)).toHaveLength(1);

    await screen.getByRole('button', { name: 'Download from the website' }).click();
    await expect
      .poll(() => mock.calls(CMD.LICENSE_OPEN_WEBSITE))
      .toEqual([expect.objectContaining({ args: { page: 'download' } })]);
  });

  test('a supported build never sees it', async ({ page, mock, app }) => {
    await app.goto('settings');
    await expect(page.getByRole('navigation').first()).toBeVisible();
    await expect(page.getByRole('alertdialog', { name: 'Update required' })).toHaveCount(0);
    await expect.poll(() => mock.calls(CMD.APP_VERSION_POLICY)).not.toHaveLength(0);
  });
});
