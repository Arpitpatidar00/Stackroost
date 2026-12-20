import { test, expect } from '../../fixtures/test';
import { KafkaPage } from '../../pages/KafkaPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Kafka › cluster actions', () => {
  test('removes a saved cluster', async ({ page, mock, app }) => {
    await mock.reset('default');
    const kafka = new KafkaPage(page);
    await app.goto('kafka');

    await kafka.removeButton('Local').click();

    await expect(kafka.removeButton('Local')).toHaveCount(0);
    expect(await mock.calls(CMD.KAFKA_REMOVE_CLUSTER)).toEqual([
      expect.objectContaining({ args: { id: expect.any(String) } }),
    ]);
  });

  test('keeps the cluster when the remove confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    const kafka = new KafkaPage(page);
    await app.goto('kafka');
    await mock.failNext(CMD.KAFKA_REMOVE_CLUSTER, { kind: 'cancelled', message: 'dismissed' });

    await kafka.removeButton('Local').click();

    await expect.poll(() => mock.calls(CMD.KAFKA_REMOVE_CLUSTER)).toHaveLength(1);
    await expect(kafka.removeButton('Local')).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps the cluster when removing it fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/config store busy/);
    await mock.reset('default');
    const kafka = new KafkaPage(page);
    await app.goto('kafka');
    await mock.failNext(CMD.KAFKA_REMOVE_CLUSTER, { kind: 'busy', message: 'config store busy' });

    await kafka.removeButton('Local').click();

    await expect(
      app
        .toast()
        .withText(/config store busy/)
        .first(),
    ).toBeVisible();
    await expect(kafka.removeButton('Local')).toBeVisible();
  });
});
