import { test, expect } from '../../fixtures/test';

test.describe('Smoke › databases', () => {
  test('renders database connections @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('databases');
    await expect(page.getByRole('heading', { name: /Databases/i }).first()).toBeVisible();
    await expect(page.getByText(/Local Dev Postgres/i).first()).toBeVisible();
  });
});
