import { test, expect } from '../../fixtures/test';

test.describe('Smoke › cloud', () => {
  test('renders AWS cloud resources @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('cloud');
    await expect(page.getByRole('heading', { name: /Cloud/i }).first()).toBeVisible();
  });
});
