import { test, expect } from '../../fixtures/test';

test.describe('Smoke › secrets', () => {
  test('renders secrets scanner view @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('secrets');
    await expect(page.getByRole('heading', { name: /Secrets/i }).first()).toBeVisible();
  });
});
