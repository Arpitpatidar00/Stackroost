import { test, expect } from '../../fixtures/test';

test.describe('Smoke › kafka', () => {
  test('renders kafka clusters @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('kafka');
    await expect(page.getByRole('heading', { name: /Kafka/i }).first()).toBeVisible();
    await expect(page.getByText(/Local/i).first()).toBeVisible();
  });
});
