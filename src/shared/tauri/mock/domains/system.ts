import { z } from 'zod';
import { CMD } from '../../commands';
import { appContextSchema } from '../../schemas';
import { licenseStatusSchema } from '@/shared/license/license.schema';
import { consentRecordSchema, netDestinationSchema } from '@/shared/privacy/privacy.schema';
import { aboutInfoSchema, errorEntrySchema } from '@/features/settings/api/diag.schema';
import { updateCheckResultSchema } from '@/features/blueprint/api/blueprint.schema';
import { versionStatusSchema } from '@/features/forceUpdate/api/versionPolicy.schema';
import { detectedToolSchema } from '@/shared/tools/useDetectedTools';
import { IpcError } from '../../ipc-error';
import type { MockEntry } from '../types';

export const systemHandlers = {
  [CMD.GET_APP_CONTEXT]: {
    bootstrap: true,
    schema: appContextSchema,
    handler: (_args, state) => state.appContext,
  },
  [CMD.LICENSE_STATUS]: {
    bootstrap: true,
    schema: licenseStatusSchema,
    handler: (_args, state) => state.license,
  },
  [CMD.LICENSE_ACTIVATE]: {
    mutates: true,
    schema: licenseStatusSchema,
    handler: (args, state) => {
      const key = String(args.licenseKey ?? '').trim();
      if (!key) throw new IpcError('invalidName', 'License key is required');
      state.license = {
        enforced: true,
        activated: true,
        plan: 'pro',
        modules: [],
        features: ['all'],
        // A paid activation carries the next offline-check deadline.
        expiresAt: Math.floor(Date.now() / 1000) + 30 * 86_400,
      };
      return state.license;
    },
  },
  [CMD.LICENSE_CONNECT]: {
    mutates: true,
    schema: licenseStatusSchema,
    handler: (_args, state) => {
      state.license = {
        enforced: true,
        activated: true,
        plan: 'max',
        modules: [],
        features: ['all'],
        expiresAt: Math.floor(Date.now() / 1000) + 30 * 86_400,
      };
      return state.license;
    },
  },
  [CMD.LICENSE_CONNECT_CANCEL]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.LICENSE_REFRESH]: {
    mutates: true,
    schema: licenseStatusSchema,
    handler: (_args, state) => state.license,
  },
  [CMD.LICENSE_DEACTIVATE]: {
    mutates: true,
    schema: licenseStatusSchema,
    handler: (_args, state) => {
      state.license = {
        enforced: true,
        activated: false,
        plan: null,
        modules: [],
        features: [],
        expiresAt: null,
      };
      return state.license;
    },
  },
  [CMD.LICENSE_OPEN_WEBSITE]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.CONFIRM_BULK]: {
    mutates: true,
    schema: z.boolean(),
    handler: () => true,
  },
  [CMD.TRUST_TAP]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PTY_OPEN]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PTY_WRITE]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PTY_RESIZE]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PTY_KILL]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.OPEN_IN_BROWSER]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.SET_TRAY_TITLE]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.SET_TRAY_SERVICES]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.SET_TRAY_SERVERS]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.VSCODE_CLEANUP_ORPHANS]: {
    mutates: true,
    schema: z.string(),
    handler: (_args, state) => {
      state.doctorFindings = state.doctorFindings.filter((f) => f.fix !== 'vscode_cleanup_orphans');
      return 'Removed 3 orphaned VS Code extension directories (420 MB)';
    },
  },
  [CMD.VSCODE_VACUUM]: {
    mutates: true,
    schema: z.string(),
    handler: () => 'Vacuumed VS Code state database',
  },
  [CMD.APP_CHECK_UPDATE]: {
    schema: updateCheckResultSchema,
    handler: () => ({
      hasUpdate: false,
      currentVersion: '0.2.0',
      latestVersion: '0.2.0',
      releaseUrl: 'https://github.com/Arpitpatidar00/Stackroost/releases',
      releaseNotes: null,
    }),
  },
  [CMD.APP_VERSION_POLICY]: {
    schema: versionStatusSchema,
    handler: (_args, state) => state.versionPolicy,
  },
  [CMD.APP_INSTALL_UPDATE]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.CONSENT_GET_ALL]: {
    schema: z.array(consentRecordSchema),
    handler: (_args, state) => state.consent,
  },
  [CMD.CONSENT_SET]: {
    mutates: true,
    schema: consentRecordSchema,
    handler: (args, state) => {
      const source = String(args.source ?? '');
      const granted = Boolean(args.granted);
      const now = Math.floor(Date.now() / 1000);
      const entry = state.consent.find((c) => c.source === source);
      if (entry) {
        entry.granted = granted;
        entry.grantedAtEpoch = granted ? now : null;
        return entry;
      }
      const created = {
        source: source as (typeof state.consent)[number]['source'],
        name: source,
        granted,
        grantedAtEpoch: granted ? now : null,
      };
      state.consent.push(created);
      return created;
    },
  },
  [CMD.CONSENT_REVOKE_ALL]: {
    mutates: true,
    handler: (_args, state) => {
      for (const c of state.consent) {
        c.granted = false;
        c.grantedAtEpoch = null;
      }
    },
  },
  [CMD.NET_GET_DECLARED_DESTINATIONS]: {
    schema: z.array(netDestinationSchema),
    handler: (_args, state) => state.netDestinations,
  },
  [CMD.SYSTEM_DISK_FREE]: {
    schema: z.object({ freeBytes: z.number(), totalBytes: z.number() }).nullable(),
    handler: (_args, state) => state.diskFree as { freeBytes: number; totalBytes: number } | null,
  },
  [CMD.SYSTEM_DETECT_TOOLS]: {
    schema: z.array(detectedToolSchema),
    handler: (_args, state) => state.detectedTools.list as z.infer<typeof detectedToolSchema>[],
  },
  [CMD.SYSTEM_SET_GLOBAL_HOTKEY]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.APP_ABOUT]: {
    schema: aboutInfoSchema,
    handler: () => ({
      version: '0.2.0',
      gitSha: '6af51d8',
      buildEpoch: 1792435400,
      arch: 'arm64',
      macos: '15.0',
    }),
  },
  [CMD.DIAG_LOG_ERROR]: {
    mutates: true,
    handler: (args, state) => {
      state.diagErrors.push({
        epochMs: Date.now(),
        source: (['ipc', 'ui', 'panic'] as const).find((s) => s === args.source) ?? 'ui',
        kind: String(args.kind ?? 'unknown'),
        message: String(args.message ?? ''),
        command: args.command ? String(args.command) : null,
      });
    },
  },
  [CMD.DIAG_LIST_ERRORS]: {
    schema: z.array(errorEntrySchema),
    handler: (_args, state) => state.diagErrors as z.infer<typeof errorEntrySchema>[],
  },
  [CMD.DIAG_CLEAR_ERRORS]: {
    mutates: true,
    handler: (_args, state) => {
      state.diagErrors = [];
    },
  },
  [CMD.DIAG_REPORT]: {
    schema: z.string(),
    handler: (_args, state) =>
      `Stackroost v0.2.0 (web-arm64, macOS 15.0)\nErrors recorded: ${state.diagErrors.length}`,
  },
} satisfies Record<string, MockEntry>;
