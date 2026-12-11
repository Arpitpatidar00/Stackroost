import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { formatDuration, formatTime } from '@/shared/lib/format';
import { useLiveUptime } from '@/features/sessions/hooks/useLiveUptime';
import { ServiceIcon } from '@/features/services/components/ServiceIcon';
import { Badge } from '@/shared/ui/Badge';
import type { Run } from '@/shared/state/sessionsSlice';
import { useNow } from '@/shared/lib/useNow';
import { cn } from '@/shared/lib/cn';
import { daysRan, describeDays } from '@/features/sessions/utils/daysRan';

interface Props {
  formula: string;
  displayName: string;
  runs: Run[];
}

export const SessionCard = ({ formula, displayName, runs }: Props) => {
  const [open, setOpen] = useState(false);
  const liveUptime = useLiveUptime(formula);
  // A run still going counts up to now: tick only while one is.
  const now = useNow(runs.some((r) => r.endMs === null) ? 1000 : undefined);
  const days = daysRan(runs, now);
  const totalSecs = Math.floor(
    runs.reduce((sum, r) => sum + ((r.endMs ?? now) - r.startMs), 0) / 1000,
  );

  return (
    <div className="rounded-xl shadow-edge glass transition-all hover:bg-glass-strong">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center gap-3 p-4 text-left select-none"
      >
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-fg">
          <ServiceIcon formula={formula} className="size-4" />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate font-semibold text-fg">{displayName}</span>
          {liveUptime !== null && (
            <Badge tone="success" size="sm" dot>
              up {formatDuration(liveUptime)}
            </Badge>
          )}
        </div>
        <div
          role="img"
          aria-label={`${displayName}: ${describeDays(days).toLowerCase()} in the last 14 days`}
          className="hidden flex-[0_1_280px] grid-cols-14 gap-1 sm:grid"
        >
          {days.map((ran, i) => (
            <span
              key={i}
              className={cn('h-5 rounded-[5px]', ran ? 'bg-ember' : 'bg-list')}
              aria-hidden
            />
          ))}
        </div>
        <div className="w-32 shrink-0 text-right text-xs text-fg-muted">
          <div className="font-medium text-fg">{describeDays(days)}</div>
          <div>
            {formatDuration(totalSecs)} in {runs.length} run{runs.length === 1 ? '' : 's'}
          </div>
        </div>
        {runs.length > 0 ? (
          open ? (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          )
        ) : (
          <span className="size-4 shrink-0" />
        )}
      </button>

      {open && runs.length > 0 && (
        <div className="border-t border-hairline px-4 py-3">
          <div className="space-y-1.5 font-mono text-xs">
            {runs.map((r, i) => (
              <div key={i} className="flex items-center justify-between text-muted-foreground">
                <span>{formatTime(r.startMs)}</span>
                <span>
                  {r.endMs
                    ? `ran for ${formatDuration((r.endMs - r.startMs) / 1000)}`
                    : 'currently running'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
