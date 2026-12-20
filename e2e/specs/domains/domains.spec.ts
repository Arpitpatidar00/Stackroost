import { test, expect } from '../../fixtures/test';
import { DomainsPage } from '../../pages/DomainsPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Domains › feature suite', () => {
  test('inspects a domain and displays DNS/SSL/RDAP results', async ({ page, mock, app }) => {
    await mock.reset('default');
    const domains = new DomainsPage(page);
    await app.goto('domains');
    await domains.expectLoaded();

    await page.getByPlaceholder(/Domain name/i).fill('stackroost.dev');
    await page.getByRole('button', { name: /Inspect Domain/i }).click();

    await expect(page.getByText(/76\.76\.21\.21|Namecheap/i).first()).toBeVisible();
    expect(await mock.calls(CMD.DOMAINS_LOOKUP_DNS)).toHaveLength(1);
  });

  test('switches to Uptime Monitors and shows seeded monitor', async ({ page, mock, app }) => {
    await mock.reset('default');
    const domains = new DomainsPage(page);
    await app.goto('domains');
    await domains.expectLoaded();

    await page.getByRole('button', { name: /Uptime Monitors/i }).click();
    await expect(page.getByText(/Stackroost Production/i).first()).toBeVisible();
  });
});
