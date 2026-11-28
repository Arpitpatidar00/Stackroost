import { z } from 'zod';
import { CMD } from '../../commands';
import {
  cleanResultSchema,
  deepReportSchema,
  drillSchema,
  duplicateReportSchema,
  energyReportSchema,
  ghostScanReportSchema,
  journalSchema,
  memorySchema,
  reportSchema,
  rulesSchema,
  trendsReportSchema,
} from '@/features/maclean/api/maclean.schema';
import {
  appDataReportSchema,
  projectsReportSchema,
} from '@/features/maclean/api/storageTools.schema';
import type { MockEntry } from '../types';

export const macleanHandlers = {
  [CMD.MACLEAN_SCAN]: {
    schema: reportSchema,
    handler: (_args, state) => ({
      scannedAt: 1792435438,
      scanMs: 21798,
      disk: {
        totalBytes: 245107195904,
        usedBytes: 224444084224,
        freeBytes: 20663111680,
        dataUsedBytes: 183883739136,
      },
      map: [
        {
          id: 'other',
          label: 'Other users & system data',
          bytes: 145550739136,
          note: 'Not broken down yet. A deep scan explains it.',
        },
        {
          id: 'macos',
          label: 'macOS volumes',
          bytes: 40560345088,
          note: 'System, Preboot, Recovery and swap: see Disk volumes.',
        },
        {
          id: 'library',
          label: 'Library (app data)',
          bytes: 25556000000,
          note: 'Developer build artifacts & SDK caches.',
        },
        {
          id: 'apps',
          label: 'Applications',
          bytes: 12777000000,
          note: null,
        },
      ],
      volumes: [
        {
          role: 'Data',
          label: 'Data (all your stuff)',
          why: 'Apps, users and files: broken down above.',
          bytes: 183883743232,
          oversized: false,
        },
        {
          role: 'System',
          label: 'macOS system',
          why: 'Sealed, read-only macOS. Normal.',
          bytes: 13657120768,
          oversized: false,
        },
      ],
      causes: [],
      items: state.macleanCategories as z.infer<typeof reportSchema>['items'],
      insights: [],
      largeFiles:
        state.scenario === 'empty'
          ? []
          : [{ path: '/Users/developer/Downloads/disk.iso', bytes: 4800000000 }],
    }),
  },
  [CMD.MACLEAN_CANCEL_SCAN]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.MACLEAN_CLEAN]: {
    mutates: true,
    schema: cleanResultSchema,
    handler: (args, state) => {
      const ids = Array.isArray(args.ids) ? args.ids.map(String) : ['npm'];
      state.macleanCategories = state.macleanCategories.filter((c) => !ids.includes(String(c.id)));
      state.macleanJournal.unshift({
        atEpoch: Math.floor(Date.now() / 1000),
        freedBytes: 183920000,
        items: ids,
        errors: [],
        auto: false,
      });
      return {
        atEpoch: Math.floor(Date.now() / 1000),
        freedBytes: 183920000,
        items: ids.map((id) => ({ id, label: id, ok: true, message: 'Freed' })),
      };
    },
  },
  [CMD.MACLEAN_RULES]: {
    schema: rulesSchema,
    handler: (_args, state) => state.macleanRules as z.infer<typeof rulesSchema>,
  },
  [CMD.MACLEAN_SET_RULES]: {
    mutates: true,
    handler: (args, state) => {
      if (args.rules && typeof args.rules === 'object') {
        state.macleanRules = args.rules as Record<string, unknown>;
      }
    },
  },
  [CMD.MACLEAN_JOURNAL]: {
    schema: journalSchema,
    handler: (_args, state) => state.macleanJournal as z.infer<typeof journalSchema>,
  },
  [CMD.MACLEAN_MEMORY]: {
    schema: memorySchema,
    handler: (_args, state) => state.macleanMemory as z.infer<typeof memorySchema>,
  },
  [CMD.MACLEAN_DEEP_SCAN]: {
    schema: deepReportSchema,
    handler: (_args, state) => ({
      entries:
        state.scenario === 'empty'
          ? []
          : [
              {
                label: 'Library (app data)',
                why: 'Developer build artifacts & SDK caches.',
                bytes: 25556000000,
                flagged: true,
              },
            ],
      causes: [],
      fullDiskAccess: true,
    }),
  },
  [CMD.MACLEAN_OPEN_FULL_DISK_ACCESS]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.MACLEAN_OPEN_USERS_AND_GROUPS]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.MACLEAN_THIN_SNAPSHOTS]: {
    mutates: true,
    schema: z.string(),
    handler: () => 'Thinned local Time Machine snapshots',
  },
  [CMD.MACLEAN_DELETE_SNAPSHOT]: {
    mutates: true,
    schema: z.string(),
    handler: (args) => `Deleted snapshot ${String(args.date ?? '')}`,
  },
  [CMD.MACLEAN_DELETE_PATH]: {
    mutates: true,
    schema: z.string(),
    handler: (args) => `Deleted ${String(args.path ?? '')}`,
  },
  [CMD.MACLEAN_DRILL]: {
    schema: drillSchema,
    handler: () => [{ name: 'Caches', bytes: 1024000 }],
  },
  [CMD.MACLEAN_REVEAL]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.MACLEAN_GHOST_SCAN]: {
    schema: ghostScanReportSchema,
    handler: () => ({
      leftovers: [],
      totalReclaimableBytes: 0,
      scanTimeEpoch: Math.floor(Date.now() / 1000),
    }),
  },
  [CMD.MACLEAN_PROJECTS_SCAN]: {
    schema: projectsReportSchema,
    handler: (_args, state) =>
      (state.macleanProjects[0] ?? {
        scannedAt: Math.floor(Date.now() / 1000),
        roots: [],
        projects: [],
        totalBytes: 0,
        protectedBytes: 0,
      }) as z.infer<typeof projectsReportSchema>,
  },
  [CMD.MACLEAN_CLEAN_PROJECTS]: {
    mutates: true,
    schema: cleanResultSchema,
    handler: () => ({
      atEpoch: Math.floor(Date.now() / 1000),
      freedBytes: 0,
      items: [],
    }),
  },
  [CMD.MACLEAN_APPDATA_SCAN]: {
    schema: appDataReportSchema,
    handler: (_args, state) =>
      (state.macleanAppData[0] ?? {
        scannedAt: Math.floor(Date.now() / 1000),
        spots: [],
        cleanableBytes: 0,
      }) as z.infer<typeof appDataReportSchema>,
  },
  [CMD.MACLEAN_CLEAN_APPDATA]: {
    mutates: true,
    schema: cleanResultSchema,
    handler: () => ({
      atEpoch: Math.floor(Date.now() / 1000),
      freedBytes: 0,
      items: [],
    }),
  },
  [CMD.MACLEAN_GHOST_CLEAN]: {
    mutates: true,
    schema: z.number(),
    handler: () => 0,
  },
  [CMD.MACLEAN_ENERGY_SAMPLE]: {
    schema: energyReportSchema,
    handler: (_args, state) => ({
      powerSource: 'Battery',
      isCharging: false,
      batteryPercent: 88,
      processes:
        state.scenario === 'empty'
          ? []
          : state.scenario === 'large'
            ? Array.from({ length: 200 }, (_, i) => ({
                pid: 20_000 + i,
                name: `worker-${i}`,
                category: 'system', // 'worker-N' matches no service/watcher rule in energy.rs
                idleWakeups: i % 40,
                interruptWakeups: i % 9,
                cpuTimeMs: 1000 + i,
                diskWriteBytes: 4096 * i,
                energyImpactScore: Math.round((200 - i) * 10) / 100,
              }))
            : [
                {
                  pid: 14210,
                  name: 'node',
                  category: 'watcher',
                  idleWakeups: 12,
                  interruptWakeups: 8,
                  cpuTimeMs: 1420,
                  diskWriteBytes: 1048576,
                  energyImpactScore: 4.2,
                },
                {
                  pid: 4892,
                  name: 'postgres',
                  category: 'service',
                  idleWakeups: 2,
                  interruptWakeups: 1,
                  cpuTimeMs: 500,
                  diskWriteBytes: 409600,
                  energyImpactScore: 1.1,
                },
              ],
      unpluggedSuggestion: null,
    }),
  },
  [CMD.MACLEAN_PAUSE_SERVICE]: {
    mutates: true,
    handler: (args, state) => {
      const pid = Number(args.pid);
      if (Number.isFinite(pid) && !state.macleanPausedPids.includes(pid)) {
        state.macleanPausedPids.push(pid);
      }
    },
  },
  [CMD.MACLEAN_RESUME_PROCESS]: {
    mutates: true,
    handler: (args, state) => {
      const pid = Number(args.pid);
      state.macleanPausedPids = state.macleanPausedPids.filter((p) => p !== pid);
    },
  },
  [CMD.MACLEAN_PAUSED_PIDS]: {
    schema: z.array(z.number()),
    handler: (_args, state) => state.macleanPausedPids,
  },
  [CMD.MACLEAN_TRENDS]: {
    schema: trendsReportSchema,
    handler: (_args, state) => ({
      records: state.macleanTrends as z.infer<typeof trendsReportSchema>['records'],
      weeklyFreeDeltaBytes: 1073741824,
      biggestGrowers: [],
    }),
  },
  [CMD.MACLEAN_DUPLICATES_SCAN]: {
    schema: duplicateReportSchema,
    handler: () => ({
      groups: [],
      totalReclaimableBytes: 0,
      scannedFilesCount: 142,
    }),
  },
  [CMD.MACLEAN_DUPLICATES_DELETE]: {
    mutates: true,
    schema: z.number(),
    handler: () => 0,
  },
} satisfies Record<string, MockEntry>;
