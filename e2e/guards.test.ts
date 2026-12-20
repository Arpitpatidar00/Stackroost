import { describe, expect, it } from 'vitest';

const specs = import.meta.glob('/e2e/specs/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('e2e hygiene guard', () => {
  it('forbids test.only, waitForTimeout, raw CSS/XPath locators, and unlinked skips', () => {
    const violations: string[] = [];
    for (const [file, content] of Object.entries(specs)) {
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        const loc = `${file}:${idx + 1}`;
        if (/\btest\.only\b/.test(line)) {
          violations.push(`${loc}: forbidden test.only`);
        }
        if (/\bwaitForTimeout\b/.test(line)) {
          violations.push(`${loc}: forbidden waitForTimeout`);
        }
        if (/page\.locator\(\s*['"`][.#/[]/.test(line)) {
          violations.push(`${loc}: raw CSS/XPath selector in page.locator()`);
        }
        if (/\btest\.(skip|fixme)\b/.test(line) && !/(BUG|BLOCKER)-[A-Z0-9-]+/.test(line)) {
          violations.push(`${loc}: test.skip/test.fixme must reference BUG-<id> or BLOCKER-<id>`);
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
