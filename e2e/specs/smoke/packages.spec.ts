import { test, expect } from '../../fixtures/test';

test.describe('Smoke › packages', () => {
  test('renders packages list with seeded content @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('packages');
    await expect(page.getByRole('heading', { name: /Packages/i }).first()).toBeVisible();
    await expect(page.getByText(/node@22/i).first()).toBeVisible();
  });
});
