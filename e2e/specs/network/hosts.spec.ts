import { test, expect } from '../../fixtures/test';
import { NetworkPage } from '../../pages/NetworkPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Network › /etc/hosts editor', () => {
  test('saves the hosts file without the removed entry', async ({ page, mock, app }) => {
    await mock.reset('default');
    const network = new NetworkPage(page);
    await app.goto('network');
    await network.openHostsEditor();
    await expect(network.removeEntryButtons()).toHaveCount(3);
    await expect(network.saveButton()).toBeDisabled();

    await network.removeEntryButtons().last().click();
    await network.saveButton().click();

    await expect(network.removeEntryButtons()).toHaveCount(2);
    const [save] = await mock.calls(CMD.NETWORK_SAVE_HOSTS);
    expect((save.args as { entries: unknown[] }).entries).toHaveLength(2);
  });

  test('keeps the edit unsaved and toasts when writing /etc/hosts fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/permission denied/);
    await mock.reset('default');
    const network = new NetworkPage(page);
    await app.goto('network');
    await network.openHostsEditor();
    await mock.failNext(CMD.NETWORK_SAVE_HOSTS, { kind: 'io', message: 'permission denied' });

    await network.removeEntryButtons().last().click();
    await network.saveButton().click();

    await expect(
      app
        .toast()
        .withText(/permission denied/)
        .first(),
    ).toBeVisible();
    await expect(network.saveButton()).toBeEnabled();
  });
});
