import { test, expect } from '../../fixtures/test';

test.describe('Smoke › docker', () => {
  test('renders local docker containers @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('docker');
    await expect(page.getByRole('heading', { name: /Containers|Docker/i }).first()).toBeVisible();
    await expect(page.getByText(/stackroost-db/i).first()).toBeVisible();
  });
});
