import { test, expect } from '../../fixtures/test';
import { ReleasesPage } from '../../pages/ReleasesPage';

test.describe('Releases › feature suite', () => {
  test('renders release config view', async ({ page, mock, app }) => {
    await mock.reset('default');
    const releases = new ReleasesPage(page);
    await app.goto('releases');
    await releases.expectLoaded();

    await expect(page.getByRole('main')).toBeVisible();
  });
});
