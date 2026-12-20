import { test, expect } from '../../fixtures/test';

test.describe('Smoke › ports', () => {
  test('renders listening ports with seeded content @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('ports');
    await expect(page.getByRole('heading', { name: /Ports/i }).first()).toBeVisible();
    await expect(page.getByText(/5432/).first()).toBeVisible();
  });
});
