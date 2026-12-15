import type { Tab } from '@/shared/state/uiSlice';
import { formatBytes } from '@/shared/lib/format';

export interface HomeIssue {
  id: string;
  severity: 'red' | 'yellow';
  title: string;
  detail: string;
  /** Where the fix lives. */
  tab: Tab;
  /** Label of the button that opens it: says what happens, not just "open". */
  cta: string;
}

export interface HomeInputs {
  services?: { name: string; status: string; healthy: boolean | null; port: number | null }[];
  disk?: { freeBytes: number; totalBytes: number } | null;
  memory?: {
    pressure: 'normal' | 'warning' | 'critical' | 'unknown';
    composition?: { usedBytes: number; totalBytes: number };
  } | null;
  monitors?: {
    id: string;
    name: string;
    url: string;
    enabled: boolean;
    isUp: boolean;
    history: unknown[];
  }[];
  ports?: { pid: number; command: string; port: number; detached: boolean }[];
  serverFindings?: {
    hostId: string;
    host: string;
    id: string;
    severity: string;
    summary: string;
  }[];
}

const GB = 1024 ** 3;
/** Low disk: under 10 GB, or under 5% of the volume, whichever is larger. */
export const lowDiskThreshold = (totalBytes: number) => Math.max(10 * GB, totalBytes * 0.05);

/** Only measured problems (PLAN F.2): every issue comes from data a module
 * already read, and points at the page that can fix it. Red first. */
export function collectIssues(i: HomeInputs): HomeIssue[] {
  const out: HomeIssue[] = [];

  for (const s of i.services ?? []) {
    if (s.status === 'error') {
      out.push({
        id: `svc:${s.name}`,
        severity: 'red',
        title: `${s.name} failed to start`,
        detail: 'Homebrew reports the service in an error state.',
        tab: 'services',
        cta: 'See service',
      });
    } else if (s.status === 'started' && s.healthy === false) {
      out.push({
        id: `svc:${s.name}`,
        severity: 'yellow',
        title: `${s.name} is running but not answering`,
        detail: s.port ? `Nothing responds on port ${s.port}.` : 'Its health check fails.',
        tab: 'services',
        cta: 'See service',
      });
    }
  }

  if (i.disk && i.disk.freeBytes < lowDiskThreshold(i.disk.totalBytes)) {
    out.push({
      id: 'disk',
      severity: i.disk.freeBytes < 5 * GB ? 'red' : 'yellow',
      title: 'Your disk is getting full',
      detail: `Only ${formatBytes(i.disk.freeBytes)} left. Storage shows what can safely go.`,
      tab: 'storage',
      cta: 'Free up space',
    });
  }

  if (i.memory?.pressure === 'critical' || i.memory?.pressure === 'warning') {
    out.push({
      id: 'memory',
      severity: i.memory.pressure === 'critical' ? 'red' : 'yellow',
      title: 'Your Mac is short on memory',
      detail: 'It is squeezing memory or using the disk as extra memory, which feels slow.',
      tab: 'memory',
      cta: 'See why',
    });
  }

  for (const m of i.monitors ?? []) {
    if (m.enabled && !m.isUp && m.history.length > 0) {
      out.push({
        id: `uptime:${m.id}`,
        severity: 'red',
        title: `${m.name} is down`,
        detail: m.url,
        tab: 'domains',
        cta: 'See monitor',
      });
    }
  }

  for (const p of i.ports ?? []) {
    if (p.detached) {
      out.push({
        id: `port:${p.pid}:${p.port}`,
        severity: 'yellow',
        title: `${p.command} is still listening on :${p.port}`,
        detail: 'The terminal that started it is gone.',
        tab: 'ports',
        cta: 'See port',
      });
    }
  }

  for (const f of i.serverFindings ?? []) {
    if (f.severity === 'red') {
      out.push({
        id: `server:${f.hostId}:${f.id}`,
        severity: 'red',
        title: `${f.host}: ${f.summary}`,
        detail: 'From the last check of this server.',
        tab: 'servers',
        cta: 'See server',
      });
    }
  }

  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'red' ? -1 : 1));
}

export type CardTone = 'ok' | 'warn' | 'danger';

/** One status tile on Home: a number, a plain state word, and where it leads. */
export interface HomeCard {
  id: 'services' | 'ports' | 'servers' | 'storage' | 'memory';
  label: string;
  value: string;
  detail: string;
  state: string;
  tone: CardTone;
  tab: Tab;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Status tiles from the same reads as the issues: nothing extra is fetched.
 * A module that is off, or has nothing to say yet, gets no tile. */
export function collectCards(i: HomeInputs & { serverCount?: number }): HomeCard[] {
  const out: HomeCard[] = [];

  if (i.services && i.services.length > 0) {
    const running = i.services.filter((s) => s.status === 'started');
    const failed = i.services.some((s) => s.status === 'error');
    const unhealthy = running.some((s) => s.healthy === false);
    out.push({
      id: 'services',
      label: 'Services',
      value: `${running.length} running`,
      detail:
        running.length === 0
          ? `${plural(i.services.length, 'service')}, all stopped`
          : running
              .slice(0, 2)
              .map((s) => s.name)
              .join(' and ') + (running.length > 2 ? ` and ${running.length - 2} more` : ''),
      state: failed ? 'Failed' : unhealthy ? 'Needs a look' : 'Healthy',
      tone: failed ? 'danger' : unhealthy ? 'warn' : 'ok',
      tab: 'services',
    });
  }

  if (i.ports) {
    const stray = i.ports.filter((p) => p.detached).length;
    out.push({
      id: 'ports',
      label: 'Ports',
      value: `${i.ports.length} in use`,
      detail: stray
        ? `${plural(stray, 'process', 'processes')} left behind`
        : 'Nothing left behind',
      state: stray ? 'Needs a look' : 'Healthy',
      tone: stray ? 'warn' : 'ok',
      tab: 'ports',
    });
  }

  if (i.serverCount) {
    const red = (i.serverFindings ?? []).filter((f) => f.severity === 'red').length;
    out.push({
      id: 'servers',
      label: 'Servers',
      value: plural(i.serverCount, 'server'),
      detail: red ? `${plural(red, 'problem')} at last check` : 'Nothing wrong at last check',
      state: red ? 'Needs a look' : 'Healthy',
      tone: red ? 'danger' : 'ok',
      tab: 'servers',
    });
  }

  if (i.disk) {
    const low = i.disk.freeBytes < lowDiskThreshold(i.disk.totalBytes);
    const veryLow = i.disk.freeBytes < 5 * GB;
    out.push({
      id: 'storage',
      label: 'Storage',
      value: `${formatBytes(i.disk.freeBytes)} free`,
      detail: `of ${formatBytes(i.disk.totalBytes)}`,
      state: veryLow ? 'Almost full' : low ? 'Getting full' : 'Plenty of room',
      tone: veryLow ? 'danger' : low ? 'warn' : 'ok',
      tab: 'storage',
    });
  }

  if (i.memory && i.memory.pressure !== 'unknown') {
    const c = i.memory.composition;
    const p = i.memory.pressure;
    out.push({
      id: 'memory',
      label: 'Memory',
      value: c ? `${formatBytes(c.usedBytes)} used` : p === 'normal' ? 'Fine' : 'Tight',
      detail: c ? `of ${formatBytes(c.totalBytes)}` : 'Right now',
      state: p === 'critical' ? 'Very tight' : p === 'warning' ? 'Tight' : 'Fine',
      tone: p === 'critical' ? 'danger' : p === 'warning' ? 'warn' : 'ok',
      tab: 'memory',
    });
  }

  return out;
}
