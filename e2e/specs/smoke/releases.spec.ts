import { test, expect } from '../../fixtures/test';

test.describe('Smoke › releases', () => {
  test('renders release config view @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('releases');
    await expect(page.getByRole('heading', { name: /Release/i }).first()).toBeVisible();
  });
});
