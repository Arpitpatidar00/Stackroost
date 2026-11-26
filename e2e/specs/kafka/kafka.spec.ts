import { test, expect } from '../../fixtures/test';
import { AppShell } from '../../pages/AppShell';
import { KafkaPage } from '../../pages/KafkaPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Kafka › feature suite', () => {
  test('renders kafka clusters', async ({ page, mock, app }) => {
    await mock.reset('default');
    const kafka = new KafkaPage(page);
    await app.goto('kafka');
    await kafka.expectLoaded();

    await expect(page.getByText(/Local/i).first()).toBeVisible();
  });

  test('renders empty state when no kafka clusters exist', async ({ page, mock }) => {
    await mock.initScenario('empty');
    const app = new AppShell(page);
    await app.expectLoaded();
    const kafka = new KafkaPage(page);
    await app.goto('kafka');
    await kafka.expectLoaded();

    await expect(page.getByText(/Explore a Kafka cluster/i)).toBeVisible();
  });

  test('shows loading then content when kafka_list_clusters is delayed', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('settings');
    await mock.delay(CMD.KAFKA_LIST_CLUSTERS, 1500);
    await app.goto('kafka');

    await expect(page.getByRole('heading', { name: /Kafka/i }).first()).toBeVisible();
    await expect(page.getByText(/Local/i).first()).toBeVisible({ timeout: 10_000 });
  });

  test('surfaces query error toast when kafka_list_clusters fails', async ({
    page,
    mock,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Simulated error/i);
    await mock.initScenario('errors');
    const app = new AppShell(page);
    await app.expectLoaded();
    await app.goto('kafka');

    await expect(
      app
        .toast()
        .withText(/Simulated error/i)
        .first(),
    ).toBeVisible();
  });
});
