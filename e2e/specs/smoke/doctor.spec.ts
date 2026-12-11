import { test, expect } from '../../fixtures/test';

test.describe('Smoke › doctor', () => {
  test('renders doctor scan and displays findings @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('doctor');
    await expect(page.getByRole('heading', { name: /Health check/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Check my Mac$/i }).click();
    await expect(page.getByText(/Disk Space Healthy|Homebrew Healthy/i).first()).toBeVisible();
  });
});
