import { test, expect } from '../../fixtures/test';

test.describe('Smoke › devices', () => {
  test('renders iOS simulators and Android AVDs @smoke', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('devices');
    await expect(page.getByRole('heading', { name: /Simulators|Devices/i }).first()).toBeVisible();
    await expect(page.getByText(/iPhone 16 Pro|Pixel_8_API_34/i).first()).toBeVisible();
  });
});
