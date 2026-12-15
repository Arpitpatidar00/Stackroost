import { test, expect } from '../../fixtures/test';

test.describe('Smoke › servers', () => {
  test('renders remote servers with seeded hosts @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('servers');
    await expect(page.getByRole('heading', { name: /Servers/i }).first()).toBeVisible();
    await expect(page.getByText(/Production API Gateway|api-prod/i).first()).toBeVisible();
  });
});
