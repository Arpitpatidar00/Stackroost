import { z } from 'zod';

/** Field-for-field mirrors of the Rust DTOs in `src-tauri/src/maclean/`. */

export const SCAN_PROGRESS_EVENT = 'maclean://progress';
export const INDEX_PROGRESS_EVENT = 'maclean://index-progress';
export const INDEX_READY_EVENT = 'maclean://index-ready';
export const CLEAN_EVENT = 'maclean://clean';

export const progressSchema = z.object({ label: z.string(), done: z.number(), total: z.number() });
export type ScanProgress = z.infer<typeof progressSchema>;

export const cleanEventSchema = z.object({
  id: z.string(),
  state: z.enum(['running', 'done', 'error']),
  message: z.string(),
});
export type CleanEvent = z.infer<typeof cleanEventSchema>;

const cleanItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  bytes: z.number(),
  skip: z.string().nullable(),
  defaultSelected: z.boolean(),
  note: z.string().nullable(),
  detail: z.array(z.string()),
  safetyClass: z
    .enum(['safe_cache', 'rebuildable', 'container_vm', 'sdk', 'ai_model', 'personal', 'protected'])
    .optional()
    .default('safe_cache'),
  rebuildCost: z.string().nullable().optional(),
});
export type CleanItem = z.infer<typeof cleanItemSchema>;

export const reportSchema = z.object({
  scannedAt: z.number(),
  scanMs: z.number(),
  disk: z.object({
    totalBytes: z.number(),
    usedBytes: z.number(),
    freeBytes: z.number(),
    dataUsedBytes: z.number(),
  }),
  map: z.array(
    z.object({ id: z.string(), label: z.string(), bytes: z.number(), note: z.string().nullable() }),
  ),
  volumes: z.array(
    z.object({
      role: z.string(),
      label: z.string(),
      why: z.string(),
      bytes: z.number(),
      oversized: z.boolean(),
    }),
  ),
  causes: z.array(z.object({ bytes: z.number().nullable(), text: z.string(), fix: z.string() })),
  items: z.array(cleanItemSchema),
  insights: z.array(z.object({ id: z.string(), text: z.string(), detail: z.array(z.string()) })),
  largeFiles: z.array(z.object({ path: z.string(), bytes: z.number() })),
});
export type StorageReport = z.infer<typeof reportSchema>;

export const cleanResultSchema = z.object({
  atEpoch: z.number(),
  freedBytes: z.number(),
  items: z.array(
    z.object({ id: z.string(), label: z.string(), ok: z.boolean(), message: z.string() }),
  ),
});
export type CleanResult = z.infer<typeof cleanResultSchema>;

export const rulesSchema = z.object({
  protectedNames: z.array(z.string()),
  projectRoots: z.array(z.string()),
  nextIdleDays: z.number(),
  logAgeDays: z.number(),
  staleNodeModulesDays: z.number(),
});
export type CleanRules = z.infer<typeof rulesSchema>;

export const journalSchema = z.array(
  z.object({
    atEpoch: z.number(),
    items: z.array(z.string()),
    freedBytes: z.number(),
    errors: z.array(z.string()),
    auto: z.boolean(),
  }),
);
export type CleanJournal = z.infer<typeof journalSchema>;

export const memorySchema = z.object({
  sampledAtMs: z.number(),
  composition: z.object({
    totalBytes: z.number(),
    appBytes: z.number(),
    wiredBytes: z.number(),
    compressedBytes: z.number(),
    cachedBytes: z.number(),
    freeBytes: z.number(),
    usedBytes: z.number(),
  }),
  pressure: z.enum(['normal', 'warning', 'critical', 'unknown']),
  swapTotalBytes: z.number(),
  swapUsedBytes: z.number(),
  swapoutBytesPerSec: z.number().nullable(),
  uptimeSecs: z.number(),
  restartSuggested: z.boolean(),
  topApps: z.array(z.object({ name: z.string(), processes: z.number(), bytes: z.number() })),
});
export type MemoryReport = z.infer<typeof memorySchema>;

const causeSchema = z.object({ bytes: z.number().nullable(), text: z.string(), fix: z.string() });

export const deepSubItemSchema = z.object({
  name: z.string(),
  path: z.string(),
  bytes: z.number(),
  isDeletable: z.boolean(),
  kind: z.string(),
});
export type DeepSubItem = z.infer<typeof deepSubItemSchema>;

export const deepActionSchema = z.enum([
  'thin_snapshots',
  'delete_snapshot',
  'open_full_disk_access',
  'open_users_settings',
  'reveal',
  'clean',
]);
export type DeepAction = z.infer<typeof deepActionSchema>;

export const deepCategorySchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string(),
  totalBytes: z.number(),
  percentageOfVolume: z.number(),
  severity: z.enum(['normal', 'warning', 'actionable']),
  permissionBlockedCount: z.number().default(0),
  subItems: z.array(deepSubItemSchema).default([]),
  availableActions: z.array(deepActionSchema).default([]),
});
export type DeepCategory = z.infer<typeof deepCategorySchema>;

export const deepReportSchema = z.object({
  categories: z.array(deepCategorySchema).optional(),
  entries: z.array(
    z.object({ label: z.string(), why: z.string(), bytes: z.number(), flagged: z.boolean() }),
  ),
  causes: z.array(causeSchema),
  totalDataUsedBytes: z.number().optional(),
  purgeableBytes: z.number().optional(),
  permissionDeniedPaths: z.array(z.string()).optional(),
  fullDiskAccess: z.boolean().optional(),
});
export type DeepReport = z.infer<typeof deepReportSchema>;

export const drillSchema = z.array(z.object({ name: z.string(), bytes: z.number() }));

// --- Phase 9: Mac Health Schemas ---

export const ghostKindSchema = z.enum([
  'cache',
  'preference',
  'saved_state',
  'http_storage',
  'launch_agent',
  'possible_app_support',
]);
export type GhostKind = z.infer<typeof ghostKindSchema>;

export const ghostLeftoverSchema = z.object({
  id: z.string(),
  name: z.string(),
  bundleId: z.string().nullable().optional(),
  path: z.string(),
  sizeBytes: z.number(),
  modifiedAt: z.number(),
  kind: ghostKindSchema,
  isSafe: z.boolean(),
});
export type GhostLeftover = z.infer<typeof ghostLeftoverSchema>;

export const ghostScanReportSchema = z.object({
  leftovers: z.array(ghostLeftoverSchema),
  totalReclaimableBytes: z.number(),
  scanTimeEpoch: z.number(),
});
export type GhostScanReport = z.infer<typeof ghostScanReportSchema>;

export const energyProcessSchema = z.object({
  pid: z.number(),
  name: z.string(),
  category: z.string(),
  idleWakeups: z.number(),
  interruptWakeups: z.number(),
  cpuTimeMs: z.number(),
  diskWriteBytes: z.number(),
  energyImpactScore: z.number(),
});
export type EnergyProcess = z.infer<typeof energyProcessSchema>;

export const unpluggedSuggestionSchema = z.object({
  message: z.string(),
  candidatePids: z.array(z.number()),
  candidateNames: z.array(z.string()),
});
export type UnpluggedSuggestion = z.infer<typeof unpluggedSuggestionSchema>;

export const energyReportSchema = z.object({
  powerSource: z.string(),
  isCharging: z.boolean(),
  batteryPercent: z.number().nullable().optional(),
  processes: z.array(energyProcessSchema),
  unpluggedSuggestion: unpluggedSuggestionSchema.nullable().optional(),
});
export type EnergyReport = z.infer<typeof energyReportSchema>;

export const trendRecordSchema = z.object({
  date: z.string(),
  timestamp: z.number(),
  freeDiskBytes: z.number(),
  totalDiskBytes: z.number(),
  swapUsedBytes: z.number(),
  categories: z.record(z.string(), z.number()),
  topDirectories: z.record(z.string(), z.number()).optional().default({}),
});
export type TrendRecord = z.infer<typeof trendRecordSchema>;

export const categoryDeltaSchema = z.object({
  category: z.string(),
  deltaBytes: z.number(),
  currentBytes: z.number(),
});
export type CategoryDelta = z.infer<typeof categoryDeltaSchema>;

export const directoryGrowthDeltaSchema = z.object({
  path: z.string(),
  deltaBytes: z.number(),
  currentBytes: z.number(),
});
export type DirectoryGrowthDelta = z.infer<typeof directoryGrowthDeltaSchema>;

export const trendsReportSchema = z.object({
  records: z.array(trendRecordSchema),
  weeklyFreeDeltaBytes: z.number(),
  freeDelta24h: z.number().nullable().optional(),
  freeDelta7d: z.number().nullable().optional(),
  freeDelta30d: z.number().nullable().optional(),
  biggestGrowers: z.array(categoryDeltaSchema),
  topDirectoryGrowers: z.array(directoryGrowthDeltaSchema).optional().default([]),
});
export type TrendsReport = z.infer<typeof trendsReportSchema>;

export const duplicateFileSchema = z.object({
  path: z.string(),
  sizeBytes: z.number(),
  modifiedAt: z.number(),
  isHardlink: z.boolean().optional().default(false),
  isClone: z.boolean().optional().default(false),
});
export type DuplicateFile = z.infer<typeof duplicateFileSchema>;

export const duplicateGroupSchema = z.object({
  hash: z.string(),
  sizeBytes: z.number(),
  files: z.array(duplicateFileSchema),
  reclaimableBytes: z.number().optional().default(0),
});
export type DuplicateGroup = z.infer<typeof duplicateGroupSchema>;

export const duplicateReportSchema = z.object({
  groups: z.array(duplicateGroupSchema),
  totalReclaimableBytes: z.number(),
  scannedFilesCount: z.number(),
});
export type DuplicateReport = z.infer<typeof duplicateReportSchema>;

export const appArtifactKindSchema = z.enum([
  'bundle',
  'application_support',
  'caches',
  'preferences',
  'containers',
  'group_containers',
  'saved_state',
  'http_storage',
  'web_kit',
  'launch_agent',
  'logs',
]);
export type AppArtifactKind = z.infer<typeof appArtifactKindSchema>;

export const appArtifactSchema = z.object({
  path: z.string(),
  kind: appArtifactKindSchema,
  sizeBytes: z.number(),
  isSafe: z.boolean(),
});
export type AppArtifact = z.infer<typeof appArtifactSchema>;

export const installedAppSchema = z.object({
  name: z.string(),
  bundleId: z.string(),
  appPath: z.string(),
  version: z.string().nullable().optional(),
  isSystem: z.boolean(),
  bundleSizeBytes: z.number(),
  totalSizeBytes: z.number(),
  artifacts: z.array(appArtifactSchema),
});
export type InstalledApp = z.infer<typeof installedAppSchema>;

export const uninstallerReportSchema = z.object({
  apps: z.array(installedAppSchema),
  totalReclaimableBytes: z.number(),
});
export type UninstallerReport = z.infer<typeof uninstallerReportSchema>;

export const safetyClassSchema = z.enum([
  'safe_cache',
  'rebuildable',
  'container_vm',
  'sdk',
  'ai_model',
  'personal',
  'protected',
]);
export type SafetyClass = z.infer<typeof safetyClassSchema>;

export const storageCategorySchema = z.enum([
  'applications',
  'projects',
  'library_caches',
  'library_app_data',
  'containers_vms',
  'dev_toolchains',
  'mobile_sdks',
  'ai_models',
  'homebrew',
  'downloads',
  'documents_media',
  'trash',
  'system_data',
  'other',
]);
export type StorageCategory = z.infer<typeof storageCategorySchema>;

export const nodeKindSchema = z.enum([
  'dir',
  'file',
  'symlink',
  'package',
  'locked',
  'mount_boundary',
]);
export type NodeKind = z.infer<typeof nodeKindSchema>;

export const childrenSortSchema = z.enum([
  'allocated_desc',
  'apparent_desc',
  'name_asc',
  'mtime_desc',
  'mtime_asc',
]);
export type ChildrenSort = z.infer<typeof childrenSortSchema>;

export const indexNodeSummarySchema = z.object({
  id: z.number(),
  parentId: z.number().nullable(),
  name: z.string(),
  path: z.string(),
  kind: nodeKindSchema,
  category: storageCategorySchema,
  safety: safetyClassSchema,
  ruleId: z.string().nullable(),
  allocatedBytes: z.number(),
  apparentBytes: z.number(),
  exclusiveBytes: z.number(),
  sharedBytes: z.number(),
  datalessBytes: z.number(),
  itemCount: z.number(),
  mtime: z.number(),
  atime: z.number(),
  compressed: z.boolean(),
  dataless: z.boolean(),
  sparse: z.boolean(),
  protected: z.boolean(),
  hardlinked: z.boolean(),
  hasChildren: z.boolean(),
});
export type IndexNodeSummary = z.infer<typeof indexNodeSummarySchema>;

export const indexBreadcrumbSchema = z.object({
  id: z.number(),
  name: z.string(),
  path: z.string(),
});
export type IndexBreadcrumb = z.infer<typeof indexBreadcrumbSchema>;

export const indexChildrenPageSchema = z.object({
  parent: indexNodeSummarySchema,
  breadcrumbs: z.array(indexBreadcrumbSchema),
  children: z.array(indexNodeSummarySchema),
  totalChildren: z.number(),
  offset: z.number(),
  limit: z.number(),
  hasMore: z.boolean(),
});
export type IndexChildrenPage = z.infer<typeof indexChildrenPageSchema>;

export const largeFileEntrySchema = z.object({
  nodeId: z.number(),
  name: z.string(),
  path: z.string(),
  allocatedBytes: z.number(),
  apparentBytes: z.number(),
  mtime: z.number(),
  atime: z.number(),
  category: storageCategorySchema,
  safety: safetyClassSchema,
  dataless: z.boolean(),
  compressed: z.boolean(),
});
export type LargeFileEntry = z.infer<typeof largeFileEntrySchema>;

export const lockedEntrySchema = z.object({
  path: z.string(),
  reason: z.string(),
});
export type LockedEntry = z.infer<typeof lockedEntrySchema>;

export const categoryTotalSchema = z.object({
  category: storageCategorySchema,
  id: z.string(),
  label: z.string(),
  allocatedBytes: z.number(),
  apparentBytes: z.number(),
  datalessBytes: z.number(),
  cleanableBytes: z.number(),
  itemCount: z.number(),
});
export type CategoryTotal = z.infer<typeof categoryTotalSchema>;

export const indexProgressSchema = z.object({
  generation: z.number(),
  phase: z.string(),
  filesScanned: z.number(),
  dirsScanned: z.number(),
  allocatedBytes: z.number(),
  currentPath: z.string(),
  elapsedMs: z.number(),
});
export type IndexProgress = z.infer<typeof indexProgressSchema>;

export const indexSummarySchema = z.object({
  generation: z.number(),
  indexedAt: z.number(),
  durationMs: z.number(),
  rootId: z.number(),
  homeId: z.number().nullable(),
  nodeCount: z.number(),
  fileCount: z.number(),
  dirCount: z.number(),
  totalCapacityBytes: z.number(),
  usedBytes: z.number(),
  freeBytes: z.number(),
  purgeableBytes: z.number(),
  snapshotCount: z.number(),
  indexedAllocatedBytes: z.number(),
  indexedApparentBytes: z.number(),
  datalessBytes: z.number(),
  compressedFiles: z.number(),
  hardlinkSavedBytes: z.number(),
  systemVolumesBytes: z.number(),
  unindexedOtherBytes: z.number(),
  categories: z.array(categoryTotalSchema),
  lockedPaths: z.array(lockedEntrySchema),
  hasFullDiskAccess: z.boolean(),
  partial: z.boolean(),
});
export type IndexSummary = z.infer<typeof indexSummarySchema>;
