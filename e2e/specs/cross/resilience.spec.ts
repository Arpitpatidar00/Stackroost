import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Resilience', () => {
  test('zod contract mismatch renders error state instead of blank page', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/Malformed response|contract/i);
    await mock.reset('default');
    await app.goto('settings');
    await mock.set('dockerContainers', [{ broken: true } as never]);
    await app.goto('docker');

    await expect(page.getByRole('navigation', { name: 'Main Navigation' })).toBeVisible();
    await expect(
      app
        .toast()
        .withText(/Malformed response/i)
        .first(),
    ).toBeVisible();
  });

  test('query retries once (2 total attempts) before surfacing error', async ({
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/transient failure/i);
    await mock.reset('default');
    await app.goto('settings');
    await mock.failNext(
      CMD.DOCKER_LIST_CONTAINERS,
      { kind: 'io', message: 'transient failure' },
      2,
    );
    await app.goto('docker');

    await expect(
      app
        .toast()
        .withText(/transient failure/i)
        .first(),
    ).toBeVisible();
    const calls = await mock.calls(CMD.DOCKER_LIST_CONTAINERS);
    expect(calls.length).toBeGreaterThanOrEqual(2);
  });
});
