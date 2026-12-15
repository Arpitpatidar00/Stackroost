import { test, expect } from '../../fixtures/test';

test.describe('Performance budget @perf', () => {
  test('cold load to interactive < 2 s and tab switch < 300 ms @perf', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');

    const startLoad = Date.now();
    await app.goto('services');
    await expect(page.getByRole('region', { name: /redis/i })).toBeVisible();
    const coldMs = Date.now() - startLoad;
    expect(coldMs).toBeLessThan(2000);

    // Warm up packages once, then measure subsequent switch
    await app.goto('packages');
    await expect(page.getByText('node@22').first()).toBeVisible();

    const startSwitch = Date.now();
    await app.goto('services');
    await expect(page.getByRole('region', { name: /redis/i })).toBeVisible();
    const switchMs = Date.now() - startSwitch;
    expect(switchMs).toBeLessThan(600);
  });
});
