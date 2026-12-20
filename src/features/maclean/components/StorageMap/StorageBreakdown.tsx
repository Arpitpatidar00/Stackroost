import { ChevronRight } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { mapShares } from '@/features/maclean/utils/storage';
import type { StorageBreakdownProps } from './StorageMap.types';

const SEGMENT_COLORS = [
  'var(--chart-1)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-3)',
  'var(--warning)',
  'var(--foreground)',
  'var(--muted-foreground)',
  'var(--border)',
] as const;

export const StorageBreakdown = ({ report, onExplore }: StorageBreakdownProps) => {
  const shares = mapShares(report);

  return (
    <section className="flex flex-col gap-4 rounded-[28px] p-6 shadow-edge glass">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-semibold text-fg">What is using the space</h3>
          <span className="text-[13px] text-fg-muted tabular-nums">
            {formatBytes(report.disk.usedBytes)} used
          </span>
        </div>
        {onExplore && (
          <Button variant="glass" size="sm" onClick={onExplore}>
            Explore folders
            <ChevronRight className="size-3.5" />
          </Button>
        )}
      </div>

      {/* Horizontal segmented stacked bar */}
      <div
        role="img"
        aria-label="Disk use by category"
        className="flex h-4 gap-[3px] overflow-hidden rounded-full bg-muted"
      >
        {shares.map((m, idx) =>
          m.bytes > 0 ? (
            <div
              key={m.id}
              title={`${m.label}: ${formatBytes(m.bytes)}`}
              style={{
                width: `${Math.max(m.share, 1.5).toFixed(2)}%`,
                backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
              }}
            />
          ) : null,
        )}
      </div>

      {/* Category breakdown tiles */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-1">
        {shares.map((m, idx) => {
          const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
          const content = (
            <>
              <span
                className="mt-1.5 size-2.5 shrink-0 rounded-[4px]"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-fg">{m.label}</span>
                  <span className="shrink-0 text-sm text-fg tabular-nums">
                    {formatBytes(m.bytes)}
                  </span>
                </span>
                {m.note && <span className="mt-0.5 block text-xs text-fg-muted">{m.note}</span>}
              </span>
            </>
          );

          return onExplore ? (
            <button
              key={m.id}
              type="button"
              onClick={onExplore}
              className="flex cursor-pointer items-start gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors hover:bg-list focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {content}
            </button>
          ) : (
            <div key={m.id} className="flex items-start gap-3 rounded-2xl px-3.5 py-3">
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
};
