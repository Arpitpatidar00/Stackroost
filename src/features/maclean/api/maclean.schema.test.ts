import { test, expect } from 'vitest';
// Golden JSON written by the Rust test `maclean_golden_report_json` from the
// real captures in fixtures/maclean, so this checks the zod mirror against
// what Rust actually sends.
import golden from '../../../../fixtures/maclean/report.json';
import memoryGolden from '../../../../fixtures/maclean/memory.json';
import {
  cleanResultSchema,
  deepActionSchema,
  deepReportSchema,
  drillSchema,
  memorySchema,
  reportSchema,
  rulesSchema,
  ghostScanReportSchema,
  energyReportSchema,
  trendsReportSchema,
  duplicateReportSchema,
  indexSummarySchema,
  indexChildrenPageSchema,
  largeFileEntrySchema,
  uninstallerReportSchema,
} from './maclean.schema';

test('parses the Rust storage report', () => {
  const r = reportSchema.parse(golden);
  expect(r.volumes.find((v) => v.role === 'Preboot')?.oversized).toBe(true);
  expect(r.items.find((i) => i.id === 'docker_images')?.defaultSelected).toBe(false);
  expect(r.items.find((i) => i.id === 'docker_installer')?.skip).toContain('update');
  expect(r.map[0].bytes).toBeGreaterThanOrEqual(r.map.at(-1)!.bytes);
  expect(r.largeFiles[0].path).toMatch(/^\//);
});

test('rejects a reshaped report', () => {
  expect(() => reportSchema.parse({ ...golden, items: [{ id: 'npm' }] })).toThrow();
});

test('clean result and rules', () => {
  expect(
    cleanResultSchema.parse({
      atEpoch: 1,
      freedBytes: 12_000_000_000,
      items: [{ id: 'npm', label: 'npm cache', ok: true, message: 'cleaned' }],
    }).freedBytes,
  ).toBe(12_000_000_000);
  expect(
    rulesSchema.parse({
      protectedNames: ['Fameo'],
      projectRoots: ['~/Desktop'],
      nextIdleDays: 7,
      logAgeDays: 7,
      staleNodeModulesDays: 60,
    }).protectedNames,
  ).toEqual(['Fameo']);
});

test('parses the Rust memory report', () => {
  const m = memorySchema.parse(memoryGolden);
  const c = m.composition;
  expect(c.usedBytes + c.cachedBytes + c.freeBytes).toBe(c.totalBytes);
  expect(m.pressure).toBe('warning');
  expect(m.topApps[0].bytes).toBeGreaterThanOrEqual(m.topApps[1].bytes);
});

test('deep report and drill rows', () => {
  expect(
    deepReportSchema.parse({
      entries: [{ label: 'User: arpit', why: 'x', bytes: 12, flagged: true }],
      causes: [{ bytes: 12, text: 't', fix: 'f' }],
    }).entries[0].flagged,
  ).toBe(true);
  expect(drillSchema.parse([{ name: 'Caches', bytes: 3 }])).toHaveLength(1);
});

test('parses rich deepReportSchema with categories and sub-items', () => {
  const sample = {
    entries: [{ label: 'User: arpit', why: 'x', bytes: 12, flagged: true }],
    causes: [{ bytes: 12, text: 't', fix: 'f' }],
    categories: [
      {
        id: 'snapshots_purgeable',
        title: 'Snapshots & Purgeable',
        subtitle: 'APFS copy-on-write snapshots and macOS evictable caches',
        totalBytes: 52_000_000_000,
        percentageOfVolume: 21.5,
        severity: 'actionable',
        permissionBlockedCount: 0,
        subItems: [
          {
            name: 'com.apple.TimeMachine.2026-10-24-220511.local',
            path: 'com.apple.TimeMachine.2026-10-24-220511.local',
            bytes: 12_000_000_000,
            kind: 'time_machine',
            isDeletable: true,
          },
          {
            name: 'macOS Purgeable Cache',
            path: 'macOS Purgeable Cache',
            bytes: 40_000_000_000,
            kind: 'cache',
            isDeletable: false,
          },
        ],
        availableActions: ['thin_snapshots'],
      },
    ],
    purgeableBytes: 40_000_000_000,
    permissionDeniedPaths: ['/Library/Application Support/com.apple.TCC'],
    totalDataUsedBytes: 240_000_000_000,
    scanDurationMs: 4200,
  };
  const parsed = deepReportSchema.parse(sample);
  expect(parsed.categories).toHaveLength(1);
  expect(parsed.categories?.[0].subItems).toHaveLength(2);
  expect(parsed.categories?.[0].severity).toBe('actionable');
  expect(parsed.categories?.[0].availableActions).toContain('thin_snapshots');
  expect(parsed.purgeableBytes).toBe(40_000_000_000);
  expect(parsed.permissionDeniedPaths).toContain('/Library/Application Support/com.apple.TCC');
  expect(deepActionSchema.safeParse('open_users_settings').success).toBe(true);
  expect(deepActionSchema.safeParse('open_full_disk_access').success).toBe(true);
  expect(deepActionSchema.safeParse('users_and_groups').success).toBe(false);
  expect(deepActionSchema.safeParse('grant_fda').success).toBe(false);
  expect(deepActionSchema.safeParse('purge_cache').success).toBe(false);
});

test('parses ghostScanReportSchema', () => {
  const sample = {
    leftovers: [
      {
        id: 'cache_com.test.app',
        name: 'com.test.app',
        bundleId: 'com.test.app',
        path: '/Users/test/Library/Caches/com.test.app',
        sizeBytes: 15_000_000,
        modifiedAt: 1729468800,
        kind: 'cache',
        isSafe: true,
      },
      {
        id: 'agent_orphan',
        name: 'orphan.plist',
        path: '/Users/test/Library/LaunchAgents/orphan.plist',
        sizeBytes: 1024,
        modifiedAt: 1729468800,
        kind: 'launch_agent',
        isSafe: true,
      },
    ],
    totalReclaimableBytes: 15_001_024,
    scanTimeEpoch: 1729468800,
  };
  const parsed = ghostScanReportSchema.parse(sample);
  expect(parsed.leftovers).toHaveLength(2);
  expect(parsed.totalReclaimableBytes).toBe(15_001_024);
  expect(parsed.leftovers[0].isSafe).toBe(true);
});

test('parses energyReportSchema', () => {
  const sample = {
    powerSource: 'battery',
    isCharging: false,
    batteryPercent: 82,
    processes: [
      {
        pid: 1234,
        name: 'vite',
        category: 'watcher',
        idleWakeups: 450,
        interruptWakeups: 120,
        cpuTimeMs: 15000,
        diskWriteBytes: 2_048_000,
        energyImpactScore: 65.5,
      },
    ],
    unpluggedSuggestion: {
      message: 'On battery: 1 background service waking CPU often.',
      candidatePids: [1234],
      candidateNames: ['vite'],
    },
  };
  const parsed = energyReportSchema.parse(sample);
  expect(parsed.powerSource).toBe('battery');
  expect(parsed.processes[0].idleWakeups).toBe(450);
  expect(parsed.unpluggedSuggestion?.candidateNames).toContain('vite');
});

test('parses trendsReportSchema', () => {
  const sample = {
    records: [
      {
        date: '2026-10-14',
        timestamp: 1728864000,
        freeDiskBytes: 50_000_000_000,
        totalDiskBytes: 500_000_000_000,
        swapUsedBytes: 0,
        categories: { caches: 5_000_000_000 },
        topDirectories: { '/Users/test/Library/Caches': 5_000_000_000 },
      },
    ],
    weeklyFreeDeltaBytes: -2_000_000_000,
    freeDelta24h: -500_000_000,
    freeDelta7d: -2_000_000_000,
    freeDelta30d: -8_000_000_000,
    biggestGrowers: [
      {
        category: 'caches',
        deltaBytes: 1_000_000_000,
        currentBytes: 5_000_000_000,
      },
    ],
    topDirectoryGrowers: [
      {
        path: '/Users/test/Projects/demo',
        deltaBytes: 4_000_000_000,
        currentBytes: 6_000_000_000,
      },
    ],
  };
  const parsed = trendsReportSchema.parse(sample);
  expect(parsed.weeklyFreeDeltaBytes).toBe(-2_000_000_000);
  expect(parsed.freeDelta24h).toBe(-500_000_000);
  expect(parsed.freeDelta7d).toBe(-2_000_000_000);
  expect(parsed.freeDelta30d).toBe(-8_000_000_000);
  expect(parsed.biggestGrowers[0].category).toBe('caches');
  expect(parsed.topDirectoryGrowers[0].path).toBe('/Users/test/Projects/demo');
  expect(parsed.topDirectoryGrowers[0].deltaBytes).toBe(4_000_000_000);
});

test('parses duplicateReportSchema', () => {
  const sample = {
    groups: [
      {
        hash: 'b3_sample_hash_123',
        sizeBytes: 5_000_000,
        files: [
          {
            path: '/Users/test/Downloads/installer.dmg',
            sizeBytes: 5_000_000,
            modifiedAt: 1729468800,
            isHardlink: false,
            isClone: false,
          },
          {
            path: '/Users/test/Desktop/installer (1).dmg',
            sizeBytes: 5_000_000,
            modifiedAt: 1729468800,
            isHardlink: false,
            isClone: true,
          },
        ],
        reclaimableBytes: 0,
      },
    ],
    totalReclaimableBytes: 0,
    scannedFilesCount: 42,
  };
  const parsed = duplicateReportSchema.parse(sample);
  expect(parsed.groups).toHaveLength(1);
  expect(parsed.groups[0].files[1].isClone).toBe(true);
  expect(parsed.totalReclaimableBytes).toBe(0);
});

test('parses largeFileEntrySchema and uninstallerReportSchema', () => {
  const file = largeFileEntrySchema.parse({
    nodeId: 42,
    name: 'archive.tar.gz',
    path: '/Users/test/archive.tar.gz',
    allocatedBytes: 2_000_000_000,
    apparentBytes: 2_000_000_000,
    mtime: 1729468800,
    atime: 1729468800,
    category: 'downloads',
    safety: 'personal',
    dataless: false,
    compressed: false,
  });
  expect(file.allocatedBytes).toBe(2_000_000_000);

  const uninstaller = uninstallerReportSchema.parse({
    apps: [
      {
        name: 'DemoApp',
        bundleId: 'com.demo.app',
        appPath: '/Applications/DemoApp.app',
        version: '1.0',
        isSystem: false,
        bundleSizeBytes: 100_000_000,
        totalSizeBytes: 150_000_000,
        artifacts: [
          {
            path: '/Applications/DemoApp.app',
            kind: 'bundle',
            sizeBytes: 100_000_000,
            isSafe: true,
          },
          {
            path: '/Users/test/Library/Caches/com.demo.app',
            kind: 'caches',
            sizeBytes: 50_000_000,
            isSafe: true,
          },
        ],
      },
    ],
    totalReclaimableBytes: 150_000_000,
  });
  expect(uninstaller.apps).toHaveLength(1);
  expect(uninstaller.apps[0].artifacts).toHaveLength(2);
});

test('parses indexSummarySchema and indexChildrenPageSchema', () => {
  const summary = indexSummarySchema.parse({
    generation: 1,
    indexedAt: 1792435438,
    durationMs: 420,
    rootId: 0,
    homeId: 2,
    nodeCount: 1200,
    fileCount: 980,
    dirCount: 220,
    totalCapacityBytes: 500_000_000_000,
    usedBytes: 240_000_000_000,
    freeBytes: 260_000_000_000,
    purgeableBytes: 12_000_000_000,
    snapshotCount: 2,
    indexedAllocatedBytes: 190_000_000_000,
    indexedApparentBytes: 210_000_000_000,
    datalessBytes: 5_000_000_000,
    compressedFiles: 112,
    hardlinkSavedBytes: 3_200_000_000,
    systemVolumesBytes: 28_000_000_000,
    unindexedOtherBytes: 22_000_000_000,
    categories: [
      {
        category: 'projects',
        id: 'projects',
        label: 'Projects & Code',
        allocatedBytes: 64_000_000_000,
        apparentBytes: 68_000_000_000,
        datalessBytes: 0,
        cleanableBytes: 18_000_000_000,
        itemCount: 410,
      },
    ],
    lockedPaths: [{ path: '/Users/me/Library/Mail', reason: 'full_disk_access' }],
    hasFullDiskAccess: false,
    partial: false,
  });
  expect(summary.homeId).toBe(2);

  const page = indexChildrenPageSchema.parse({
    parent: {
      id: 2,
      parentId: 1,
      name: 'me',
      path: '/Users/me',
      kind: 'dir',
      category: 'other',
      safety: 'personal',
      ruleId: null,
      allocatedBytes: 120_000_000_000,
      apparentBytes: 130_000_000_000,
      exclusiveBytes: 118_000_000_000,
      sharedBytes: 2_000_000_000,
      datalessBytes: 0,
      itemCount: 800,
      mtime: 1792435000,
      atime: 1792435000,
      compressed: false,
      dataless: false,
      sparse: false,
      protected: false,
      hardlinked: false,
      hasChildren: true,
    },
    breadcrumbs: [
      { id: 0, name: '/', path: '/' },
      { id: 2, name: 'me', path: '/Users/me' },
    ],
    children: [],
    totalChildren: 0,
    offset: 0,
    limit: 100,
    hasMore: false,
  });
  expect(page.parent.name).toBe('me');

  // Verify nullable summary contract when no index scan has run yet
  expect(indexSummarySchema.nullable().parse(null)).toBeNull();
  expect(() => indexSummarySchema.parse(null)).toThrow();
});
