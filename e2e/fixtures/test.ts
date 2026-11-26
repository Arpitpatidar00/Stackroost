import AxeBuilder from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';
import { AppShell } from '../pages/AppShell';
import { ConsoleGuard } from './consoleGuard';
import { MockClient } from './mock';

interface E2EFixtures {
  mock: MockClient;
  consoleGuard: ConsoleGuard;
  app: AppShell;
  axe: () => AxeBuilder;
}

export const test = base.extend<E2EFixtures>({
  mock: async ({ page }, use) => {
    const client = new MockClient(page);
    await use(client);
  },
  consoleGuard: [
    async ({ page }, use) => {
      const guard = new ConsoleGuard();
      guard.attach(page);
      await use(guard);
      guard.assertClean();
    },
    { auto: true },
  ],
  app: async ({ page }, use) => {
    const shell = new AppShell(page);
    await shell.expectLoaded();
    await use(shell);
  },
  axe: async ({ page }, use) => {
    await use(() => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']));
  },
});

export { expect };
