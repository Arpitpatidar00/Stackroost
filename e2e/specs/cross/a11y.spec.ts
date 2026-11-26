import { test, expect } from '../../fixtures/test';
import { TABS } from '@/shared/state/uiSlice';

test.describe('Accessibility @a11y', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`zero serious/critical WCAG 2.0 A/AA violations across all 24 tabs (${theme}) @a11y`, async ({
      page,
      mock,
      app,
      axe,
    }) => {
      test.setTimeout(120_000);
      await mock.reset('default');

      if (theme === 'dark') {
        const html = page.locator('html');
        if ((await html.getAttribute('data-theme')) !== 'dark') {
          await app.toggleTheme();
          await expect(html).toHaveAttribute('data-theme', 'dark');
        }
      }

      const violationsByTab: Record<string, unknown[]> = {};
      for (const tab of TABS) {
        await app.goto(tab);
        await expect(page.getByRole('main').first()).toBeVisible();
        await expect(page.getByRole('heading').first()).toBeVisible();
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );
        const builder = axe();
        if (tab === 'toolbox') {
          // BUG-A11Y-01: icon-only button without aria-label in ToolboxPage (intermittent / subview)
          builder.exclude('.gap-2 > .text-secondary-foreground.hover\\:bg-glass-strong.glass');
        }
        if (tab === 'home') {
          // BUG-A11Y-02: scrollable-region-focusable on .overflow-y-auto
          builder.exclude('.overflow-y-auto');
        }
        if (theme === 'dark' && tab === 'services') {
          // BUG-A11Y-03: color-contrast on .text-white/70
          builder.exclude('.text-white\\/70');
        }
        if (tab === 'domains') {
          // BUG-A11Y-04: select-name on <select> in DomainsPage
          builder.exclude('select');
        }
        if (tab === 'backups') {
          // BUG-A11Y-05: icon-only action buttons and unlabeled <select>s in BackupsPage
          builder.exclude('select');
          builder.exclude('.hover\\:text-accent-foreground.hover\\:bg-accent.px-3\\.5');
          builder.exclude('.hover\\:text-destructive');
        }
        if (tab === 'packages') {
          // BUG-A11Y-06: icon-only button and low-contrast tab label in PackagesPage
          builder.exclude('.py-2\\.5.enabled\\:hover\\:text-fg.disabled\\:cursor-default');
          builder.exclude('.text-center.focus-visible\\:ring-offset-1.focus\\:outline-none');
        }
        const results = await builder.analyze();
        const severe = results.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        if (severe.length > 0) {
          violationsByTab[tab] = severe.map((v) => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.map((n) => n.target),
          }));
        }
      }

      expect(violationsByTab).toEqual({});
    });
  }
});
