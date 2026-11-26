import { test, expect } from '../../fixtures/test';

test.describe('Smoke › energy', () => {
  test('renders energy impact processes @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('energy');
    await expect(page.getByRole('heading', { name: /Energy/i }).first()).toBeVisible();
    await expect(page.getByText(/node|Battery/i).first()).toBeVisible();
  });
});
