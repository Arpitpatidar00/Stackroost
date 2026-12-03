import { test, expect } from '../../fixtures/test';

test.describe('Smoke › services', () => {
  test('renders services list with seeded content @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('services');
    await expect(page.getByRole('heading', { name: /Services/i }).first()).toBeVisible();
    await expect(page.getByText(/redis/i).first()).toBeVisible();
  });
});
