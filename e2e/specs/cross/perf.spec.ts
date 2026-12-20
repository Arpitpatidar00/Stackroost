import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';

/**
 * Milliseconds from `click` to the Services page's Redis card rendering, timed
 * inside the page: that is the app's work. Timing from the test side would also
 * count Playwright's actionability checks and polling, which on CI runners alone
 * take hundreds of milliseconds and say nothing about the app.
 */
async function msUntilServicesRender(page: Page, click: () => Promise<void>): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as { __renderMs?: Promise<number> };
    w.__renderMs = new Promise<number>((resolve) => {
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
  await click();
  await expect(page.getByRole('region', { name: /redis/i })).toBeVisible();
  return page.evaluate(() => (window as unknown as { __renderMs: Promise<number> }).__renderMs);
}

test.describe('Performance budget @perf', () => {
  test('cold load to interactive < 2 s and tab switch < 300 ms @perf', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');

    // Cold: the first open of the Local hub, which lands on Services (lazy page,
    // first data fetch).
    const coldMs = await msUntilServicesRender(page, () =>
      page
        .getByRole('navigation', { name: 'Main Navigation' })
        .getByRole('button', { name: 'Local', exact: true })
        .click(),
    );
    test.info().annotations.push({ type: 'cold load ms', description: coldMs.toFixed(0) });
    expect(coldMs).toBeLessThan(2000);

    // Warm up packages once, then measure the switch back to Services: one click
    // on the already-visible tab strip.
    await app.goto('packages');
    await expect(page.getByText('node@22').first()).toBeVisible();
    const switchMs = await msUntilServicesRender(page, () =>
      page
        .getByRole('tablist', { name: 'Local' })
        .getByRole('tab', { name: 'Services', exact: true })
        .click(),
    );
    test.info().annotations.push({ type: 'tab switch ms', description: switchMs.toFixed(0) });
    expect(switchMs).toBeLessThan(300);
  });
});
