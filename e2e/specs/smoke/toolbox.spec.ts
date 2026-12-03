import { test, expect } from '../../fixtures/test';

test.describe('Smoke › toolbox', () => {
  test('renders dev toolbox tools @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('toolbox');
    await expect(page.getByRole('heading', { name: /Dev Toolbox|Toolbox/i }).first()).toBeVisible();
  });
});
