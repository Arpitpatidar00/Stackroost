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
    test.info().annotations.push({ type: 'cold load ms', description: String(coldMs) });
    expect(coldMs).toBeLessThan(2000);

    // Warm up packages once, then measure the switch back to Services.
    await app.goto('packages');
    await expect(page.getByText('node@22').first()).toBeVisible();

    // Timed inside the page, from the tab click to the Redis card rendering:
    // that is the app's work. Timing from the test side would also count
    // Playwright's actionability checks and polling, which on CI runners
    // alone take hundreds of milliseconds and say nothing about the app.
    await page.evaluate(() => {
      const w = window as unknown as { __tabSwitchMs?: Promise<number> };
      w.__tabSwitchMs = new Promise<number>((resolve) => {
        let start = 0;
        const rendered = () =>
          [...document.querySelectorAll('section[aria-label]')].some((s) =>
            /redis/i.test(s.getAttribute('aria-label') ?? ''),
          );
        const observer = new MutationObserver(() => {
          if (start && rendered()) {
            observer.disconnect();
            resolve(performance.now() - start);
          }
        });
        document.addEventListener('click', () => (start ||= performance.now()), {
          capture: true,
          once: true,
        });
        observer.observe(document.body, { subtree: true, childList: true });
      });
    });
    // One click on the already-visible tab strip (we're in the Local hub).
    await page
      .getByRole('tablist', { name: 'Local' })
      .getByRole('tab', { name: 'Services', exact: true })
      .click();
    await expect(page.getByRole('region', { name: /redis/i })).toBeVisible();
    const switchMs = await page.evaluate(
      () => (window as unknown as { __tabSwitchMs: Promise<number> }).__tabSwitchMs,
    );
    test.info().annotations.push({ type: 'tab switch ms', description: switchMs.toFixed(0) });
    expect(switchMs).toBeLessThan(300);
  });
});
