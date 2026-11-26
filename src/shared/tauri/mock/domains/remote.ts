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
import type { MockEntry } from '../types';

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
    handler: (args, state) => {
      const host = {
        id: `h-${Date.now()}`,
        source: 'manual' as const,
        alias: String(args.alias ?? 'new-host'),
        manual: {
          hostname: String(args.hostname ?? '127.0.0.1'),
          user: String(args.user ?? 'ubuntu'),
          port: Number(args.port ?? 22),
          identityFile: null,
        },
        label: String(args.label ?? args.alias ?? 'New Host'),
        project: args.project ? String(args.project) : null,
        env: (args.env as 'prod' | 'staging' | 'dev') ?? 'dev',
        order: 99,
        autoConnect: false,
      };
      const hosts = (state.remoteState.hosts as unknown[]) ?? [];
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
    handler: (args) => ({
      id: String(args.id ?? 'h-prod-api'),
      connected: true,
    }),
  },
  [CMD.REMOTE_DISCONNECT]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.REMOTE_STATUS]: {
    schema: statusSchema,
    handler: (_args, state) => {
      const hosts = (state.remoteState.hosts as { id: string }[]) ?? [];
      return hosts.map((h, i) => ({ id: h.id, connected: i === 0 }));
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
    handler: (args, state) => {
      const tunnel = {
        id: `tun-${Date.now()}`,
        hostId: String(args.hostId ?? 'h-prod-api'),
        label: String(args.label ?? 'Tunnel'),
        localPort: Number(args.localPort ?? 15432),
        remoteHost: String(args.remoteHost ?? '127.0.0.1'),
        remotePort: Number(args.remotePort ?? 5432),
      };
      state.remoteTunnels.push(tunnel);
      return tunnel;
    },
  },
  [CMD.REMOTE_UPDATE_TUNNEL]: {
    mutates: true,
    schema: tunnelConfigSchema,
    handler: (args) => ({
      id: String(args.id ?? 'tun-1'),
      hostId: String(args.hostId ?? 'h-prod-api'),
      label: String(args.label ?? 'Tunnel'),
      localPort: Number(args.localPort ?? 15432),
      remoteHost: String(args.remoteHost ?? '127.0.0.1'),
      remotePort: Number(args.remotePort ?? 5432),
    }),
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
    handler: (args) => ({
      id: String(args.id ?? 'tun-1'),
      state: 'open' as const,
      localPort: 15432,
    }),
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
    handler: (args, state) => {
      const item = {
        id: `rb-${Date.now()}`,
        label: String(args.label ?? 'Check health'),
        command: String(args.command ?? 'uptime'),
        kind: 'read' as const,
        description: null,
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
    handler: () => ({ ok: true, message: 'Deploy completed', output: 'done' }),
  },
  [CMD.REMOTE_ROLLBACK_DEPLOY]: {
    mutates: true,
    schema: deployResultSchema,
    handler: () => ({ ok: true, message: 'Rollback completed', output: 'done' }),
  },
  [CMD.REMOTE_GET_DEPLOYS]: {
    schema: z.array(deployRecordSchema),
    handler: (_args, state) => state.remoteDeploys as z.infer<typeof deployRecordSchema>[],
  },
  [CMD.REMOTE_PROMOTE_ENV]: {
    mutates: true,
    schema: deployResultSchema,
    handler: () => ({ ok: true, message: 'Environment promoted', output: 'done' }),
  },
  [CMD.REMOTE_PUSH_IMAGE]: {
    mutates: true,
    schema: teleportResultSchema,
    handler: () => ({ ok: true, image: 'stackroost/api:v1.2', bytesTransferred: 1048576 }),
  },
} satisfies Record<string, MockEntry>;
