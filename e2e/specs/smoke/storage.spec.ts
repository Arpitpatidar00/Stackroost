import { test, expect } from '../../fixtures/test';

test.describe('Smoke › storage', () => {
  test('renders storage breakdown with seeded content @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('storage');
    await expect(page.getByRole('heading', { name: /Storage/i }).first()).toBeVisible();
    await expect(page.getByText(/npm cache|Preboot|Mac Clean|Projects/i).first()).toBeVisible();
  });
});
