import { useState, useMemo } from 'react';
import { FolderSearch, History } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { useStorageTrends } from '@/features/maclean/api/useMacHealth';

type TrendPeriod = '24h' | '7d' | '30d';

interface WeeklyTrendsCardProps {
  onNavigatePath?: (path: string) => void;
}

const PERIOD_LABEL: Record<TrendPeriod, string> = {
  '24h': 'today',
  '7d': 'this week',
  '30d': 'this month',
};

function buildSparklinePaths(values: number[]): { line: string; area: string } {
  const width = 600;
  const height = 110;
  if (values.length === 0) {
    return {
      line: `M0 55 L${width} 55`,
      area: `M0 55 L${width} 55 L${width} ${height} L0 ${height}Z`,
    };
  }
  if (values.length === 1) {
    return {
      line: `M0 52 L${width} 52`,
      area: `M0 52 L${width} 52 L${width} ${height} L0 ${height}Z`,
    };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padTop = 14;
  const padBottom = 18;
  const usable = height - padTop - padBottom;

  const pts = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * width;
    const y = padTop + (1 - (v - min) / span) * usable;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });

  const line = `M${pts.join(' L')}`;
  const area = `${line} L${width} ${height} L0 ${height}Z`;
  return { line, area };
}

export const WeeklyTrendsCard = ({ onNavigatePath }: WeeklyTrendsCardProps) => {
  const { data: trends, isLoading } = useStorageTrends();
  const [period, setPeriod] = useState<TrendPeriod>('7d');

  const records = useMemo(() => (trends?.records ?? []).slice(-30), [trends?.records]);
  const spark = useMemo(() => buildSparklinePaths(records.map((r) => r.freeDiskBytes)), [records]);

  if (isLoading || !trends || trends.records.length === 0) {
    return (
      <section className="flex flex-col justify-between gap-3 rounded-[28px] p-6 shadow-edge glass">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ember-soft text-ember-text">
            <History className="size-5" aria-hidden />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold text-fg">Free space, last 30 days</h3>
            <p className="text-[13px] text-fg-muted">
              Snapshots build automatically so you can spot what grew over time.
            </p>
          </div>
        </div>
      </section>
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
  const topCat = catGrowers.find((c) => c.deltaBytes > 0);

  const summaryText =
    absDelta === 0
      ? `Steady ${PERIOD_LABEL[period]}`
      : `${isFreeSpaceGained ? 'Up' : 'Down'} ${formatBytes(absDelta)} ${PERIOD_LABEL[period]}${
          !isFreeSpaceGained && topCat ? `, mostly ${topCat.category.replace(/_/g, ' ')}` : ''
        }`;

  return (
    <section className="flex flex-col gap-3 rounded-[28px] p-6 shadow-edge glass">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-semibold text-fg">Free space, last 30 days</h3>
          <span className="text-[13px] text-fg-muted tabular-nums">{summaryText}</span>
        </div>

        <div className="flex items-center rounded-full border border-hairline bg-muted p-0.5 text-xs">
          {(['24h', '7d', '30d'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors ${
                period === p ? 'bg-primary text-primary-foreground' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox="0 0 600 110"
        width="100%"
        height="110"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Free space trend: ${summaryText}`}
        className="overflow-visible"
      >
        <path d={spark.area} fill="var(--ember)" fillOpacity="0.12" />
        <path
          d={spark.line}
          fill="none"
          stroke="var(--ember)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {dirGrowers.length > 0 && (
        <div className="space-y-1 border-t border-hairline pt-3">
          <span className="text-xs font-medium text-fg-muted">Growing folders</span>
          <ul className="divide-y divide-border/50">
            {dirGrowers.slice(0, 3).map((grower) => {
              const parts = grower.path.split('/');
              const baseName = parts[parts.length - 1] || grower.path;
              return (
                <li
                  key={grower.path}
                  className="flex items-center justify-between gap-2 py-1.5 text-xs"
                >
                  <span className="min-w-0 truncate text-fg" title={grower.path}>
                    {baseName}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-warning tabular-nums">
                      +{formatBytes(grower.deltaBytes)}
                    </span>
                    {onNavigatePath && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onNavigatePath(grower.path)}
                        title="Reveal in Explore"
                        className="h-6 px-2 text-xs"
                      >
                        <FolderSearch className="size-3" />
                        Explore
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
