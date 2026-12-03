import { useState } from 'react';
import { TrendingDown, TrendingUp, History, HardDrive, FolderSearch } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { useStorageTrends } from '@/features/maclean/api/useMacHealth';

type TrendPeriod = '24h' | '7d' | '30d';

interface WeeklyTrendsCardProps {
  onNavigatePath?: (path: string) => void;
}

export const WeeklyTrendsCard = ({ onNavigatePath }: WeeklyTrendsCardProps) => {
  const { data: trends, isLoading } = useStorageTrends();
  const [period, setPeriod] = useState<TrendPeriod>('7d');

  if (isLoading || !trends || trends.records.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-paper p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ember-soft text-ember-text">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-fg">What Grew Recently</h3>
            <p className="text-xs text-fg-muted">
              Rolling 60-day storage snapshots will build automatically as background scheduler
              ticks run.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const selectedDelta =
    period === '24h'
      ? (trends.freeDelta24h ?? trends.weeklyFreeDeltaBytes)
      : period === '30d'
        ? (trends.freeDelta30d ?? trends.weeklyFreeDeltaBytes)
        : (trends.freeDelta7d ?? trends.weeklyFreeDeltaBytes);

  const isFreeSpaceGained = selectedDelta >= 0;
  const absDelta = Math.abs(selectedDelta);

  const dirGrowers = trends.topDirectoryGrowers ?? [];
  const catGrowers = trends.biggestGrowers ?? [];

  return (
    <div className="rounded-xl border border-border bg-paper p-5 shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-ember-soft text-ember-text">
            <HardDrive className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-fg">What Grew Recently</h3>
            <p className="text-xs text-fg-muted">
              Track headroom changes and identify expanding directories over time
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Period Selector Tabs */}
          <div className="flex items-center rounded-lg border border-border bg-muted p-0.5 text-xs">
            {(['24h', '7d', '30d'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  period === p ? 'bg-card text-fg shadow-xs' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <Badge variant="neutral" className="hidden text-xs sm:inline-flex">
            {trends.records.length} snapshots
          </Badge>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Headroom Delta Card */}
        <div className="flex flex-col justify-between rounded-lg border border-border bg-muted p-4">
          <div>
            <span className="text-xs font-medium text-fg-muted">Free Space Delta ({period})</span>
            <div className="mt-2 flex items-center gap-2">
              {isFreeSpaceGained ? (
                <TrendingUp className="h-5 w-5 text-success" />
              ) : (
                <TrendingDown className="h-5 w-5 text-warning" />
              )}
              <span
                className={`text-xl font-bold ${
                  isFreeSpaceGained ? 'text-success' : 'text-warning'
                }`}
              >
                {isFreeSpaceGained ? '+' : '-'}
                {formatBytes(absDelta)}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-fg-muted">
              {isFreeSpaceGained
                ? `Disk gained free space over the last ${period}.`
                : `Disk consumption increased over the last ${period}.`}
            </p>
          </div>

          {/* Top Category growers compact */}
          {catGrowers.length > 0 && (
            <div className="mt-4 border-t border-border/40 pt-3">
              <span className="text-[11px] font-medium text-fg-muted">Top Categories</span>
              <div className="mt-1.5 space-y-1">
                {catGrowers.slice(0, 3).map((cat) => (
                  <div key={cat.category} className="flex items-center justify-between text-xs">
                    <span className="truncate text-fg capitalize">
                      {cat.category.replace(/_/g, ' ')}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        cat.deltaBytes > 0
                          ? 'text-warning'
                          : cat.deltaBytes < 0
                            ? 'text-success'
                            : 'text-fg-muted'
                      }`}
                    >
                      {cat.deltaBytes > 0 ? '+' : ''}
                      {formatBytes(cat.deltaBytes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top Growing Folders */}
        <div className="rounded-lg border border-border bg-muted p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-fg-muted">Top Growing Folders</span>
            {dirGrowers.length > 0 && (
              <span className="text-[10px] text-fg-muted">
                Click Explore to inspect in Space Explorer
              </span>
            )}
          </div>

          {dirGrowers.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-xs text-fg-muted">
                No individual directory expansion detected in available snapshots yet.
              </p>
              <p className="mt-1 text-[11px] text-fg-muted">
                Run daily scans to track granular folder growth.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {dirGrowers.slice(0, 5).map((grower) => {
                const parts = grower.path.split('/');
                const baseName = parts[parts.length - 1] || grower.path;
                return (
                  <div key={grower.path} className="flex items-center justify-between py-2 text-xs">
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-fg" title={grower.path}>
                          {baseName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-fg-muted">
                          (total: {formatBytes(grower.currentBytes)})
                        </span>
                      </div>
                      <p
                        className="truncate font-mono text-[10px] text-fg-muted"
                        title={grower.path}
                      >
                        {grower.path}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-warning">
                        +{formatBytes(grower.deltaBytes)}
                      </span>
                      {onNavigatePath && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onNavigatePath(grower.path)}
                          title="Reveal in Space Explorer"
                          className="h-7 px-2 text-xs"
                        >
                          <FolderSearch className="mr-1 h-3.5 w-3.5" />
                          Explore
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
