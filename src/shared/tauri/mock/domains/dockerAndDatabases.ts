import { z } from 'zod';
import { CMD } from '../../commands';
import {
  dockerRuntimeStatusSchema,
  localContainersListSchema,
} from '@/features/docker/api/docker.schema';
import {
  dbConnectionSchema,
  dbCustomMappingSchema,
  dbGroupSchema,
  dbPingResultSchema,
  dbRejectedCandidateSchema,
  dbSnapshotSchema,
  discoveredDbSchema,
  queryResultSchema,
} from '@/features/databases/api/databases.schema';
import { browsePageSchema, dbSchemaSchema } from '@/features/databases/api/explorer.schema';
import { IpcError } from '../../ipc-error';
import { GOLDEN_FIXTURES } from '../scenarios/default';
import type { MockEntry } from '../types';

export const dockerAndDatabaseHandlers = {
  [CMD.DOCKER_RUNTIME_STATUS]: {
    schema: dockerRuntimeStatusSchema,
    handler: (_args, state) => state.dockerRuntime as z.infer<typeof dockerRuntimeStatusSchema>,
  },
  [CMD.DOCKER_LIST_CONTAINERS]: {
    schema: localContainersListSchema,
    handler: (_args, state) => state.dockerContainers as z.infer<typeof localContainersListSchema>,
  },
  [CMD.DOCKER_CONTAINER_ACTION]: {
    mutates: true,
    // Rust: docker_container_action(name: String, action: DockerAction).
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const action = String(args.action ?? '');
      if (action === 'remove') {
        state.dockerContainers = state.dockerContainers.filter((c) => c.name !== name);
        return;
      }
      const c = state.dockerContainers.find((x) => x.name === name);
      if (c) {
        if (action === 'stop') {
          c.state = 'exited';
          c.status = 'Exited (0) just now';
        }
        if (action === 'start' || action === 'restart') {
          c.state = 'running';
          c.status = 'Up 1 second';
        }
      }
    },
  },
  [CMD.DOCKER_COMPOSE_ACTION]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.DB_DISCOVER_CONNECTIONS]: {
    schema: z.array(discoveredDbSchema),
    handler: (_args, state) => state.dbDiscovered as z.infer<typeof discoveredDbSchema>[],
  },
  [CMD.DB_LIST_CONNECTIONS]: {
    schema: z.array(dbConnectionSchema),
    handler: (_args, state) => state.dbConnections as z.infer<typeof dbConnectionSchema>[],
  },
  [CMD.DB_ADD_CONNECTION]: {
    mutates: true,
    schema: dbConnectionSchema,
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const conn = {
        id: `db-${Date.now()}`,
        name: String(input.name ?? 'New Database'),
        driver: String(input.driver ?? 'postgres'),
        host: String(input.host ?? '127.0.0.1'),
        port: Number(input.port ?? 5432),
        user: input.user ? String(input.user) : null,
        database: input.database ? String(input.database) : null,
        tunnelId: null,
        allowWrites: Boolean(input.allowWrites ?? false),
        env: String(input.env ?? 'dev'),
        dataDir: null,
      };
      state.dbConnections.push(conn);
      return conn as z.infer<typeof dbConnectionSchema>;
    },
  },
  [CMD.DB_UPDATE_CONNECTION]: {
    mutates: true,
    schema: dbConnectionSchema,
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const id = String(input.id ?? '');
      const existing = state.dbConnections.find((c) => c.id === id) ?? state.dbConnections[0];
      Object.assign(existing, input);
      return existing as z.infer<typeof dbConnectionSchema>;
    },
  },
  [CMD.DB_MOVE_CONNECTION]: {
    mutates: true,
    schema: dbConnectionSchema,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      const groupId = args.groupId ?? null;
      const existing = state.dbConnections.find((c) => c.id === id) ?? state.dbConnections[0];
      existing.groupId = groupId;
      return existing as z.infer<typeof dbConnectionSchema>;
    },
  },
  [CMD.DB_REMOVE_CONNECTION]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.dbConnections = state.dbConnections.filter((c) => c.id !== id);
    },
  },
  [CMD.DB_LIST_GROUPS]: {
    schema: z.array(dbGroupSchema),
    handler: (_args, state) => state.dbGroups as z.infer<typeof dbGroupSchema>[],
  },
  [CMD.DB_CREATE_GROUP]: {
    mutates: true,
    schema: dbGroupSchema,
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const now = Math.floor(Date.now() / 1000);
      const group = {
        id: `grp-${Date.now()}`,
        name: String(input.name ?? 'Group'),
        description: null,
        color: String(input.color ?? 'slate'),
        createdAt: now,
        updatedAt: now,
      };
      state.dbGroups.push(group);
      return group as z.infer<typeof dbGroupSchema>;
    },
  },
  [CMD.DB_UPDATE_GROUP]: {
    mutates: true,
    schema: dbGroupSchema,
    handler: (args, state) => {
      const input = (args.input as Record<string, unknown>) ?? {};
      const group = state.dbGroups.find((g) => g.id === input.id);
      if (!group) throw new IpcError('notFound', `group ${String(input.id)} not found`);
      Object.assign(group, input, { updatedAt: Math.floor(Date.now() / 1000) });
      return group as z.infer<typeof dbGroupSchema>;
    },
  },
  [CMD.DB_DELETE_GROUP]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.dbGroups = state.dbGroups.filter((g) => g.id !== id);
    },
  },
  [CMD.DB_LIST_CUSTOM_MAPPINGS]: {
    schema: z.array(dbCustomMappingSchema),
    handler: (_args, state) => state.dbCustomMappings as z.infer<typeof dbCustomMappingSchema>[],
  },
  [CMD.DB_SAVE_CUSTOM_MAPPING]: {
    mutates: true,
    schema: dbCustomMappingSchema,
    // Rust assigns id + timestamps; the input carries the column pair.
    handler: (args, state) => {
      const now = Math.floor(Date.now() / 1000);
      const saved = {
        notes: null,
        ...((args.mapping as Record<string, unknown>) ?? {}),
        id: `map-${Date.now()}`,
        createdAt: now,
        updatedAt: now,
      };
      state.dbCustomMappings.push(saved);
      return saved as z.infer<typeof dbCustomMappingSchema>;
    },
  },
  [CMD.DB_DELETE_CUSTOM_MAPPING]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.dbCustomMappings = state.dbCustomMappings.filter((m) => m.id !== id);
    },
  },
  [CMD.DB_LIST_REJECTED_CANDIDATES]: {
    schema: z.array(dbRejectedCandidateSchema),
    handler: (_args, state) =>
      state.dbRejectedCandidates as z.infer<typeof dbRejectedCandidateSchema>[],
  },
  [CMD.DB_REJECT_CANDIDATE]: {
    mutates: true,
    schema: dbRejectedCandidateSchema,
    handler: (args, state) => {
      const input = (args.rejected as Record<string, unknown>) ?? {};
      const rejected = {
        ...input,
        createdAt: Number(input.createdAt ?? Math.floor(Date.now() / 1000)),
      };
      state.dbRejectedCandidates.push(rejected);
      return rejected as z.infer<typeof dbRejectedCandidateSchema>;
    },
  },
  [CMD.DB_UNREJECT_CANDIDATE]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.dbRejectedCandidates = state.dbRejectedCandidates.filter((r) => r.id !== id);
    },
  },
  [CMD.DB_PING]: {
    schema: dbPingResultSchema,
    handler: () => ({ ok: true, latencyMs: 5, error: null }),
  },
  [CMD.DB_SCHEMA]: {
    schema: dbSchemaSchema,
    handler: () => GOLDEN_FIXTURES.db.postgres as z.infer<typeof dbSchemaSchema>,
  },
  [CMD.DB_BROWSE]: {
    schema: browsePageSchema,
    handler: () => GOLDEN_FIXTURES.db.browsePage as z.infer<typeof browsePageSchema>,
  },
  [CMD.DB_SAVE_EXPORT]: {
    mutates: true,
    schema: z.string(),
    handler: () => '/Users/developer/Downloads/schema-export.sql',
  },
  [CMD.DB_RUN_QUERY]: {
    mutates: true,
    schema: queryResultSchema,
    handler: () => ({
      columns: ['id', 'name', 'status', 'created_at'],
      rows: [
        ['1', 'alpha', 'active', '2026-10-01'],
        ['2', 'beta', 'idle', '2026-10-15'],
      ],
      rowCount: 2,
      durationMs: 4,
    }),
  },
  [CMD.DB_LIST_SNAPSHOTS]: {
    schema: z.array(dbSnapshotSchema),
    handler: (_args, state) => state.dbSnapshots as z.infer<typeof dbSnapshotSchema>[],
  },
  [CMD.DB_CREATE_SNAPSHOT]: {
    mutates: true,
    schema: dbSnapshotSchema,
    // Rust: db_create_snapshot(service_name: Option<String>, data_dir: String, label: String)
    handler: (args, state) => {
      const snap = {
        id: `snap-${Date.now()}`,
        service: String(args.serviceName ?? 'postgresql@16'),
        label: String(args.label ?? 'manual'),
        path: '~/.stackroost/backups/pg_snap_new.sql',
        createdAt: Math.floor(Date.now() / 1000),
        sizeBytes: 1542000,
      };
      state.dbSnapshots.unshift(snap);
      return snap;
    },
  },
  [CMD.DB_RESTORE_SNAPSHOT]: {
    mutates: true,
    handler: () => undefined,
  },
} satisfies Record<string, MockEntry>;
