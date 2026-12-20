import { test, expect } from '../../fixtures/test';
import { StoragePage } from '../../pages/StoragePage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Storage › feature suite', () => {
  test('renders storage breakdown and cleanable items', async ({ page, mock, app }) => {
    await mock.reset('default');
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();

    await expect(page.getByText(/npm cache|Preboot|Projects/i).first()).toBeVisible();
  });

  test('shows ConsentGate when library_scan consent is revoked and grants on click', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await mock.set('consent', [
      {
        source: 'library_scan',
        name: '~/Library Developer Caches',
        granted: false,
        grantedAtEpoch: null,
      },
    ]);
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();

    const allowBtn = page.getByRole('button', { name: /Allow|Grant/i }).first();
    await expect(allowBtn).toBeVisible();
    await allowBtn.click();

    expect(await mock.calls(CMD.CONSENT_SET)).toEqual([
      expect.objectContaining({
        args: expect.objectContaining({ source: 'library_scan', granted: true }),
      }),
    ]);
  });

  test('shows loading then content when maclean_scan is delayed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('home');
    await mock.delay(CMD.MACLEAN_SCAN, 1500);
    await app.goto('storage');

    await expect(page.getByRole('heading', { name: /Storage/i }).first()).toBeVisible();
    await expect(page.getByText(/Macintosh HD/i).first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when maclean_scan fails', async ({
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/disk scan failed/i);
    await mock.reset('default');
    await app.goto('home');
    await mock.failNext(CMD.MACLEAN_SCAN, { kind: 'io', message: 'disk scan failed' }, 2);
    await app.goto('storage');

    await expect(
      app
        .toast()
        .withText(/disk scan failed/i)
        .first(),
    ).toBeVisible();
  });
});
