import { test, expect } from '../../fixtures/test';
import { ToolboxPage } from '../../pages/ToolboxPage';

test.describe('Toolbox › feature suite', () => {
  test('renders dev toolbox converters and offline tools', async ({ page, mock, app }) => {
    await mock.reset('default');
    const toolbox = new ToolboxPage(page);
    await app.goto('toolbox');
    await toolbox.expectLoaded();

    await expect(page.getByRole('main')).toBeVisible();
  });
});
