import { describe, expect, it } from 'vitest';
import type { CmdName } from '../commands';
import { IpcError } from '../ipc-error';
import { mockInvoke } from './index';
import { REGISTRY } from './registry';
import { resetMockState } from './state';

// The query contract only validates fresh scenario state. A mutation that
// writes a wrongly-shaped record (e.g. a backup without `sourceType`) only
// breaks the *next* list query, so E2E would see a contract error toast after
// the action under test. Run every mutation, then validate its own output and
// every query against the state it left behind.

const entries = Object.entries(REGISTRY) as [CmdName, (typeof REGISTRY)[CmdName]][];
const queries = entries.filter(([, e]) => !e.mutates && e.schema);
const mutations = entries.filter(([, e]) => e.mutates);

const TUNNEL_INPUT = {
  hostId: 'h-prod-api',
  name: 'Prod DB',
  localPort: 15432,
  remoteHost: '127.0.0.1',
  remotePort: 5432,
  autoStart: false,
};
const COLUMN_PAIR = {
  groupId: 'grp-1',
  sourceConnectionId: 'local-postgres',
  sourceSchema: 'public',
  sourceTable: 'posts',
  sourceColumn: 'user_id',
  targetConnectionId: 'local-postgres',
  targetSchema: 'public',
  targetTable: 'users',
  targetColumn: 'id',
};

/** Arguments exactly as the frontend call sites send them (see each `ipc(CMD.X, {...})`). */
const SAMPLE_ARGS: Partial<Record<CmdName, Record<string, unknown>>> = {
  consent_set: { source: 'ssh_config', granted: true },
  diag_log_error: { source: 'ui', kind: 'io', message: 'boom', command: null },
  claude_archive: { dirName: '-Users-developer-Developer-Stackroost', cutoffDays: 30, apply: true },
  claude_archive_files: {
    dirName: '-Users-developer-Developer-Stackroost',
    files: ['session-2026-10-28.json'],
  },
  claude_delete_live: { dirName: 'x', files: ['session-2026-10-28.json'] },
  maclean_clean: { ids: ['npm'] },
  doctor_fix: { fixId: 'cache_npm' },
  remote_add_manual_host: {
    input: { hostname: '10.0.0.5', user: 'ubuntu', port: 22, label: 'Box', env: 'dev' },
  },
  remote_connect: { id: 'h-staging' },
  remote_add_tunnel: { input: TUNNEL_INPUT },
  remote_add_runbook: { input: { hostId: 'h-staging', name: 'Uptime', command: 'uptime' } },
  remote_execute_deploy: { id: 'h-staging', project: 'api', services: [] },
  remote_rollback_deploy: { id: 'h-staging', deployId: 'dep-1' },
  remote_promote_env: { sourceId: 'h-staging', targetId: 'h-prod-api', project: 'api' },
  remote_push_image: { id: 'h-staging', image: 'api:1.2' },
  db_create_snapshot: { serviceName: 'postgresql@16', dataDir: '/opt/pg', label: 'before' },
  db_save_custom_mapping: { mapping: { ...COLUMN_PAIR, notes: null } },
  db_reject_candidate: { rejected: { id: 'rej-1', ...COLUMN_PAIR } },
  projects_save_workspace: {
    config: {
      id: 'ws-1',
      name: 'API',
      projectPath: '/code/api',
      brewServices: ['redis'],
      composeProjects: [],
      tunnels: [],
      openVscode: false,
      savedCommands: [],
    },
  },
  projects_save_command: {
    command: { id: 'cmd-1', projectPath: '/code/api', name: 'Test', command: 'npm test' },
  },
  backup_create_db: {
    config: { source: 'local', engine: 'postgres', database: 'app_dev', destinationDir: null },
  },
  backup_env_files: { projectPath: '/code/api' },
};

/** Commands that act on a record which the default scenario doesn't seed. */
const SETUP: Partial<Record<CmdName, () => Promise<Record<string, unknown>>>> = {
  remote_update_tunnel: async () => {
    const t = (await mockInvoke('remote_add_tunnel', { input: TUNNEL_INPUT })) as { id: string };
    return { id: t.id, patch: { name: 'Renamed', autoStart: true } };
  },
  remote_open_tunnel: async () => {
    const t = (await mockInvoke('remote_add_tunnel', { input: TUNNEL_INPUT })) as { id: string };
    return { id: t.id };
  },
};

async function invokeTolerant(cmd: CmdName): Promise<{ out: unknown; threw: boolean }> {
  try {
    const args = SETUP[cmd] ? await SETUP[cmd]() : (SAMPLE_ARGS[cmd] ?? {});
    return { out: await mockInvoke(cmd, args), threw: false };
  } catch (err) {
    // Missing-arg validation (e.g. license key required) is legitimate.
    if (err instanceof IpcError) return { out: undefined, threw: true };
    throw err;
  }
}

describe('mock mutations keep the contract', () => {
  it.each(mutations.map(([cmd]) => cmd))('%s returns a schema-valid value', async (cmd) => {
    resetMockState('default');
    const { out, threw } = await invokeTolerant(cmd);
    const schema = REGISTRY[cmd].schema;
    if (threw || !schema) return;
    const parsed = schema.safeParse(out);
    expect(parsed.success, parsed.success ? '' : parsed.error.message).toBe(true);
  });

  it.each(mutations.map(([cmd]) => cmd))('%s leaves every query schema-valid', async (cmd) => {
    resetMockState('default');
    await invokeTolerant(cmd);
    const broken: string[] = [];
    for (const [query, entry] of queries) {
      let out: unknown;
      try {
        out = await mockInvoke(query, {});
      } catch (err) {
        if (err instanceof IpcError) continue;
        throw err;
      }
      const parsed = entry.schema!.safeParse(out);
      if (!parsed.success) broken.push(`${query}: ${parsed.error.issues[0]?.message}`);
    }
    expect(broken).toEqual([]);
  });
});
