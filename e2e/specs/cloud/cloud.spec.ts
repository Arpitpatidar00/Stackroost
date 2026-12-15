import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { CloudPage } from '../../pages/CloudPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Cloud › feature suite', () => {
  test('renders AWS profiles and resources', async ({ page, mock, app }) => {
    await mock.reset('default');
    const cloud = new CloudPage(page);
    await app.goto('cloud');
    await cloud.expectLoaded();

    await expect(page.getByText(/default|production|EC2/i).first()).toBeVisible();
  });

  test('shows ConsentGate when aws_config consent is revoked', async ({ page, mock, app }) => {
    await mock.reset('default');
    await mock.set('consent', [
      { source: 'aws_config', name: '~/.aws (Cloud AWS)', granted: false, grantedAtEpoch: null },
    ]);
    const cloud = new CloudPage(page);
    await app.goto('cloud');
    await cloud.expectLoaded();

    const allowBtn = page.getByRole('button', { name: /Allow|Grant/i }).first();
    await expect(allowBtn).toBeVisible();
    await allowBtn.click();

    expect(await mock.calls(CMD.CONSENT_SET)).toEqual([
      expect.objectContaining({
        args: expect.objectContaining({ source: 'aws_config', granted: true }),
      }),
    ]);
  });

  test('surfaces query error toast when aws_list_profiles fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/aws_list_profiles unavailable/);
    // Fail only this page's query (twice: React Query retries once), so the
    // toast can't come from some other failing query. Start on the offline
    // Toolbox: Home also polls several of these queries.
    await mock.initScenario('default');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('toolbox');
    await mock.failNext(
      CMD.AWS_LIST_PROFILES,
      { kind: 'io', message: 'aws_list_profiles unavailable' },
      2,
    );
    await app.goto('cloud');

    await expect(
      app
        .toast()
        .withText(/aws_list_profiles unavailable/)
        .first(),
    ).toBeVisible();
  });
});
