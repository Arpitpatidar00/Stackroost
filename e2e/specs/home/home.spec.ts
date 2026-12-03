import { test, expect } from '../../fixtures/test';
import { HomePage } from '../../pages/HomePage';

test.describe('Home › feature suite', () => {
  test('renders home summary cards and navigates to modules', async ({ page, mock, app }) => {
    await mock.reset('default');
    const home = new HomePage(page);
    await app.goto('home');
    await home.expectLoaded();

    await expect(page.getByText(/postgresql|redis|Stackroost/i).first()).toBeVisible();
  });
});
