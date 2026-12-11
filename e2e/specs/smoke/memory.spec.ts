import { test, expect } from '../../fixtures/test';

test.describe('Smoke › memory', () => {
  test('renders memory pressure and top apps @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('memory');
    await expect(page.getByRole('heading', { name: /Memory/i }).first()).toBeVisible();
    await expect(page.getByText(/Google Chrome|Normal/i).first()).toBeVisible();
  });
});
