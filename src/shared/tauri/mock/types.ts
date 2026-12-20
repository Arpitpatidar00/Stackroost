import type { ZodType } from 'zod';
import type { CmdName } from '../commands';
import type { IpcErrorKind } from '../ipc-error';
import type { AppContext } from '../schemas';
import type { LicenseStatus } from '@/shared/license/license.schema';
import type { VersionStatus } from '@/features/forceUpdate/api/versionPolicy.schema';
import type { ConsentRecord, NetDestination } from '@/shared/privacy/privacy.schema';
import type { ServiceDto } from '@/shared/brew/schemas';

export type ScenarioName = 'default' | 'empty' | 'errors' | 'locked' | 'large' | 'outdated';

export interface MockErrorSpec {
  kind: IpcErrorKind;
  message: string;
  detail?: string;
}

export interface MockCallRecord {
  cmd: string;
  args: unknown;
  at: number;
}

export interface MockState {
  scenario: ScenarioName;
  errorMode: boolean;
  appContext: AppContext;
  license: LicenseStatus;
  versionPolicy: VersionStatus;
  consent: ConsentRecord[];
  netDestinations: NetDestination[];
  services: ServiceDto[];
  // Domain bags typed as unknown[] / Record<string, unknown> so each domain owns its shape
  // while remaining inspectable and settable via window.__SR_MOCK__.set(key, val).
  packages: Record<string, unknown>[];
  outdatedPackages: Record<string, unknown>[];
  pinnedPackages: string[];
  ports: Record<string, unknown>[];
  doctorFindings: Record<string, unknown>[];
  doctorJournal: Record<string, unknown>[];
  claudeInstalled: boolean;
  claudeProjects: Record<string, unknown>[];
  claudeSessions: Record<string, unknown>[];
  claudeArchived: Record<string, unknown>[];
  claudeSettings: Record<string, unknown>;
  macleanCategories: Record<string, unknown>[];
  macleanRules: Record<string, unknown>;
  macleanJournal: Record<string, unknown>[];
  macleanMemory: Record<string, unknown>;
  macleanAppData: Record<string, unknown>[];
  macleanProjects: Record<string, unknown>[];
  macleanPausedPids: number[];
  macleanTrends: Record<string, unknown>[];
  remoteState: Record<string, unknown>;
  remoteSnapshots: Record<string, unknown>;
  remoteTunnels: Record<string, unknown>[];
  /** Host ids with a live ControlMaster (remote_connect / remote_disconnect). */
  remoteConnected: string[];
  /** Dev-server pids stopped via projects_stop_process (hidden from profile.running). */
  projectStoppedPids: number[];
  remoteRunbooks: Record<string, unknown>[];
  remoteDeploys: Record<string, unknown>[];
  dockerRuntime: Record<string, unknown>;
  dockerContainers: Record<string, unknown>[];
  dbConnections: Record<string, unknown>[];
  dbGroups: Record<string, unknown>[];
  dbDiscovered: Record<string, unknown>[];
  dbCustomMappings: Record<string, unknown>[];
  dbRejectedCandidates: Record<string, unknown>[];
  dbSnapshots: Record<string, unknown>[];
  kafkaClusters: Record<string, unknown>[];
  projects: Record<string, unknown>[];
  workspaces: Record<string, unknown>[];
  savedCommands: Record<string, unknown>[];
  uptimeMonitors: Record<string, unknown>[];
  secretFindings: Record<string, unknown>[];
  awsProfiles: string[];
  awsInstances: Record<string, unknown>[];
  awsBuckets: Record<string, unknown>[];
  awsCosts: Record<string, unknown>;
  backups: Record<string, unknown>[];
  networkInterfaces: Record<string, unknown>[];
  networkBandwidth: Record<string, unknown>[];
  hostsEntries: Record<string, unknown>[];
  chaosProxies: Record<string, unknown>[];
  iosDevices: Record<string, unknown>[];
  androidDevices: Record<string, unknown>[];
  releaseConfig: Record<string, unknown>;
  aiPricing: Record<string, unknown>[];
  diagErrors: Record<string, unknown>[];
  diskFree: Record<string, unknown>;
  detectedTools: Record<string, unknown>;
}

export interface MockEntry<T = unknown> {
  handler: (args: Record<string, unknown>, state: MockState) => T | Promise<T>;
  schema?: ZodType<T>;
  mutates?: true;
  /** Bootstrap commands (context, license) keep working in the `errors` scenario so the shell renders. */
  bootstrap?: true;
}

export type MockRegistry = Record<CmdName, MockEntry>;
