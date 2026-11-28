import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Known bugs & regressions', () => {
  test('Energy process table scrolls to its last row (BUG-ENERGY-01 regression)', async ({
    page,
    mock,
    app,
  }) => {
    test.slow(); // 'large' scenario: slow under 4 parallel workers next to the a11y scans
    // EnergyPage renders the top 50 of 200 processes — far past the 800px
    // viewport. Before the fix AppShell clipped the table and rows past the fold
    // could never be reached.
    await mock.reset('large');
    await app.goto('energy');
    const rows = page.getByRole('row', { name: /worker-\d+/ });
    await expect(rows).toHaveCount(50);
    const lastRow = page.getByRole('row', { name: /worker-49\b/ });
    await expect(lastRow).not.toBeInViewport();

    await lastRow.scrollIntoViewIfNeeded();

    await expect(lastRow).toBeInViewport();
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

  test('Network shows confirmation after flushing DNS @known-bug:BUG-NETWORK-01', async ({
    page,
    mock,
    app,
  }) => {
    test.fail(
      true,
      'BUG-NETWORK-01: Flush DNS Cache succeeds silently (no toast or inline result)',
    );
    await mock.reset('default');
    await app.goto('network');
    await page.getByRole('button', { name: 'Flush DNS Cache' }).click();
    await expect.poll(() => mock.calls(CMD.NETWORK_FLUSH_DNS)).toHaveLength(1);

    await expect(
      app
        .toast()
        .withText(/flushed/i)
        .first(),
    ).toBeVisible({ timeout: 3_000 });
  });

  test('Backups stays silent when the create confirm is dismissed @known-bug:BUG-BACKUPS-01', async ({
    page,
    mock,
    app,
  }) => {
    test.fail(true, 'BUG-BACKUPS-01: BackupsPage shows a dismissed confirm as a form error');
    await mock.reset('default');
    await app.goto('backups');
    // The exact message Rust returns for a dismissed NSAlert (commands/mod.rs).
    await mock.failNext(CMD.BACKUP_CREATE_DB, {
      kind: 'cancelled',
      message: 'Cancelled — nothing changed.',
    });
    await page.getByPlaceholder('my_app_production').fill('app_dev');
    await page.getByRole('button', { name: 'Create backup' }).click();
    await expect.poll(() => mock.calls(CMD.BACKUP_CREATE_DB)).toHaveLength(1);

    await expect(page.getByText('Cancelled — nothing changed.')).toHaveCount(0, { timeout: 2_000 });
  });
});
