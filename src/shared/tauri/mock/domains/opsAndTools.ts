import { z } from 'zod';
import { CMD } from '../../commands';
import {
  dnsLookupResultSchema,
  propagationResultSchema,
  rdapResultSchema,
  sslCertResultSchema,
  uptimeMonitorSchema,
  uptimePingSchema,
} from '@/features/domains/api/domains.schema';
import { secretsScanResultSchema } from '@/features/secrets/api/secrets.schema';
import {
  awsCostReportSchema,
  ec2InstanceSchema,
  s3BucketSchema,
} from '@/features/cloud/api/cloud.schema';
import { backupRecordSchema } from '@/features/backups/api/backups.schema';
import {
  chaosProxyInfoSchema,
  hostEntrySchema,
  networkInfoSchema,
  processBandwidthSchema,
} from '@/features/network/api/network.schema';
import { androidAvdSchema, iosSimulatorSchema } from '@/features/devices/api/devices.schema';
import { projectReleaseConfigSchema } from '@/features/releases/api/releases.schema';
import {
  explainResponseSchema,
  ollamaStatusSchema,
  preparedPromptSchema,
} from '@/features/ai/api/ai.schema';
import type { MockEntry } from '../types';

export const opsAndToolHandlers = {
  [CMD.DOMAINS_LOOKUP_DNS]: {
    schema: dnsLookupResultSchema,
    handler: (args) => ({
      domain: String(args.domain ?? 'stackroost.dev'),
      records: [
        { recordType: 'A', value: '76.76.21.21', ttl: 300, raw: '76.76.21.21' },
        {
          recordType: 'CNAME',
          value: 'cname.vercel-dns.com',
          ttl: 300,
          raw: 'cname.vercel-dns.com',
        },
      ],
    }),
  },
  [CMD.DOMAINS_CHECK_SSL]: {
    schema: sslCertResultSchema,
    handler: (args) => ({
      domain: String(args.domain ?? 'stackroost.dev'),
      valid: true,
      issuer: "Let's Encrypt Authority X3",
      subject: 'CN=stackroost.dev',
      notBefore: '2026-08-01T00:00:00Z',
      notAfter: '2026-11-01T00:00:00Z',
      daysRemaining: 64,
      sans: ['stackroost.dev', '*.stackroost.dev'],
      error: null,
    }),
  },
  [CMD.DOMAINS_CHECK_RDAP]: {
    schema: rdapResultSchema,
    handler: (args) => ({
      domain: String(args.domain ?? 'stackroost.dev'),
      registrar: 'Namecheap Inc.',
      expirationDate: '2027-10-01T00:00:00Z',
      createdDate: '2024-10-01T00:00:00Z',
      updatedDate: '2026-09-15T00:00:00Z',
      status: ['clientTransferProhibited'],
      error: null,
    }),
  },
  [CMD.DOMAINS_CHECK_PROPAGATION]: {
    schema: propagationResultSchema,
    handler: (args) => ({
      domain: String(args.domain ?? 'stackroost.dev'),
      recordType: 'A',
      answers: [
        {
          resolver: '1.1.1.1',
          resolverName: 'Cloudflare',
          records: ['76.76.21.21'],
          latencyMs: 14,
        },
        { resolver: '8.8.8.8', resolverName: 'Google', records: ['76.76.21.21'], latencyMs: 18 },
      ],
    }),
  },
  [CMD.UPTIME_LIST_MONITORS]: {
    schema: z.array(uptimeMonitorSchema),
    handler: (_args, state) => state.uptimeMonitors as z.infer<typeof uptimeMonitorSchema>[],
  },
  [CMD.UPTIME_SAVE_MONITOR]: {
    mutates: true,
    schema: z.array(uptimeMonitorSchema),
    handler: (args, state) => {
      const monitor = (args.monitor as Record<string, unknown>) ?? {
        id: `mon-${Date.now()}`,
        name: 'New Monitor',
        url: 'https://example.com',
        intervalMins: 5,
        enabled: true,
        lastStatus: 200,
        lastLatencyMs: 25,
        isUp: true,
        uptimePercent24h: 100,
        history: [],
      };
      state.uptimeMonitors.push(monitor);
      return state.uptimeMonitors as z.infer<typeof uptimeMonitorSchema>[];
    },
  },
  [CMD.UPTIME_DELETE_MONITOR]: {
    mutates: true,
    schema: z.array(uptimeMonitorSchema),
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.uptimeMonitors = state.uptimeMonitors.filter((m) => m.id !== id);
      return state.uptimeMonitors as z.infer<typeof uptimeMonitorSchema>[];
    },
  },
  [CMD.UPTIME_PING_NOW]: {
    mutates: true,
    schema: uptimePingSchema,
    handler: () => ({
      timestamp: Math.floor(Date.now() / 1000),
      statusCode: 200,
      latencyMs: 32,
      isUp: true,
      error: null,
    }),
  },
  [CMD.SECRETS_SCAN_PROJECTS]: {
    schema: secretsScanResultSchema,
    handler: (_args, state) => ({
      scannedProjects: state.scenario === 'empty' ? 0 : 1,
      scannedFiles: state.scenario === 'empty' ? 0 : 42,
      findings: state.secretFindings as z.infer<typeof secretsScanResultSchema>['findings'],
    }),
  },
  [CMD.SECRETS_SCAN_HISTORY]: {
    schema: secretsScanResultSchema,
    handler: () => ({
      scannedProjects: 1,
      scannedFiles: 10,
      findings: [],
    }),
  },
  [CMD.AWS_LIST_PROFILES]: {
    schema: z.array(z.string()),
    handler: (_args, state) => state.awsProfiles,
  },
  [CMD.AWS_LIST_EC2_INSTANCES]: {
    schema: z.array(ec2InstanceSchema),
    handler: (_args, state) => state.awsInstances as z.infer<typeof ec2InstanceSchema>[],
  },
  [CMD.AWS_INSTANCE_ACTION]: {
    mutates: true,
    schema: z.string(),
    handler: (args, state) => {
      const id = String(args.instanceId ?? '');
      const action = String(args.action ?? '');
      const inst = state.awsInstances.find((i) => i.id === id);
      if (inst) {
        if (action === 'start') inst.state = 'running';
        if (action === 'stop') inst.state = 'stopped';
      }
      return 'Action completed successfully';
    },
  },
  [CMD.AWS_GET_COSTS]: {
    schema: awsCostReportSchema,
    handler: (_args, state) => state.awsCosts as z.infer<typeof awsCostReportSchema>,
  },
  [CMD.AWS_LIST_S3_BUCKETS]: {
    schema: z.array(s3BucketSchema),
    handler: (_args, state) => state.awsBuckets as z.infer<typeof s3BucketSchema>[],
  },
  [CMD.BACKUP_CREATE_DB]: {
    mutates: true,
    schema: backupRecordSchema,
    // Rust: backup_create_db(config: BackupConfig) -> BackupRecord
    handler: (args, state) => {
      const config = (args.config as Record<string, unknown>) ?? {};
      const database = String(config.database ?? 'postgres');
      const dir = String(
        config.destinationDir ?? '~/Library/Application Support/Stackroost/backups',
      );
      const rec = {
        id: `bk-${Date.now()}`,
        sourceType: `${String(config.engine ?? 'postgres')}_${String(config.source ?? 'local')}`,
        sourceName: database,
        targetFile: `${dir}/${database}.sql.gz`,
        sizeBytes: 204800,
        createdAt: Math.floor(Date.now() / 1000),
        status: 'success',
      };
      state.backups.unshift(rec);
      return rec;
    },
  },
  [CMD.BACKUP_LIST_HISTORY]: {
    schema: z.array(backupRecordSchema),
    handler: (_args, state) => state.backups as z.infer<typeof backupRecordSchema>[],
  },
  [CMD.BACKUP_DELETE]: {
    mutates: true,
    schema: z.array(backupRecordSchema),
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.backups = state.backups.filter((b) => b.id !== id);
      return state.backups as z.infer<typeof backupRecordSchema>[];
    },
  },
  [CMD.BACKUP_ENV_FILES]: {
    mutates: true,
    schema: backupRecordSchema,
    handler: (args, state) => {
      const projectPath = String(args.projectPath ?? '~/code/app');
      const name = projectPath.split('/').filter(Boolean).pop() ?? 'project';
      const rec = {
        id: `bk-env-${Date.now()}`,
        sourceType: 'env_files',
        sourceName: name,
        targetFile: `~/Library/Application Support/Stackroost/backups/${name}-env.tar.gz`,
        sizeBytes: 4096,
        createdAt: Math.floor(Date.now() / 1000),
        status: 'success',
      };
      state.backups.unshift(rec);
      return rec;
    },
  },
  [CMD.NETWORK_GET_INTERFACES]: {
    schema: networkInfoSchema,
    handler: (_args, state) =>
      (state.networkInterfaces[0] ?? {
        primaryInterface: 'en0',
        ipv4Address: '192.168.1.150',
        ipv6Address: null,
        dnsServers: ['1.1.1.1'],
      }) as z.infer<typeof networkInfoSchema>,
  },
  [CMD.NETWORK_GET_BANDWIDTH]: {
    schema: z.array(processBandwidthSchema),
    handler: (_args, state) => state.networkBandwidth as z.infer<typeof processBandwidthSchema>[],
  },
  [CMD.NETWORK_FLUSH_DNS]: {
    mutates: true,
    schema: z.string(),
    handler: () => 'DNS cache flushed',
  },
  [CMD.NETWORK_GET_HOSTS]: {
    schema: z.array(hostEntrySchema),
    handler: (_args, state) => state.hostsEntries as z.infer<typeof hostEntrySchema>[],
  },
  [CMD.NETWORK_SAVE_HOSTS]: {
    mutates: true,
    handler: (args, state) => {
      if (Array.isArray(args.entries)) {
        state.hostsEntries = args.entries as Record<string, unknown>[];
      }
    },
  },
  [CMD.NETWORK_RESTORE_HOSTS]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.CHAOS_START_PROXY]: {
    mutates: true,
    schema: chaosProxyInfoSchema,
    handler: (args, state) => {
      const proxy = {
        id: `chaos-${Date.now()}`,
        targetPort: Number(args.targetPort ?? 8000),
        chaosPort: Number(args.chaosPort ?? 8001),
        profile: (args.profile as { latencyMs: number; dropRatePct: number; reject: boolean }) ?? {
          latencyMs: 100,
          dropRatePct: 0,
          reject: false,
        },
        active: true,
      };
      state.chaosProxies.push(proxy);
      return proxy;
    },
  },
  [CMD.CHAOS_STOP_PROXY]: {
    mutates: true,
    handler: (args, state) => {
      const id = String(args.id ?? '');
      state.chaosProxies = state.chaosProxies.filter((p) => p.id !== id);
    },
  },
  [CMD.CHAOS_LIST_PROXIES]: {
    schema: z.array(chaosProxyInfoSchema),
    handler: (_args, state) => state.chaosProxies as z.infer<typeof chaosProxyInfoSchema>[],
  },
  [CMD.CHAOS_SIMULATE]: {
    mutates: true,
    schema: z.boolean(),
    handler: () => true,
  },
  [CMD.DEVICES_LIST_IOS]: {
    schema: z.array(iosSimulatorSchema),
    handler: (_args, state) => state.iosDevices as z.infer<typeof iosSimulatorSchema>[],
  },
  [CMD.DEVICES_CONTROL_IOS]: {
    mutates: true,
    schema: z.string(),
    handler: (args, state) => {
      const udid = String(args.udid ?? '');
      const action = String(args.action ?? '');
      const dev = state.iosDevices.find((d) => d.udid === udid);
      if (dev) {
        if (action === 'boot') dev.state = 'Booted';
        if (action === 'shutdown') dev.state = 'Shutdown';
      }
      return 'Simulator command executed';
    },
  },
  [CMD.DEVICES_LIST_ANDROID]: {
    schema: z.array(androidAvdSchema),
    handler: (_args, state) => state.androidDevices as z.infer<typeof androidAvdSchema>[],
  },
  [CMD.DEVICES_LAUNCH_ANDROID]: {
    mutates: true,
    schema: z.string(),
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const dev = state.androidDevices.find((d) => d.name === name);
      if (dev) dev.running = true;
      return 'AVD launched';
    },
  },
  [CMD.DEVICES_GET_LOGCAT]: {
    schema: z.array(z.string()),
    handler: () => ['10-28 10:00:00.000 I/ActivityManager: Displayed com.stackroost/.MainActivity'],
  },
  [CMD.DEVICES_INSTALL_APK]: {
    mutates: true,
    schema: z.string(),
    handler: () => 'APK installed successfully',
  },
  [CMD.RELEASES_DETECT_CONFIG]: {
    schema: projectReleaseConfigSchema,
    handler: (_args, state) => state.releaseConfig as z.infer<typeof projectReleaseConfigSchema>,
  },
  [CMD.AI_CHECK_OLLAMA]: {
    schema: ollamaStatusSchema,
    handler: () => ({ online: false, models: [], endpoint: 'http://127.0.0.1:11434' }),
  },
  [CMD.AI_PREPARE_PROMPT]: {
    schema: preparedPromptSchema,
    handler: (args) => ({
      prompt: `Explain: ${String(args.prompt ?? '')}`,
      notice: 'Secrets redacted before local inference',
    }),
  },
  [CMD.AI_EXPLAIN]: {
    mutates: true,
    schema: explainResponseSchema,
    handler: () => ({
      explanation: 'Mock AI explanation',
      model: 'llama3.2',
    }),
  },
  [CMD.AI_GET_MODEL_PRICING]: {
    schema: z.array(z.record(z.string(), z.unknown())),
    handler: (_args, state) => state.aiPricing,
  },
  [CMD.AI_SAVE_MODEL_PRICING]: {
    mutates: true,
    handler: (args, state) => {
      if (Array.isArray(args.pricing)) state.aiPricing = args.pricing as Record<string, unknown>[];
    },
  },
} satisfies Record<string, MockEntry>;
