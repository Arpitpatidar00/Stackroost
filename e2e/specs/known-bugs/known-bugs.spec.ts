import { test, expect } from '../../fixtures/test';

test.describe('Known bugs & regressions', () => {
  test('EnergyPage process table container is vertically scrollable (BUG-ENERGY-01 regression)', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('energy');
    await expect(page.getByRole('heading', { name: /Energy/i }).first()).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();
    const main = page.getByRole('main').first();
    const hasScroll = await main.evaluate((el) =>
      Array.from(el.querySelectorAll('*')).some((node) => {
        const style = getComputedStyle(node);
        return style.overflowY === 'auto' || style.overflowY === 'scroll';
      }),
    );
    expect(hasScroll).toBe(true);
  });

  test('Domains uptime tab allows creating monitors without frozen banner (BUG-UI-01 regression)', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('domains');
    await page.getByRole('button', { name: /Uptime Monitors/i }).click();
    await expect(page.getByText(/frozen|safety review/i)).toHaveCount(0);
  });

  test('Toolbox icon-only button should have an accessible name @known-bug:BUG-A11Y-01', async ({
    page,
    mock,
    app,
    axe,
  }) => {
    test.fail(true, 'BUG-A11Y-01: Toolbox has an icon-only button without an accessible name');
    await mock.reset('default');
    await app.goto('toolbox');
    await expect(page.getByRole('heading', { name: /Toolbox/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /JSON/i }).first()).toBeVisible();
    const results = await axe().analyze();
    const buttonNameViolations = results.violations.filter((v) => v.id === 'button-name');
    expect(buttonNameViolations).toEqual([]);
  });
});
