import { test, expect } from '../../fixtures/test';

test.describe('Smoke › home', () => {
  test('renders home overview with seeded content @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('home');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByText(/postgresql|redis|Stackroost/i).first()).toBeVisible();
  });
});
