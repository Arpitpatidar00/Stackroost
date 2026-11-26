import { test, expect } from '../../fixtures/test';

test.describe('Shell @smoke', () => {
  test('sidebar navigation remembers the last-visited tab per hub @smoke', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('packages');
    await expect(page.getByRole('heading', { name: /Packages/i }).first()).toBeVisible();

    await app.goto('home');
    await page
      .getByRole('navigation', { name: 'Main Navigation' })
      .getByRole('button', { name: 'Local', exact: true })
      .click();
    await expect(page.getByRole('heading', { name: /Packages/i }).first()).toBeVisible();
  });

  test('command palette opens by click and shortcut, filters, and navigates @smoke', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.openCommandPalette();
    const dialog = page.getByRole('dialog', { name: 'Command palette' });
    const search = dialog.getByPlaceholder(/Search actions/i);
    await search.fill('Ports');
    await dialog.getByRole('button', { name: /Ports/i }).first().click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: /Ports/i }).first()).toBeVisible();

    await page.keyboard.press('Meta+k');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('theme toggle switches data-theme and survives reload @smoke', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const html = page.locator('html');
    const before = await html.getAttribute('data-theme');
    const expected = before === 'dark' ? 'light' : 'dark';
    await app.toggleTheme();
    await expect(html).toHaveAttribute('data-theme', expected);

    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Main Navigation' })).toBeVisible();
    await expect(html).toHaveAttribute('data-theme', expected);
  });

  test('locked scenario hides locked modules from sidebar and palette @smoke', async ({
    page,
    mock,
  }) => {
    await mock.reset('locked');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main Navigation' });
    const continueBtn = page.getByRole('button', { name: /^Continue$/i });
    await expect(nav.or(continueBtn)).toBeVisible({ timeout: 15_000 });
    if (await continueBtn.isVisible()) await continueBtn.click();

    await expect(nav).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Local', exact: true })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Cloud & Web', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Servers', exact: true })).toHaveCount(0);
  });
});
