import { z } from 'zod';
import { CMD } from '../../commands';
import { servicesSchema } from '@/shared/brew/schemas';
import { diagnosisSchema } from '@/features/services/api/diagnosis.schema';
import {
  outdatedSchema,
  packageInfoSchema,
  packagesSchema,
} from '@/features/packages/api/packages.schema';
import type { MockEntry } from '../types';

export const brewHandlers = {
  [CMD.LIST_SERVICES]: {
    schema: servicesSchema,
    handler: (_args, state) => state.services,
  },
  [CMD.START_SERVICE]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const svc = state.services.find((s) => s.name === name);
      if (svc) {
        svc.status = 'started';
        svc.pid = svc.pid ?? 54321;
        svc.healthy = true;
        svc.uptimeSecs = 1;
      }
    },
  },
  [CMD.STOP_SERVICE]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const svc = state.services.find((s) => s.name === name);
      if (svc) {
        svc.status = 'stopped';
        svc.pid = null;
        svc.healthy = null;
        svc.uptimeSecs = null;
      }
    },
  },
  [CMD.RESTART_SERVICE]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const svc = state.services.find((s) => s.name === name);
      if (svc) {
        svc.status = 'started';
        svc.pid = 55100;
        svc.healthy = true;
        svc.uptimeSecs = 1;
      }
    },
  },
  [CMD.SERVICES_DIAGNOSE]: {
    schema: diagnosisSchema,
    handler: (args) => ({
      name: String(args.name ?? 'postgresql@16'),
      cause: null,
      fix: null,
      checks: [
        {
          label: 'Configuration syntax',
          command: 'postgres --check',
          ok: true,
          output: 'OK',
        },
      ],
      logPath: '/opt/homebrew/var/log/postgresql@16.log',
      logTail: [
        '2026-10-28 10:00:00 [info] database system was shut down at 2026-10-28 09:59:58 UTC',
        '2026-10-28 10:00:01 [info] database system is ready to accept connections',
      ],
    }),
  },
  [CMD.SERVICES_OPEN_CONFIG]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.SET_LINK_INTENT]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.INSTALL_FORMULA]: {
    mutates: true,
    schema: z.string(),
    handler: (args, state) => {
      const name = String(args.name ?? '');
      if (name && !state.packages.some((p) => p.name === name)) {
        state.packages.push({
          name,
          version: '1.0.0',
          kind: 'formula',
          outdated: false,
          latestVersion: null,
          pinned: false,
        });
      }
      return `Installed ${name}`;
    },
  },
  [CMD.SEARCH_FORMULAE]: {
    schema: z.array(z.string()),
    handler: (args) => {
      const q = String(args.query ?? '').toLowerCase();
      return ['redis', 'postgresql@16', 'nginx', 'jq', 'ripgrep'].filter(
        (f) => !q || f.includes(q),
      );
    },
  },
  [CMD.FORMULA_VERSIONS]: {
    schema: z.array(z.string()),
    handler: (args) => {
      const base = String(args.name ?? 'postgresql');
      return [`${base}@16`, `${base}@15`];
    },
  },
  [CMD.UNINSTALL_FORMULA]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      state.services = state.services.filter((s) => s.name !== name);
      state.packages = state.packages.filter((p) => p.name !== name);
    },
  },
  [CMD.LIST_PACKAGES]: {
    schema: packagesSchema,
    handler: (_args, state) => state.packages as z.infer<typeof packagesSchema>,
  },
  [CMD.PACKAGES_OUTDATED]: {
    schema: outdatedSchema,
    handler: (_args, state) => state.outdatedPackages as z.infer<typeof outdatedSchema>,
  },
  [CMD.PACKAGE_DEPENDENTS]: {
    schema: z.array(z.string()),
    handler: () => [],
  },
  [CMD.UPGRADE_PACKAGE]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const pkg = state.packages.find((p) => p.name === name);
      if (pkg && pkg.latestVersion) {
        pkg.version = pkg.latestVersion;
        pkg.outdated = false;
        pkg.latestVersion = null;
      }
      state.outdatedPackages = state.outdatedPackages.filter((o) => o.name !== name);
    },
  },
  [CMD.UPGRADE_ALL]: {
    mutates: true,
    schema: z.array(z.string()),
    handler: (_args, state) => {
      const upgraded: string[] = [];
      for (const pkg of state.packages) {
        if (pkg.outdated && !pkg.pinned && pkg.latestVersion) {
          pkg.version = pkg.latestVersion;
          pkg.outdated = false;
          pkg.latestVersion = null;
          upgraded.push(String(pkg.name));
        }
      }
      state.outdatedPackages = [];
      return upgraded;
    },
  },
  [CMD.PACKAGE_INFO]: {
    schema: packageInfoSchema,
    handler: (args) => ({
      name: String(args.name ?? 'redis'),
      description: 'Persistent key-value database with network interface',
      homepage: 'https://redis.io/',
      version: '7.2.5',
      dependencies: ['openssl@3'],
      isService: true,
      isCask: false,
    }),
  },
  [CMD.UPDATE_HOMEBREW]: {
    mutates: true,
    handler: () => undefined,
  },
  [CMD.PACKAGE_PIN]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const pkg = state.packages.find((p) => p.name === name);
      if (pkg) pkg.pinned = true;
      // `brew outdated --json` reports pinned too, and PackagesPage prefers it.
      const outdated = state.outdatedPackages.find((o) => o.name === name);
      if (outdated) outdated.pinned = true;
      if (!state.pinnedPackages.includes(name)) state.pinnedPackages.push(name);
    },
  },
  [CMD.PACKAGE_UNPIN]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const pkg = state.packages.find((p) => p.name === name);
      if (pkg) pkg.pinned = false;
      const outdated = state.outdatedPackages.find((o) => o.name === name);
      if (outdated) outdated.pinned = false;
      state.pinnedPackages = state.pinnedPackages.filter((p) => p !== name);
    },
  },
  [CMD.PACKAGE_CELLAR_VERSIONS]: {
    schema: z.array(z.string()),
    handler: () => ['7.2.5', '7.2.4'],
  },
  [CMD.PACKAGE_ROLLBACK]: {
    mutates: true,
    handler: (args, state) => {
      const name = String(args.name ?? '');
      const version = String(args.version ?? '');
      const pkg = state.packages.find((p) => p.name === name);
      if (pkg && version) pkg.version = version;
    },
  },
} satisfies Record<string, MockEntry>;
