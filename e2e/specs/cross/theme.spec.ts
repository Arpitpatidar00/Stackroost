import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

test.describe('Theme contract', () => {
  test('sets data-theme before first paint and toggling does not refetch queries', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    await app.goto('services');
    await expect(page.getByRole('region', { name: /redis/i })).toBeVisible();

    const callsBefore = (await mock.calls(CMD.LIST_SERVICES)).length;
    await app.toggleTheme();
    const callsAfter = (await mock.calls(CMD.LIST_SERVICES)).length;
    expect(callsAfter).toBe(callsBefore);

    await page.reload({ waitUntil: 'domcontentloaded' });
    const attrOnDomLoaded = await page.locator('html').getAttribute('data-theme');
    expect(['light', 'dark']).toContain(attrOnDomLoaded);
  });
});
