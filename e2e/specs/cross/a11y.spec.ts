import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { TABS, type Tab } from '@/shared/state/uiSlice';

/**
 * A known, logged violation. It is allowed only for this exact axe rule on
 * nodes whose target matches — every other rule on those nodes, and every
 * other node, is still checked. An entry that matches nothing fails the test
 * too, so a fixed bug forces its allowance (and its BUGS.md row) to be removed.
 */
interface KnownViolation {
  bug: string;
  rule: string;
  target: RegExp;
  theme?: 'light' | 'dark';
}

const KNOWN: Partial<Record<Tab, KnownViolation[]>> = {
  home: [
    { bug: 'BUG-A11Y-02', rule: 'scrollable-region-focusable', target: /^\.overflow-y-auto$/ },
  ],
  services: [
    { bug: 'BUG-A11Y-03', rule: 'color-contrast', target: /^\.text-white\\\/70$/, theme: 'dark' },
  ],
  domains: [{ bug: 'BUG-A11Y-04', rule: 'select-name', target: /select$/ }],
  backups: [
    { bug: 'BUG-A11Y-05', rule: 'button-name', target: /hover\\:bg-accent\.px-3\\\.5$/ },
    {
      bug: 'BUG-A11Y-05',
      rule: 'select-name',
      target: /^\.sr-field:nth-child\([12]\) > \.relative > select$/,
    },
  ],
  releases: [
    {
      bug: 'BUG-A11Y-07',
      rule: 'button-name',
      target: /^\.hover\\:bg-muted\\\/20:nth-child\(\d\) > \.text-right > /,
    },
  ],
  devices: [
    {
      bug: 'BUG-A11Y-11',
      rule: 'button-name',
      target: /^\.hover\\:text-accent-foreground\.px-3\\\.5\.h-8$/,
    },
  ],
  toolbox: [
    { bug: 'BUG-A11Y-01', rule: 'button-name', target: /^\.gap-2 > \.text-secondary-foreground/ },
  ],
};

/** Tabs whose content only exists after a user action. */
const PREPARE: Partial<Record<Tab, (page: Page) => Promise<void>>> = {
  // Nothing is looked up until a domain is submitted (no traffic on page open).
  domains: async (page) => {
    await page.getByPlaceholder(/^Domain name/).fill('example.com');
    await page.getByRole('button', { name: 'Inspect Domain' }).click();
    await expect(page.getByRole('button', { name: 'Inspect Domain' })).toBeEnabled();
  },
};

// One test per tab and theme: parallel, each with its own budget, and a failure
// names the page instead of timing out a single 24-tab scan on a busy machine.
test.describe('Accessibility @a11y', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const tab of TABS) {
      test(`${tab} has no unlogged serious/critical WCAG 2.0 A/AA violations (${theme}) @a11y`, async ({
        page,
        mock,
        app,
        axe,
      }) => {
        await mock.reset('default');
        const html = page.locator('html');
        await expect(html).toHaveAttribute('data-theme', 'light'); // config: colorScheme light
        if (theme === 'dark') {
          await app.toggleTheme();
          await expect(html).toHaveAttribute('data-theme', 'dark');
        }
        await app.goto(tab);
        await PREPARE[tab]?.(page);
        await app.waitForSettled();

        const known = (KNOWN[tab] ?? []).filter((k) => !k.theme || k.theme === theme);
        const used = new Set<KnownViolation>();
        const unexpected: { rule: string; targets: string[] }[] = [];
        const results = await axe().analyze();
        for (const v of results.violations) {
          if (v.impact !== 'serious' && v.impact !== 'critical') continue;
          const targets = v.nodes
            .map((n) => n.target.join(' '))
            .filter((t) => {
              const hit = known.find((k) => k.rule === v.id && k.target.test(t));
              if (hit) used.add(hit);
              return !hit;
            });
          if (targets.length) unexpected.push({ rule: v.id, targets });
        }
        const stale = known
          .filter((k) => !used.has(k))
          .map((k) => `${k.bug} ${k.rule} ${k.target} no longer occurs`);

        expect(unexpected, 'new violations — fix them or log a BUG and add a KNOWN entry').toEqual(
          [],
        );
        expect(stale, 'fixed bugs — remove the KNOWN entry and close the BUGS.md row').toEqual([]);
      });
    }
  }
});
