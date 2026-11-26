import { test, expect } from '../../fixtures/test';
import { SessionsPage } from '../../pages/SessionsPage';

test.describe('Sessions › feature suite', () => {
  test('renders sessions timeline and empty state', async ({ page, mock, app }) => {
    await mock.reset('default');
    const sessions = new SessionsPage(page);
    await app.goto('sessions');
    await sessions.expectLoaded();

    await expect(page.getByRole('main')).toBeVisible();
  });
});
