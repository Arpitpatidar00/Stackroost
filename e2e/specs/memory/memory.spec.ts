import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { MemoryPage } from '../../pages/MemoryPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Memory › feature suite', () => {
  test('renders memory pressure and top apps', async ({ page, mock, app }) => {
    await mock.reset('default');
    const memory = new MemoryPage(page);
    await app.goto('memory');
    await memory.expectLoaded();

    await expect(page.getByText(/Google Chrome/i).first()).toBeVisible();
    await expect(page.getByText(/Normal/i).first()).toBeVisible();
  });

  test('shows loading then content when maclean_memory is delayed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.MACLEAN_MEMORY, 1500);
    await app.goto('memory');

    await expect(page.getByRole('heading', { name: /Memory/i }).first()).toBeVisible();
    await expect(page.getByText(/Google Chrome/i).first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when maclean_memory fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Simulated error/i);
    await mock.initScenario('errors');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('memory');

    await expect(
      app
        .toast()
        .withText(/Simulated error/i)
        .first(),
    ).toBeVisible();
  });
});
