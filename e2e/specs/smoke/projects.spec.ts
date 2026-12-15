import { test, expect } from '../../fixtures/test';

test.describe('Smoke › projects', () => {
  test('renders discovered projects @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('projects');
    await expect(page.getByRole('heading', { name: /Projects/i }).first()).toBeVisible();
    await expect(page.getByText(/Stackroost/i).first()).toBeVisible();
  });
});
