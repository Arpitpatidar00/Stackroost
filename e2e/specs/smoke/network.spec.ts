import { test, expect } from '../../fixtures/test';

test.describe('Smoke › network', () => {
  test('renders network interfaces and bandwidth @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('network');
    await expect(page.getByRole('heading', { name: /Network/i }).first()).toBeVisible();
    await expect(page.getByText(/en0|192\.168\.1\.150/i).first()).toBeVisible();
  });
});
