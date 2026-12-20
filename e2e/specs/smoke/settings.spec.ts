import { test, expect } from '../../fixtures/test';

test.describe('Smoke › settings', () => {
  test('renders settings view @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('settings');
    await expect(page.getByRole('heading', { name: /Settings/i }).first()).toBeVisible();
  });
});
