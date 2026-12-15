import { z } from 'zod';
import { CMD } from '../../commands';
import {
  cleanResultSchema,
  deepReportSchema,
  drillSchema,
  duplicateReportSchema,
  energyReportSchema,
  ghostScanReportSchema,
  indexChildrenPageSchema,
  indexSummarySchema,
  journalSchema,
  largeFileEntrySchema,
  memorySchema,
  reportSchema,
  rulesSchema,
  trendsReportSchema,
  uninstallerReportSchema,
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
      freeDelta24h: -524288000,
      freeDelta7d: 1073741824,
      freeDelta30d: -2147483648,
      biggestGrowers: [],
      topDirectoryGrowers: [
        {
          path: '/Users/developer/Projects/stackroost/node_modules',
          deltaBytes: 850000000,
          currentBytes: 1420000000,
        },
        {
          path: '/Users/developer/Library/Caches/org.swift.swiftpm',
          deltaBytes: 420000000,
          currentBytes: 980000000,
        },
      ],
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
  [CMD.MACLEAN_INDEX_SCAN]: {
    schema: indexSummarySchema,
    handler: (_args, state) => ({
      generation: 1,
      indexedAt: 1792435438,
      durationMs: 380,
      rootId: 0,
      homeId: 1,
      nodeCount: state.scenario === 'empty' ? 1 : 4820,
      fileCount: state.scenario === 'empty' ? 0 : 4100,
      dirCount: state.scenario === 'empty' ? 1 : 720,
      totalCapacityBytes: 245107195904,
      usedBytes: 224444084224,
      freeBytes: 20663111680,
      purgeableBytes: 12000000000,
      snapshotCount: 1,
      indexedAllocatedBytes: state.scenario === 'empty' ? 0 : 178000000000,
      indexedApparentBytes: state.scenario === 'empty' ? 0 : 184000000000,
      datalessBytes: 2500000000,
      compressedFiles: 84,
      hardlinkSavedBytes: 3100000000,
      systemVolumesBytes: 26000000000,
      unindexedOtherBytes: state.scenario === 'empty' ? 198444084224 : 20444084224,
      categories:
        state.scenario === 'empty'
          ? []
          : [
              {
                category: 'projects',
                id: 'projects',
                label: 'Projects & Code',
                allocatedBytes: 62000000000,
                apparentBytes: 65000000000,
                datalessBytes: 0,
                cleanableBytes: 18500000000,
                itemCount: 1400,
              },
              {
                category: 'library_caches',
                id: 'library_caches',
                label: 'Library Caches & Logs',
                allocatedBytes: 24000000000,
                apparentBytes: 24000000000,
                datalessBytes: 0,
                cleanableBytes: 24000000000,
                itemCount: 820,
              },
            ],
      lockedPaths:
        state.scenario === 'locked'
          ? [{ path: '/Users/dev/Library/Mail', reason: 'full_disk_access' }]
          : [],
      hasFullDiskAccess: state.scenario !== 'locked',
      partial: false,
    }),
  },
  [CMD.MACLEAN_INDEX_CANCEL]: {
    handler: () => undefined,
  },
  [CMD.MACLEAN_INDEX_SUMMARY]: {
    schema: indexSummarySchema.nullable(),
    handler: (_args, state) => {
      if (state.scenario === 'empty') {
        return null;
      }
      return {
        generation: 1,
        indexedAt: 1792435438,
        durationMs: 380,
        rootId: 0,
        homeId: 1,
        nodeCount: 4820,
        fileCount: 4100,
        dirCount: 720,
        totalCapacityBytes: 245107195904,
        usedBytes: 224444084224,
        freeBytes: 20663111680,
        purgeableBytes: 12000000000,
        snapshotCount: 1,
        indexedAllocatedBytes: 178000000000,
        indexedApparentBytes: 184000000000,
        datalessBytes: 2500000000,
        compressedFiles: 84,
        hardlinkSavedBytes: 3100000000,
        systemVolumesBytes: 26000000000,
        unindexedOtherBytes: 20444084224,
        categories: [
          {
            category: 'projects',
            id: 'projects',
            label: 'Projects & Code',
            allocatedBytes: 62000000000,
            apparentBytes: 65000000000,
            datalessBytes: 0,
            cleanableBytes: 18500000000,
            itemCount: 1400,
          },
        ],
        lockedPaths:
          state.scenario === 'locked'
            ? [{ path: '/Users/dev/Library/Mail', reason: 'full_disk_access' }]
            : [],
        hasFullDiskAccess: state.scenario !== 'locked',
        partial: false,
      };
    },
  },
  [CMD.MACLEAN_INDEX_CHILDREN]: {
    schema: indexChildrenPageSchema,
    handler: (args, state) => {
      const nodeId = typeof args.nodeId === 'number' ? args.nodeId : 1;
      const offset = typeof args.offset === 'number' ? args.offset : 0;
      const limit = typeof args.limit === 'number' ? args.limit : 100;
      const sort = typeof args.sort === 'string' ? args.sort : 'allocated_desc';
      const parentName =
        nodeId === 0
          ? '/'
          : nodeId === 1
            ? 'dev'
            : nodeId === 10
              ? 'Projects'
              : nodeId === 100
                ? 'Stackroost'
                : `node-${nodeId}`;
      const parentPath =
        nodeId === 0
          ? '/'
          : nodeId === 1
            ? '/Users/dev'
            : nodeId === 10
              ? '/Users/dev/Projects'
              : nodeId === 100
                ? '/Users/dev/Projects/Stackroost'
                : `/Users/dev/${parentName}`;
      const parent = {
        id: nodeId,
        parentId: nodeId === 0 ? null : nodeId === 1 ? 0 : nodeId === 10 ? 1 : 10,
        name: parentName,
        path: parentPath,
        kind: 'dir' as const,
        category: 'other' as const,
        safety: 'personal' as const,
        ruleId: null,
        allocatedBytes: 120000000000,
        apparentBytes: 124000000000,
        exclusiveBytes: 117000000000,
        sharedBytes: 3000000000,
        datalessBytes: 0,
        itemCount: 4800,
        mtime: 1792435000,
        atime: 1792435000,
        compressed: false,
        dataless: false,
        sparse: false,
        protected: false,
        hardlinked: false,
        hasChildren: state.scenario !== 'empty',
      };
      const allChildren =
        state.scenario === 'empty'
          ? []
          : nodeId === 10
            ? [
                {
                  id: 100,
                  parentId: 10,
                  name: 'Stackroost',
                  path: '/Users/dev/Projects/Stackroost',
                  kind: 'dir' as const,
                  category: 'projects' as const,
                  safety: 'personal' as const,
                  ruleId: 'projects_folder',
                  allocatedBytes: 34000000000,
                  apparentBytes: 35000000000,
                  exclusiveBytes: 33000000000,
                  sharedBytes: 1000000000,
                  datalessBytes: 0,
                  itemCount: 800,
                  mtime: 1792434500,
                  atime: 1792434500,
                  compressed: false,
                  dataless: false,
                  sparse: false,
                  protected: false,
                  hardlinked: false,
                  hasChildren: true,
                },
              ]
            : nodeId === 100
              ? [
                  {
                    id: 1000,
                    parentId: 100,
                    name: 'node_modules',
                    path: '/Users/dev/Projects/Stackroost/node_modules',
                    kind: 'dir' as const,
                    category: 'projects' as const,
                    safety: 'rebuildable' as const,
                    ruleId: 'node_modules',
                    allocatedBytes: 18000000000,
                    apparentBytes: 19000000000,
                    exclusiveBytes: 18000000000,
                    sharedBytes: 0,
                    datalessBytes: 0,
                    itemCount: 25000,
                    mtime: 1792434000,
                    atime: 1792434000,
                    compressed: false,
                    dataless: false,
                    sparse: false,
                    protected: false,
                    hardlinked: false,
                    hasChildren: false,
                  },
                ]
              : [
                  {
                    id: 10,
                    parentId: nodeId,
                    name: 'Projects',
                    path: '/Users/dev/Projects',
                    kind: 'dir' as const,
                    category: 'projects' as const,
                    safety: 'personal' as const,
                    ruleId: 'projects_folder',
                    allocatedBytes: 62000000000,
                    apparentBytes: 65000000000,
                    exclusiveBytes: 60000000000,
                    sharedBytes: 2000000000,
                    datalessBytes: 0,
                    itemCount: 1400,
                    mtime: 1792434000,
                    atime: 1792434000,
                    compressed: false,
                    dataless: false,
                    sparse: false,
                    protected: false,
                    hardlinked: false,
                    hasChildren: true,
                  },
                  {
                    id: 11,
                    parentId: nodeId,
                    name: 'Library',
                    path: '/Users/dev/Library',
                    kind: 'dir' as const,
                    category: 'library_app_data' as const,
                    safety: 'personal' as const,
                    ruleId: 'library_app_data',
                    allocatedBytes: 42000000000,
                    apparentBytes: 42000000000,
                    exclusiveBytes: 41000000000,
                    sharedBytes: 1000000000,
                    datalessBytes: 0,
                    itemCount: 2200,
                    mtime: 1792433000,
                    atime: 1792433000,
                    compressed: false,
                    dataless: false,
                    sparse: false,
                    protected: false,
                    hardlinked: false,
                    hasChildren: true,
                  },
                ];
      const sorted = [...allChildren].sort((a, b) =>
        sort === 'name_asc' ? a.name.localeCompare(b.name) : b.allocatedBytes - a.allocatedBytes,
      );
      const sliced = sorted.slice(offset, offset + limit);
      const breadcrumbs =
        nodeId === 0
          ? [{ id: 0, name: '/', path: '/' }]
          : nodeId === 1
            ? [
                { id: 0, name: '/', path: '/' },
                { id: 1, name: 'dev', path: '/Users/dev' },
              ]
            : nodeId === 10
              ? [
                  { id: 0, name: '/', path: '/' },
                  { id: 1, name: 'dev', path: '/Users/dev' },
                  { id: 10, name: 'Projects', path: '/Users/dev/Projects' },
                ]
              : nodeId === 100
                ? [
                    { id: 0, name: '/', path: '/' },
                    { id: 1, name: 'dev', path: '/Users/dev' },
                    { id: 10, name: 'Projects', path: '/Users/dev/Projects' },
                    { id: 100, name: 'Stackroost', path: '/Users/dev/Projects/Stackroost' },
                  ]
                : [
                    { id: 0, name: '/', path: '/' },
                    { id: nodeId, name: parentName, path: parentPath },
                  ];
      return {
        parent,
        breadcrumbs,
        children: sliced,
        totalChildren: sorted.length,
        offset,
        limit,
        hasMore: offset + sliced.length < sorted.length,
      };
    },
  },
  [CMD.MACLEAN_INDEX_RESOLVE_PATH]: {
    schema: z.number().nullable(),
    handler: (args) => {
      const { path } = (args ?? {}) as { path?: string };
      if (!path) return null;
      if (path.includes('node_modules')) return 4;
      if (path.includes('Caches') || path.includes('swiftpm')) return 5;
      return 1;
    },
  },
  [CMD.MACLEAN_INDEX_LARGE_FILES]: {
    schema: z.array(largeFileEntrySchema),
    handler: () => [
      {
        nodeId: 101,
        name: 'Xcode_16.2.xip',
        path: '/Users/developer/Downloads/Xcode_16.2.xip',
        allocatedBytes: 13500000000,
        apparentBytes: 13500000000,
        mtime: 1730000000,
        atime: 1730000000,
        category: 'downloads' as const,
        safety: 'personal' as const,
        dataless: false,
        compressed: false,
      },
      {
        nodeId: 102,
        name: 'mistral-7b-instruct.Q4_K_M.gguf',
        path: '/Users/developer/Library/Application Support/LM Studio/models/mistral-7b-instruct.Q4_K_M.gguf',
        allocatedBytes: 4370000000,
        apparentBytes: 4370000000,
        mtime: 1729000000,
        atime: 1729000000,
        category: 'ai_models' as const,
        safety: 'ai_model' as const,
        dataless: false,
        compressed: false,
      },
    ],
  },
  [CMD.MACLEAN_QUICK_LOOK]: {
    schema: z.void(),
    handler: () => undefined,
  },
  [CMD.MACLEAN_UNINSTALLER_SCAN]: {
    schema: uninstallerReportSchema,
    handler: () => ({
      apps: [
        {
          name: 'Slack',
          bundleId: 'com.tinyspeck.slackmacgap',
          appPath: '/Applications/Slack.app',
          version: '4.36.140',
          isSystem: false,
          bundleSizeBytes: 245000000,
          totalSizeBytes: 1850000000,
          artifacts: [
            {
              path: '/Applications/Slack.app',
              kind: 'bundle' as const,
              sizeBytes: 245000000,
              isSafe: true,
            },
            {
              path: '/Users/developer/Library/Application Support/Slack',
              kind: 'application_support' as const,
              sizeBytes: 950000000,
              isSafe: true,
            },
            {
              path: '/Users/developer/Library/Caches/com.tinyspeck.slackmacgap',
              kind: 'caches' as const,
              sizeBytes: 655000000,
              isSafe: true,
            },
          ],
        },
      ],
      totalReclaimableBytes: 1850000000,
    }),
  },
  [CMD.MACLEAN_UNINSTALL_APP]: {
    schema: z.number(),
    handler: (args) => {
      const { artifactPaths } = (args ?? {}) as { artifactPaths?: string[] };
      return (artifactPaths?.length ?? 1) * 250000000;
    },
  },
  [CMD.MACLEAN_INDEX_TRASH_NODE]: {
    schema: z.string(),
    handler: (args) => {
      const nodeId = typeof args.nodeId === 'number' ? args.nodeId : 0;
      return `Moved item ${nodeId} to Trash.`;
    },
  },
  [CMD.MACLEAN_EMPTY_TRASH]: {
    schema: z.string(),
    handler: () => 'Emptied 12 items from Trash (124000000 bytes).',
  },
  [CMD.MACLEAN_OPEN_SOFTWARE_UPDATE]: {
    schema: z.void(),
    handler: () => undefined,
  },
  [CMD.MACLEAN_OPEN_APP]: {
    schema: z.void(),
    handler: () => undefined,
  },
  [CMD.MACLEAN_QUIT_APP]: {
    schema: z.boolean(),
    handler: () => true,
  },
} satisfies Record<string, MockEntry>;
