import type { Page } from '@playwright/test';

export class ConsoleGuard {
  private readonly errors: string[] = [];
  private readonly allowed: RegExp[] = [];

  attach(page: Page): void {
    page.on('pageerror', (err) => {
      this.errors.push(`pageerror: ${err.message}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        this.errors.push(`console.error: ${msg.text()}`);
      }
    });
  }

  allow(pattern: RegExp): void {
    this.allowed.push(pattern);
  }

  assertClean(): void {
    const unexpected = this.errors.filter((e) => !this.allowed.some((re) => re.test(e)));
    if (unexpected.length > 0) {
      throw new Error(`Unexpected browser errors:\n${unexpected.join('\n')}`);
    }
  }
}
