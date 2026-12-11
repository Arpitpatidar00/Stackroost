import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/test';
import { CMD, type CmdName } from '@/shared/tauri/commands';
import type { Tab } from '@/shared/state/uiSlice';

/**
 * A second click while a destructive action is in flight must not send a
 * second command: in the real app that is a second native confirm (or a
 * second run of the action). The command is held pending with mock.delay so
 * the second click lands while the first is still running.
 */
const CASES: { name: string; tab: Tab; cmd: CmdName; act: (page: Page) => Promise<void> }[] = [
  {
    name: 'Docker › remove container',
    tab: 'docker',
    cmd: CMD.DOCKER_CONTAINER_ACTION,
    act: async (page) => {
      const btn = page
        .getByRole('row', { name: /^monitoring-prometheus / })
        .getByRole('button', { name: 'Remove container', exact: true });
      await btn.click();
      await btn.click({ force: true, timeout: 1_000 }).catch(() => {});
    },
  },
  {
    name: 'Packages › upgrade',
    tab: 'packages',
    cmd: CMD.UPGRADE_PACKAGE,
    act: async (page) => {
      const btn = page
        .getByRole('row')
        .filter({ hasText: 'redis' })
        .getByRole('button', { name: 'Upgrade', exact: true });
      await btn.click();
      await btn.click({ force: true, timeout: 1_000 }).catch(() => {});
    },
  },
  {
    name: 'Backups › delete',
    tab: 'backups',
    cmd: CMD.BACKUP_DELETE,
    act: async (page) => {
      const btn = page.getByRole('button', { name: 'Delete backup prod_api_db' });
      await btn.click();
      await btn.click({ force: true, timeout: 1_000 }).catch(() => {});
    },
  },
  {
    name: 'Storage › clean selected',
    tab: 'storage',
    cmd: CMD.MACLEAN_CLEAN,
    act: async (page) => {
      await page.getByRole('button', { name: 'Free up space', exact: true }).click();
      const btn = page.getByRole('button', { name: 'Clean selected…' });
      await btn.click();
      await btn.click({ force: true, timeout: 1_000 }).catch(() => {});
    },
  },
  {
    name: 'Cloud › stop instance',
    tab: 'cloud',
    cmd: CMD.AWS_INSTANCE_ACTION,
    act: async (page) => {
      const btn = page
        .getByRole('row', { name: /^api-prod-01 / })
        .getByRole('button', { name: 'Stop instance' });
      await btn.click();
      await btn.click({ force: true, timeout: 1_000 }).catch(() => {});
    },
  },
];

test.describe('Double submit', () => {
  for (const c of CASES) {
    test(`${c.name} sends one command when clicked twice`, async ({ page, mock, app }) => {
      await mock.reset('default');
      await app.goto(c.tab);
      await app.waitForSettled();
      await mock.delay(c.cmd, 1_500);

      await c.act(page);

      await expect.poll(() => mock.calls(c.cmd)).toHaveLength(1);
      // Still exactly one once the delayed command has resolved and the UI is quiet.
      await app.waitForSettled(2_000);
      expect(await mock.calls(c.cmd)).toHaveLength(1);
    });
  }
});
