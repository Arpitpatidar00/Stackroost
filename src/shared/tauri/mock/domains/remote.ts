import { z } from 'zod';
import { CMD } from '../../commands';
import {
  connectionSchema,
  containerLogsSchema,
  deployPreviewSchema,
  deployRecordSchema,
  deployResultSchema,
  hostHistoryDtoSchema,
  hostNoteSchema,
  hostSchema,
  inspectionDataSchema,
  journalSchema,
  parityReportSchema,
  pruneResultSchema,
  remoteFileContentSchema,
  remoteFileEntrySchema,
  remoteStateSchema,
  runbookItemSchema,
  scanSchema,
  serverDiskReportSchema,
  snapshotSchema,
  statusSchema,
  teleportResultSchema,
  tunnelConfigSchema,
  tunnelStatusSchema,
} from '@/features/remote/api/remote.schema';
import { IpcError } from '../../ipc-error';
import { GOLDEN_FIXTURES } from '../scenarios/default';
import type { MockEntry, MockState } from '../types';

function findTunnel(state: MockState, id: string): Record<string, unknown> {
  const status = state.remoteTunnels.find((t) => (t.config as { id?: string })?.id === id);
  if (!status) throw new IpcError('notFound', `tunnel ${id} not found`);
  return status;
}

/** DeployResult as commands/remote.rs returns it (record + captured logs). */
function deployResult(hostId: string, project: string, message: string) {
  return {
    record: {
      id: `dep-${Date.now()}`,
      hostId,
      project,
      deployedAt: Math.floor(Date.now() / 1000),
      services: [],
      status: 'success',
      message,
    },
    logs: `${message}\n`,
  };
}

export const remoteHandlers = {
  [CMD.REMOTE_STATE]: {
    schema: remoteStateSchema,
    handler: (_args, state) => state.remoteState as z.infer<typeof remoteStateSchema>,
  },
  [CMD.REMOTE_SET_CONSENT]: {
    mutates: true,
    handler: (args, state) => {
      const granted = Boolean(args.granted);
      state.remoteState.consent = {
        granted,
        grantedAtEpoch: granted ? Math.floor(Date.now() / 1000) : null,
      };
    },
  },
  [CMD.REMOTE_SCAN_CONFIG]: {
    schema: scanSchema,
    handler: () => [],
  },
  [CMD.REMOTE_IMPORT_HOSTS]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.REMOTE_ADD_MANUAL_HOST]: {
    mutates: true,
    schema: hostSchema,
    // Rust: remote_add_manual_host(input: ManualHostInput)
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const hostname = String(input.hostname ?? '127.0.0.1');
      const hosts = (state.remoteState.hosts as Record<string, unknown>[]) ?? [];
      const host = {
        id: `h-${Date.now()}`,
        source: 'manual' as const,
        alias: null,
        manual: {
          hostname,
          user: String(input.user ?? 'ubuntu'),
          port: Number(input.port ?? 22),
          identityFile: input.identityFile ? String(input.identityFile) : null,
        },
        label: String(input.label ?? hostname),
        project: String(input.project ?? ''),
        env: (input.env as 'prod' | 'staging' | 'dev') ?? 'dev',
        order: hosts.length,
        autoConnect: false,
      };
      hosts.push(host);
      state.remoteState.hosts = hosts;
      return host;
    },
  },
  [CMD.REMOTE_UPDATE_HOST]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.REMOTE_REMOVE_HOST]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      const hosts = (state.remoteState.hosts as { id: string }[]) ?? [];
      state.remoteState.hosts = hosts.filter((h) => h.id !== id);
    },
  },
  [CMD.REMOTE_CONNECT]: {
    mutates: true,
    schema: connectionSchema,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      if (!state.remoteConnected.includes(id)) state.remoteConnected.push(id);
      return { connected: true, latencyMs: 42 };
    },
  },
  [CMD.REMOTE_DISCONNECT]: {
    mutates: true,
    handler: (args, state) => {
      state.remoteConnected = state.remoteConnected.filter((id) => id !== String(args.id ?? ''));
    },
  },
  [CMD.REMOTE_STATUS]: {
    schema: statusSchema,
    handler: (_args, state) => {
      const hosts = (state.remoteState.hosts as { id: string }[]) ?? [];
      return hosts.map((h) => ({ id: h.id, connected: state.remoteConnected.includes(h.id) }));
    },
  },
  [CMD.REMOTE_SNAPSHOT]: {
    schema: snapshotSchema,
    handler: (args, state) => {
      const id = String(args.id ?? 'h-prod-api');
      const snap = state.remoteSnapshots[id] ?? Object.values(state.remoteSnapshots)[0];
      if (!snap) throw new IpcError('notFound', `No snapshot for host ${id}`);
      return snap as z.infer<typeof snapshotSchema>;
    },
  },
  [CMD.REMOTE_DOCKER_ACTION]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.REMOTE_JOURNAL]: {
    schema: journalSchema,
    handler: () => [],
  },
  [CMD.REMOTE_GET_TUNNELS]: {
    schema: z.array(tunnelStatusSchema),
    handler: (_args, state) => state.remoteTunnels as z.infer<typeof tunnelStatusSchema>[],
  },
  [CMD.REMOTE_ADD_TUNNEL]: {
    mutates: true,
    schema: tunnelConfigSchema,
    // Rust: remote_add_tunnel(input: AddTunnelInput) -> TunnelConfig
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const config = {
        id: `tun-${Date.now()}`,
        hostId: String(input.hostId ?? 'h-prod-api'),
        name: String(input.name ?? 'Tunnel'),
        localPort: Number(input.localPort ?? 15432),
        remoteHost: String(input.remoteHost ?? '127.0.0.1'),
        remotePort: Number(input.remotePort ?? 5432),
        autoStart: Boolean(input.autoStart ?? false),
      };
      state.remoteTunnels.push({
        config,
        state: { state: 'closed' },
        isMultiplexed: false,
        connectionTemplate: `postgres://127.0.0.1:${config.localPort}`,
      });
      return config;
    },
  },
  [CMD.REMOTE_UPDATE_TUNNEL]: {
    mutates: true,
    schema: tunnelConfigSchema,
    // Rust: remote_update_tunnel(id: String, patch: TunnelPatch) -> TunnelConfig
    handler: (args, state) => {
      const status = findTunnel(state, String(args.id ?? ''));
      Object.assign(status.config as Record<string, unknown>, (args.patch as object) ?? {});
      return status.config as z.infer<typeof tunnelConfigSchema>;
    },
  },
  [CMD.REMOTE_REMOVE_TUNNEL]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.remoteTunnels = state.remoteTunnels.filter((t) => t.id !== id);
    },
  },
  [CMD.REMOTE_OPEN_TUNNEL]: {
    mutates: true,
    schema: tunnelStatusSchema,
    handler: (args, state) => {
      const status = findTunnel(state, String(args.id ?? ''));
      status.state = { state: 'open' };
      return status as z.infer<typeof tunnelStatusSchema>;
    },
  },
  [CMD.REMOTE_CLOSE_TUNNEL]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.REMOTE_COMPOSE_ACTION]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.REMOTE_INSPECT_SERVICES]: {
    schema: inspectionDataSchema,
    handler: () => GOLDEN_FIXTURES.remote.inspection as z.infer<typeof inspectionDataSchema>,
  },
  [CMD.REMOTE_DISK_REPORT]: {
    schema: serverDiskReportSchema,
    handler: () => GOLDEN_FIXTURES.remote.diskReport as z.infer<typeof serverDiskReportSchema>,
  },
  [CMD.REMOTE_CONTAINER_LOGS]: {
    schema: containerLogsSchema,
    handler: () => GOLDEN_FIXTURES.remote.containerLogs as z.infer<typeof containerLogsSchema>,
  },
  [CMD.REMOTE_PRUNE_BUILDER]: {
    mutates: true,
    schema: pruneResultSchema,
    handler: () => GOLDEN_FIXTURES.remote.pruneResult as z.infer<typeof pruneResultSchema>,
  },
  [CMD.REMOTE_PRUNE_IMAGES]: {
    mutates: true,
    schema: pruneResultSchema,
    handler: () => GOLDEN_FIXTURES.remote.pruneResult as z.infer<typeof pruneResultSchema>,
  },
  [CMD.REMOTE_LIST_FILES]: {
    schema: z.array(remoteFileEntrySchema),
    handler: () => [GOLDEN_FIXTURES.remote.fileEntry] as z.infer<typeof remoteFileEntrySchema>[],
  },
  [CMD.REMOTE_READ_FILE]: {
    schema: remoteFileContentSchema,
    handler: () => GOLDEN_FIXTURES.remote.fileContent as z.infer<typeof remoteFileContentSchema>,
  },
  [CMD.REMOTE_DOWNLOAD_FILE]: {
    schema: z.string(),
    handler: () => '/Users/developer/Downloads/remote-file.txt',
  },
  [CMD.REMOTE_UPLOAD_FILE]: {
    mutates: true,
    schema: z.string(),
    handler: () => '/opt/stackroost/uploaded-file.txt',
  },
  [CMD.REMOTE_GET_NOTE]: {
    schema: hostNoteSchema,
    handler: () => GOLDEN_FIXTURES.remote.note as z.infer<typeof hostNoteSchema>,
  },
  [CMD.REMOTE_SAVE_NOTE]: {
    mutates: true,
    schema: hostNoteSchema,
    handler: (args) => ({
      ...(GOLDEN_FIXTURES.remote.note as z.infer<typeof hostNoteSchema>),
      content: String(args.content ?? ''),
    }),
  },
  [CMD.REMOTE_GET_HISTORY]: {
    schema: hostHistoryDtoSchema,
    handler: () =>
      GOLDEN_FIXTURES.remote.history as unknown as z.infer<typeof hostHistoryDtoSchema>,
  },
  [CMD.REMOTE_GET_RUNBOOKS]: {
    schema: z.array(runbookItemSchema),
    handler: (_args, state) => state.remoteRunbooks as z.infer<typeof runbookItemSchema>[],
  },
  [CMD.REMOTE_ADD_RUNBOOK]: {
    mutates: true,
    schema: runbookItemSchema,
    // Rust: remote_add_runbook(input: AddRunbookInput)
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const item = {
        id: `rb-${Date.now()}`,
        hostId: input.hostId ? String(input.hostId) : null,
        project: input.project ? String(input.project) : null,
        name: String(input.name ?? 'Check health'),
        command: String(input.command ?? 'uptime'),
        description: input.description ? String(input.description) : null,
      };
      state.remoteRunbooks.push(item);
      return item;
    },
  },
  [CMD.REMOTE_REMOVE_RUNBOOK]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.remoteRunbooks = state.remoteRunbooks.filter((r) => r.id !== id);
    },
  },
  [CMD.REMOTE_AUDIT_PARITY]: {
    schema: parityReportSchema,
    handler: () => ({
      versions: [],
      envKeys: [],
      drift: [],
    }),
  },
  [CMD.REMOTE_PREVIEW_DEPLOY]: {
    schema: deployPreviewSchema,
    handler: () => ({
      project: 'backend',
      servicesToUpdate: [],
      hasChanges: false,
    }),
  },
  [CMD.REMOTE_EXECUTE_DEPLOY]: {
    mutates: true,
    schema: deployResultSchema,
    handler: (args) =>
      deployResult(String(args.id ?? ''), String(args.project ?? ''), 'Deploy completed'),
  },
  [CMD.REMOTE_ROLLBACK_DEPLOY]: {
    mutates: true,
    schema: deployResultSchema,
    handler: (args) => deployResult(String(args.id ?? ''), 'rollback', 'Rollback completed'),
  },
  [CMD.REMOTE_GET_DEPLOYS]: {
    schema: z.array(deployRecordSchema),
    handler: (_args, state) => state.remoteDeploys as z.infer<typeof deployRecordSchema>[],
  },
  [CMD.REMOTE_PROMOTE_ENV]: {
    mutates: true,
    schema: deployResultSchema,
    handler: (args) =>
      deployResult(String(args.targetId ?? ''), String(args.project ?? ''), 'Environment promoted'),
  },
  [CMD.REMOTE_PUSH_IMAGE]: {
    mutates: true,
    schema: teleportResultSchema,
    handler: (args) => ({
      image: String(args.image ?? ''),
      hostId: String(args.id ?? ''),
      archMatched: true,
      message: 'Image pushed',
    }),
  },
} satisfies Record<string, MockEntry>;
