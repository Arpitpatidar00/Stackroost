import { test, expect } from '../../fixtures/test';

test.describe('Smoke › archiver', () => {
  test('renders Claude Chats projects @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('archiver');
    await expect(page.getByRole('heading', { name: /Claude Chats/i }).first()).toBeVisible();
    await expect(page.getByText(/Stackroost/i).first()).toBeVisible();
  });
});
