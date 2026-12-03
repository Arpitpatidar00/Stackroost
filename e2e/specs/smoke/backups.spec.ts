import { test, expect } from '../../fixtures/test';

test.describe('Smoke › backups', () => {
  test('renders backups view @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('backups');
    await expect(page.getByRole('heading', { name: /Backups/i }).first()).toBeVisible();
  });
});
