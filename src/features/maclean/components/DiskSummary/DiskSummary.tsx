import { ChevronRight, Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatBytes, formatRelative } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { diskTone, pct, type CleanLane } from '@/features/maclean/utils/storage';
import type { DiskSummaryProps } from './DiskSummary.types';

const RING_CIRCUMFERENCE = 2 * Math.PI * 84;

const TONE_META = {
  ok: {
    label: 'Looking good',
    chip: 'bg-success-soft text-success',
    dot: 'bg-success',
    stroke: 'var(--ember)',
  },
  warn: {
    label: 'Getting full',
    chip: 'bg-warning-soft text-warning',
    dot: 'bg-warning',
    stroke: 'var(--ember)',
  },
  danger: {
    label: 'Almost full',
    chip: 'bg-danger-soft text-destructive',
    dot: 'bg-destructive',
    stroke: 'var(--ember)',
  },
} as const;

const LANES: { key: CleanLane; title: string; what: string; dot: string }[] = [
  {
    key: 'safe',
    title: 'Safe to clear',
    what: 'caches apps make again on their own',
    dot: 'bg-success',
  },
  {
    key: 'rebuild',
    title: 'Rebuilds when needed',
    what: 'build folders, packages and images your projects bring back',
    dot: 'bg-info',
  },
  {
    key: 'yours',
    title: 'Your call',
    what: 'big downloads, AI models, old media',
    dot: 'bg-warning',
  },
];

function splitByteParts(bytes: number): { value: string; unit: string } {
  const formatted = formatBytes(bytes);
  const idx = formatted.indexOf(' ');
  if (idx < 0) return { value: formatted, unit: '' };
  return { value: formatted.slice(0, idx), unit: formatted.slice(idx) };
}

export const DiskSummary = ({
  disk,
  lastClean,
  lanes,
  reclaimable = 0,
  cleaning = false,
  onCleanSafe,
  onOpenFree,
}: DiskSummaryProps) => {
  const used = pct(disk.usedBytes, disk.totalBytes);
  const tone = diskTone(used);
  const meta = TONE_META[tone];
  const dash = Math.min(RING_CIRCUMFERENCE, Math.max(0, (used / 100) * RING_CIRCUMFERENCE));
  const free = splitByteParts(disk.freeBytes);
  const safeBytes = lanes?.safe.bytes ?? 0;

  return (
    <section className="flex flex-wrap items-center gap-7 rounded-[28px] p-7 text-card-foreground shadow-edge glass">
      {/* Circular disk headroom ring */}
      <div className="relative size-[196px] shrink-0">
        <svg
          width="196"
          height="196"
          viewBox="0 0 200 200"
          role="img"
          aria-label={`Macintosh HD ${Math.round(used)} percent used, ${formatBytes(disk.freeBytes)} free`}
        >
          <circle cx="100" cy="100" r="84" fill="none" stroke="var(--hairline)" strokeWidth="16" />
          <circle
            cx="100"
            cy="100"
            r="84"
            fill="none"
            stroke={meta.stroke}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={`${dash.toFixed(1)} ${RING_CIRCUMFERENCE.toFixed(1)}`}
            transform="rotate(-90 100 100)"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-[40px] leading-none font-semibold tracking-tight text-fg tabular-nums">
            {free.value}
            {free.unit && <span className="text-xl font-medium text-fg-muted">{free.unit}</span>}
          </span>
          <span className="mt-1.5 text-[13px] text-fg-muted tabular-nums">
            free of {formatBytes(disk.totalBytes)}
          </span>
        </div>
      </div>

      {/* Answer, three-lane summary, and one safe button */}
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium',
              meta.chip,
            )}
          >
            <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
            Macintosh HD · {meta.label} · {Math.round(used)}% used
          </span>
          {lastClean && (
            <span className="text-xs text-fg-muted tabular-nums">
              Last cleaned {formatRelative(lastClean.atEpoch * 1000)} · freed{' '}
              {formatBytes(lastClean.freedBytes)}
            </span>
          )}
        </div>

        <h2 className="font-display text-[28px] leading-[1.15] font-semibold tracking-tight text-fg">
          {reclaimable > 0
            ? `Up to ${formatBytes(reclaimable)} can come back`
            : 'Nothing worth cleaning right now'}
        </h2>

        {lanes && (
          <div className="flex flex-col gap-0.5">
            {LANES.map((lane) => (
              <button
                key={lane.key}
                type="button"
                onClick={() => onOpenFree?.(lane.key)}
                className="-mx-2.5 flex cursor-pointer items-center gap-3 rounded-[14px] px-2.5 py-2 text-left text-sm transition-colors hover:bg-list focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className={cn('size-2.5 shrink-0 rounded-full', lane.dot)} aria-hidden />
                <span className="min-w-0 flex-1 text-fg-muted">
                  <span className="font-medium text-fg">{lane.title}</span> · {lane.what}
                </span>
                <span className="shrink-0 font-medium text-fg tabular-nums">
                  {formatBytes(lanes[lane.key].bytes)}
                </span>
                <ChevronRight className="size-4 shrink-0 text-fg-subtle" aria-hidden />
              </button>
            ))}
          </div>
        )}

        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          {safeBytes > 0 && onCleanSafe && (
            <Button variant="primary" size="lg" disabled={cleaning} onClick={onCleanSafe}>
              <Sparkles className="size-4" />
              Free up {formatBytes(safeBytes)} now
            </Button>
          )}
          {onOpenFree && (
            <Button
              variant={safeBytes > 0 ? 'glass' : 'primary'}
              size="lg"
              onClick={() => onOpenFree()}
            >
              Review everything
            </Button>
          )}
        </div>

        {safeBytes > 0 && (
          <p className="text-[13px] text-fg-muted">
            &ldquo;Now&rdquo; clears only the safe caches. You see the list once more first.
          </p>
        )}
      </div>
    </section>
  );
};
