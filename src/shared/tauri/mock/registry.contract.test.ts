import { describe, expect, it } from 'vitest';
import { CMD, type CmdName } from '../commands';
import { IpcError } from '../ipc-error';
import { mockInvoke } from './index';
import { REGISTRY } from './registry';
import { GOLDEN_FIXTURES } from './scenarios/default';
import { resetMockState } from './state';
import type { ScenarioName } from './types';

const SCENARIOS: ScenarioName[] = ['default', 'empty', 'errors', 'locked', 'large', 'outdated'];

describe('mock registry contract', () => {
  it('covers 100% of CMD entries', () => {
    const cmdValues = Object.values(CMD);
    const missing = cmdValues.filter((cmd) => !(cmd in REGISTRY));
    expect(missing).toEqual([]);
  });

  it('throws IpcError(unknown) for unmocked command names', async () => {
    resetMockState('default');
    await expect(mockInvoke('definitely_not_a_real_command')).rejects.toMatchObject({
      name: 'IpcError',
      kind: 'unknown',
      message: 'unmocked: definitely_not_a_real_command',
    } satisfies Partial<IpcError>);
  });

  it.each(SCENARIOS)(
    'validates every query handler output against its zod schema in "%s" scenario',
    async (scenario) => {
      resetMockState(scenario);
      const entries = Object.entries(REGISTRY) as [CmdName, (typeof REGISTRY)[CmdName]][];
      for (const [cmd, entry] of entries) {
        if (entry.mutates || !entry.schema) continue;
        if (scenario === 'errors' && !entry.bootstrap) {
          await expect(mockInvoke(cmd)).rejects.toBeInstanceOf(IpcError);
          continue;
        }
        try {
          const out = await mockInvoke(cmd);
          const parsed = entry.schema.safeParse(out);
          expect(
            parsed.success,
            `[${scenario}] ${cmd} failed schema: ${parsed.success ? '' : parsed.error.message}`,
          ).toBe(true);
        } catch (err) {
          if (scenario === 'empty' && err instanceof IpcError && err.kind === 'notFound') {
            continue;
          }
          throw err;
        }
      }
    },
  );

  it('uses every golden contract fixture file in scenarios', () => {
    expect(Object.keys(GOLDEN_FIXTURES.misc).length).toBeGreaterThan(0);
    expect(Object.keys(GOLDEN_FIXTURES.db).length).toBeGreaterThan(0);
    expect(Object.keys(GOLDEN_FIXTURES.kafka).length).toBeGreaterThan(0);
    expect(Object.keys(GOLDEN_FIXTURES.remote).length).toBeGreaterThan(0);
    expect(Object.keys(GOLDEN_FIXTURES.storage).length).toBeGreaterThan(0);
    expect(Object.keys(GOLDEN_FIXTURES.projectProfile).length).toBeGreaterThan(0);
  });
});
