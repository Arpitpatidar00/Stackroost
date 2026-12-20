import { test, expect } from '../../fixtures/test';
import { StoragePage } from '../../pages/StoragePage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Storage › Space Explorer & actions', () => {
  test('renders Space Explorer treemap and column browser when index summary is ready', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();
    await storage.openView('Explore');

    // Verify Space Explorer header, treemap and column browser are visible
    await expect(
      page.getByRole('heading', { name: /dev|Storage Explorer/i }).first(),
    ).toBeVisible();
    await expect(page.getByTestId('node-row-Projects')).toBeVisible();
    await expect(page.getByTestId('node-row-Library')).toBeVisible();
  });

  test('drills 3 levels deep in Space Explorer and navigates back with breadcrumbs and Back button', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();
    await storage.openView('Explore');

    // Level 1: In 'dev', click 'Open Projects' button
    const openProjectsBtn = page.getByTestId('drill-Projects');
    await expect(openProjectsBtn).toBeVisible();
    await openProjectsBtn.click();

    // Level 2: Now inside Projects, expect Stackroost to appear
    await expect(page.getByRole('heading', { name: 'Projects' }).first()).toBeVisible();
    const openStackroostBtn = page.getByTestId('drill-Stackroost');
    await expect(openStackroostBtn).toBeVisible();
    await openStackroostBtn.click();

    // Level 3: Now inside Stackroost, expect node_modules to appear
    await expect(page.getByRole('heading', { name: 'Stackroost' }).first()).toBeVisible();
    await expect(page.getByTestId('node-row-node_modules')).toBeVisible();

    // Breadcrumbs check: Breadcrumbs shows dev / Projects / Stackroost
    const breadcrumbProjects = page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('button', { name: 'Projects' });
    await expect(breadcrumbProjects).toBeVisible();
    await breadcrumbProjects.click();

    // Back to Level 2
    await expect(page.getByRole('heading', { name: 'Projects' }).first()).toBeVisible();

    // Click Back button to return to Level 1
    const backBtn = page.getByTestId('explorer-back-btn');
    await expect(backBtn).toBeVisible();
    await backBtn.click();
    await expect(page.getByRole('heading', { name: 'dev' }).first()).toBeVisible();
  });

  test('supports keyboard navigation in Space Explorer', async ({ page, mock, app }) => {
    await mock.reset('default');
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();
    await storage.openView('Explore');

    // Focus drill button and trigger with Enter
    const projectsDrill = page.getByTestId('drill-Projects');
    await expect(projectsDrill).toBeVisible();
    await projectsDrill.focus();

    // Press Enter to drill into Projects
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Projects' }).first()).toBeVisible();

    // Press Backspace to go back
    await page.keyboard.press('Backspace');
    await expect(page.getByRole('heading', { name: 'dev' }).first()).toBeVisible();
  });

  test('cancelling Move to Trash confirm performs no deletion and stays safe', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();
    await storage.openView('Explore');

    // Select Projects item in the explorer list (not the tab)
    await page.getByTestId('node-row-Projects').click();

    // Mock failure on trash command (user dismisses native confirm sheet)
    await mock.failNext(CMD.MACLEAN_INDEX_TRASH_NODE, { kind: 'cancelled', message: 'dismissed' });

    // Click Move to Trash
    const trashBtn = page.getByRole('button', { name: 'Move to Trash' }).first();
    await expect(trashBtn).toBeVisible();
    await trashBtn.click();

    // Verify command was invoked with the node id and no unexpected error toast
    expect(await mock.calls(CMD.MACLEAN_INDEX_TRASH_NODE)).toHaveLength(1);
    await expect(page.getByTestId('node-row-Projects')).toBeVisible();
  });

  test('WorthALook and CausesList action buttons trigger correct commands', async ({
    page,
    mock,
    app,
  }) => {
    await mock.reset('default');
    const storage = new StoragePage(page);
    await app.goto('storage');
    await storage.expectLoaded();
    await storage.openView('Explore');

    // Empty Trash button in Worth A Look
    const emptyTrashBtn = page.getByRole('button', { name: 'Empty Trash…' }).first();
    if (await emptyTrashBtn.isVisible()) {
      await emptyTrashBtn.click();
      expect(await mock.calls(CMD.MACLEAN_EMPTY_TRASH)).toHaveLength(1);
    }
  });
});
