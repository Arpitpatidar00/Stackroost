import { test, expect } from '../../fixtures/test';
import { TABS } from '@/shared/state/uiSlice';

test.describe('Visual regression @visual', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`matches baseline screenshots across all 24 tabs (${theme}) @visual`, async ({
      page,
      mock,
      app,
    }) => {
      test.setTimeout(120_000);
      await page.clock.install({ time: new Date('2026-10-28T10:00:00Z') });
      await mock.reset('default');

      if (theme === 'dark') {
        const html = page.locator('html');
        if ((await html.getAttribute('data-theme')) !== 'dark') {
          await app.toggleTheme();
          await expect(html).toHaveAttribute('data-theme', 'dark');
        }
      }

      for (const tab of TABS) {
        await app.goto(tab);
        await expect(page.getByRole('main').first()).toBeVisible();
        await expect(page.getByRole('heading').first()).toBeVisible();
        // Screenshot the finished page, never its loading spinner: whether data has
        // arrived by now depends on the machine, which made baselines differ by runner.
        await app.waitForSettled();
        await page.evaluate(() =>
          document.fonts.ready.then(
            () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ),
          ),
        );
        await expect(page).toHaveScreenshot(`${theme}-${tab}.png`, {
          fullPage: false,
          animations: 'disabled',
          maxDiffPixelRatio: 0.05,
        });
      }
    });
  }
});
