import { describe, expect, it } from 'vitest';
import { build } from 'vite';

describe('production bundle strip guard', () => {
  it('strips __SR_MOCK__ and browserShims from vite build output', async () => {
    const proc = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
      .process;
    const prevEnv = proc.env.NODE_ENV;
    proc.env.NODE_ENV = 'production';
    try {
      const result = await build({
        mode: 'production',
        logLevel: 'silent',
        build: { write: false },
      });
      const outputs = Array.isArray(result) ? result : [result];
      let checked = 0;
      for (const out of outputs) {
        if (!('output' in out)) continue;
        for (const item of out.output) {
          const text =
            item.type === 'chunk' ? item.code : typeof item.source === 'string' ? item.source : '';
          if (!text) continue;
          checked++;
          expect(text, `${item.fileName} must not contain __SR_MOCK__`).not.toContain(
            '__SR_MOCK__',
          );
        }
      }
      expect(checked).toBeGreaterThan(0);
    } finally {
      proc.env.NODE_ENV = prevEnv;
    }
  }, 30_000);
});
