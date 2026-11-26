import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { EnergyPage } from '../../pages/EnergyPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Energy › feature suite', () => {
  test('renders energy impact processes and filters by search', async ({ page, mock, app }) => {
    await mock.reset('default');
    const energy = new EnergyPage(page);
    await app.goto('energy');
    await energy.expectLoaded();

    await expect(page.getByText('node').first()).toBeVisible();
    await energy.searchBox().fill('postgres');
    await expect(page.getByText('postgres').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause node' })).toHaveCount(0);
  });

  test('renders empty state when no processes are sampled', async ({ page, mock, app }) => {
    await mock.reset('empty');
    const energy = new EnergyPage(page);
    await app.goto('energy');
    await energy.expectLoaded();

    await expect(page.getByRole('button', { name: /Pause/i })).toHaveCount(0);
  });

  test('shows loading then content when maclean_energy_sample is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.MACLEAN_ENERGY_SAMPLE, 1500);
    await app.goto('energy');

    await expect(page.getByRole('heading', { name: /Energy/i }).first()).toBeVisible();
    await expect(page.getByText('node').first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when maclean_energy_sample fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Simulated error/i);
    await mock.initScenario('errors');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('energy');

    await expect(
      app
        .toast()
        .withText(/Simulated error/i)
        .first(),
    ).toBeVisible();
  });
});
