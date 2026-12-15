import { useState } from 'react';
import {
  Zap,
  Battery,
  BatteryCharging,
  Plug,
  Pause,
  Play,
  AlertCircle,
  Search,
} from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import {
  useEnergyReport,
  usePausedPids,
  usePauseService,
  useResumeProcess,
} from '@/features/maclean/api/useMacHealth';
import { IpcError } from '@/shared/tauri';
import { StatusHero } from '@/shared/ui/StatusHero';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';

export const EnergyPage = () => {
  const { data: energy, isLoading } = useEnergyReport(true);
  const pauseMutation = usePauseService();
  const resumeMutation = useResumeProcess();
  const paused = usePausedPids().data ?? new Set<number>();
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const isBattery = energy?.powerSource === 'battery';
  const processes = energy?.processes ?? [];

  const filteredProcesses = processes.filter((p) => {
    if (filterCategory !== 'all' && p.category !== filterCategory) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.pid.toString().includes(q);
    }
    return true;
  });

  // One native sheet at a time; Cancel stops the rest of the batch.
  const handlePauseAllUnplugged = async () => {
    for (const pid of energy?.unpluggedSuggestion?.candidatePids ?? []) {
      try {
        await pauseMutation.mutateAsync(pid);
      } catch (e) {
        if (e instanceof IpcError && e.kind === 'cancelled') return;
      }
    }
  };

  const top = [...processes].sort((a, b) => b.energyImpactScore - a.energyImpactScore)[0];

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      <StatusHero
        icon={Zap}
        tone={isLoading ? 'neutral' : top ? 'ember' : 'ok'}
        title={
          isLoading
            ? 'Measuring what keeps your Mac busy…'
            : top
              ? `${top.name} uses the most energy right now`
              : 'Nothing is keeping your Mac busy'
        }
        detail={
          isBattery
            ? 'On battery. Pausing busy background tasks saves charge; they pick up where they left off when you resume.'
            : 'Plugged in. Pausing background tasks matters most when you are on battery.'
        }
      />
      <div className="flex flex-wrap gap-2 text-sm text-fg-muted">
        <span className="flex items-center gap-2 rounded-full px-4 py-2 shadow-edge glass">
          {isBattery ? (
            energy?.isCharging ? (
              <BatteryCharging className="size-4 text-success" aria-hidden />
            ) : (
              <Battery className="size-4 text-warning" aria-hidden />
            )
          ) : (
            <Plug className="size-4 text-info" aria-hidden />
          )}
          {isBattery ? 'On battery' : 'Plugged in'}
          {energy?.batteryPercent != null && ` · ${energy.batteryPercent}%`}
          {energy?.isCharging && ' · charging'}
        </span>
        <span className="rounded-full px-4 py-2 shadow-edge glass">
          Wake-ups{' '}
          <b className="font-medium text-fg tabular-nums">
            {processes.reduce((acc, p) => acc + p.idleWakeups, 0).toLocaleString()}
          </b>
        </span>
        <span className="rounded-full px-4 py-2 shadow-edge glass">
          Written to disk{' '}
          <b className="font-medium text-fg tabular-nums">
            {formatBytes(processes.reduce((acc, p) => acc + p.diskWriteBytes, 0))}
          </b>
        </span>
      </div>

      {/* Unplugged Suggestion Banner (Opt-in) */}
      {isBattery && energy?.unpluggedSuggestion && (
        <div className="flex items-center justify-between rounded-xl border border-warning-soft bg-warning-soft p-4 text-fg">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-warning" />
            <div>
              <p className="text-xs font-semibold text-fg">{energy.unpluggedSuggestion.message}</p>
              <p className="mt-0.5 text-[11px] text-fg-muted">
                Active wakeups:{' '}
                <span className="font-mono text-fg">
                  {energy.unpluggedSuggestion.candidateNames.join(', ')}
                </span>
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handlePauseAllUnplugged()}
            disabled={pauseMutation.isPending}
            className="border-warning-soft text-warning hover:bg-warning-soft"
          >
            <Pause className="mr-1.5 h-3.5 w-3.5" />
            Pause background watchers
          </Button>
        </div>
      )}

      {/* Process Filter & Search Bar */}
      <div className="flex flex-col items-center justify-between gap-3 md:flex-row">
        <SegmentedControl
          ariaLabel="Show"
          value={filterCategory}
          onChange={setFilterCategory}
          options={[
            { value: 'all', label: 'All' },
            { value: 'app', label: 'Apps' },
            { value: 'service', label: 'Services' },
            { value: 'watcher', label: 'Watchers' },
            { value: 'system', label: 'System' },
          ]}
        />

        <div className="relative w-full md:w-64">
          <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-fg-muted" />
          <input
            type="text"
            data-nx-page-search
            placeholder="Search process or PID…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-border bg-paper py-1.5 pr-3 pl-8 text-xs text-fg focus:border-ember focus:outline-none"
          />
        </div>
      </div>

      {/* Processes Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-paper shadow-sm">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted text-[11px] font-semibold text-fg-muted">
              <th className="px-4 py-2.5">Process</th>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Kind</th>
              <th className="px-4 py-2.5 text-right">Wake-ups</th>
              <th className="px-4 py-2.5 text-right">CPU time</th>
              <th className="px-4 py-2.5 text-right">Written</th>
              <th className="px-4 py-2.5 text-right">Energy use</th>
              <th className="px-4 py-2.5 text-right">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-xs">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-fg-muted">
                  Measuring…
                </td>
              </tr>
            ) : filteredProcesses.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-fg-muted">
                  No matching processes found.
                </td>
              </tr>
            ) : (
              filteredProcesses.slice(0, 50).map((proc) => (
                <tr key={proc.pid} className="transition-colors hover:bg-accent">
                  <td className="px-4 py-2.5 font-mono text-[11px] text-fg-muted">{proc.pid}</td>
                  <td className="px-4 py-2.5 font-medium text-fg">{proc.name}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant="neutral" className="text-[11px] capitalize">
                      {proc.category}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-fg-muted">
                    {proc.idleWakeups.toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-fg-muted">
                    {(proc.cpuTimeMs / 1000).toFixed(2)}s
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-fg-muted">
                    {formatBytes(proc.diskWriteBytes)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-ember-text">
                    {proc.energyImpactScore.toFixed(1)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {paused.has(proc.pid) ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={resumeMutation.isPending}
                        onClick={() => resumeMutation.mutate(proc.pid)}
                        className="h-6 px-2 text-[10px] text-ember-text"
                      >
                        <Play className="mr-1 h-3 w-3" />
                        Resume
                      </Button>
                    ) : (
                      (proc.category === 'service' || proc.category === 'watcher') && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Pause ${proc.name}`}
                          disabled={pauseMutation.isPending}
                          onClick={() => pauseMutation.mutate(proc.pid)}
                          className="h-6 px-2 text-[10px] text-fg-muted hover:text-destructive"
                        >
                          <Pause className="mr-1 h-3 w-3" />
                          Pause
                        </Button>
                      )
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-fg-subtle">
        Only your own processes are shown, and nothing needs your password. Paused tasks stay open
        and continue when you resume them.
      </p>
    </div>
  );
};
