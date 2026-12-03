import { test, expect } from '../../fixtures/test';
import { CMD } from '@/shared/tauri/commands';

const CHAT = 'Implement database explorer & Kafka explorer features';

test.describe('Claude Chats › chat actions', () => {
  test('archives a live chat', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('archiver');

    await page.getByRole('button', { name: 'Chat actions' }).first().click();
    await page.getByRole('menuitem', { name: 'Archive' }).click();

    // The chat moves lists: live is now empty, archived holds it.
    await expect(page.getByRole('checkbox', { name: 'Select all live chats' })).toBeDisabled();
    await expect(page.getByRole('checkbox', { name: 'Select all archived chats' })).toBeEnabled();
    await expect(page.getByRole('checkbox', { name: `Select ${CHAT}` })).toHaveCount(1);
    expect(await mock.calls(CMD.CLAUDE_ARCHIVE_FILES)).toEqual([
      expect.objectContaining({
        args: expect.objectContaining({ files: ['session-2026-10-28.json'] }),
      }),
    ]);
  });

  test('keeps the chat when the delete confirm is dismissed', async ({ page, mock, app }) => {
    await mock.reset('default');
    await app.goto('archiver');
    await mock.failNext(CMD.CLAUDE_DELETE_LIVE, { kind: 'cancelled', message: 'dismissed' });

    await page.getByRole('button', { name: 'Chat actions' }).first().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();

    await expect.poll(() => mock.calls(CMD.CLAUDE_DELETE_LIVE)).toHaveLength(1);
    await expect(page.getByRole('checkbox', { name: `Select ${CHAT}` })).toBeVisible();
    await expect(app.toast().any()).toHaveCount(0);
  });

  test('toasts and keeps the chat when deleting it fails', async ({
    page,
    mock,
    app,
    consoleGuard,
  }) => {
    consoleGuard.allow(/file locked/);
    await mock.reset('default');
    await app.goto('archiver');
    await mock.failNext(CMD.CLAUDE_DELETE_LIVE, { kind: 'io', message: 'file locked' });

    await page.getByRole('button', { name: 'Chat actions' }).first().click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();

    await expect(
      app
        .toast()
        .withText(/file locked/)
        .first(),
    ).toBeVisible();
    await expect(page.getByRole('checkbox', { name: `Select ${CHAT}` })).toBeVisible();
  });
});
