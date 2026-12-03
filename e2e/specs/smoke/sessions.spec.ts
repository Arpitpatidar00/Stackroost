import { test, expect } from '../../fixtures/test';

test.describe('Smoke › sessions', () => {
  test('renders sessions view @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('sessions');
    await expect(page.getByRole('heading', { name: /Sessions/i }).first()).toBeVisible();
  });
});
