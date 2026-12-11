import { test, expect } from '../../fixtures/test';

test.describe('Smoke › domains', () => {
  test('renders domains & uptime monitors @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('domains');
    await expect(page.getByRole('heading', { name: /Domains/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Uptime Monitors/i }).click();
    await expect(page.getByText(/Stackroost Production|stackroost\.dev/i).first()).toBeVisible();
  });
});
