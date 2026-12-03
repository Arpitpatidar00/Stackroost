import { test, expect } from '../../fixtures/test';
import { SecretsPage } from '../../pages/SecretsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Secrets › feature suite', () => {
  test('shows ConsentGate for project_env and grants consent on click', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const secrets = new SecretsPage(page);
    await app.goto('secrets');
    await secrets.expectLoaded();

    const allowBtn = page.getByRole('button', { name: /Allow|Grant/i }).first();
    await expect(allowBtn).toBeVisible();
    await allowBtn.click();

    expect(await mock.calls(CMD.CONSENT_SET)).toEqual([
      expect.objectContaining({
        args: expect.objectContaining({ source: 'project_env', granted: true }),
      }),
    ]);
  });

  test('renders secret findings once consent is granted', async ({ page, mock, app }) => {
    await mock.reset('default');
    await mock.set('consent', [
      {
        source: 'project_env',
        name: 'Project .env Files',
        granted: true,
        grantedAtEpoch: 1792435400,
      },
    ]);
    const secrets = new SecretsPage(page);
    await app.goto('secrets');
    await secrets.expectLoaded();

    await page.getByRole('button', { name: /Scan Git Projects/i }).click();
    await expect(page.getByText(/\.env\.local|AWS Access Key/i).first()).toBeVisible();
  });
});
