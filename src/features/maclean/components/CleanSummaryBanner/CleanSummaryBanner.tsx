import { Check, ChevronRight } from 'lucide-react';
import { formatBytes, formatTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { pct } from '@/features/maclean/utils/storage';
import type { CleanSummaryBannerProps } from './CleanSummaryBanner.types';

export const CleanSummaryBanner = ({
  result,
  disk,
  rebuildBytes = 0,
  onOpenFree,
  onDismiss,
}: CleanSummaryBannerProps) => {
  const successItems = result.items.filter((i) => i.ok);
  const failCount = result.items.length - successItems.length;
  const hasDocker = result.items.some((i) => i.id.startsWith('docker'));

  const nowFree = disk?.freeBytes ?? 0;
  const beforeFree = Math.max(0, nowFree - result.freedBytes);
  const totalBytes = disk?.totalBytes ?? 0;
  const beforePct = totalBytes > 0 ? pct(beforeFree, totalBytes) : 0;
  const nowPct = totalBytes > 0 ? pct(nowFree, totalBytes) : 0;

  return (
    <section
      role="status"
      className="flex flex-col gap-5 rounded-[28px] border border-success/25 p-6 shadow-edge glass"
    >
      <div className="flex items-center gap-4">
        <span
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"
          aria-hidden
        >
          <Check className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-semibold tracking-tight text-fg tabular-nums">
            {formatBytes(result.freedBytes)} back
          </h3>
          <p className="mt-0.5 text-sm text-fg-muted">
            {successItems.length} {successItems.length === 1 ? 'item' : 'items'} cleared
            {failCount > 0 ? `, ${failCount} failed` : ''} · measured on disk before and after.
            {hasDocker && ' Docker may take a few minutes to shrink its disk image.'}
          </p>
        </div>
      </div>

      {disk && totalBytes > 0 && (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex justify-between text-[13px] text-fg-muted tabular-nums">
              <span>Before</span>
              <span>{formatBytes(beforeFree)} free</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-fg-subtle"
                style={{ width: `${Math.min(100, Math.max(2, beforePct)).toFixed(1)}%` }}
              />
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex justify-between text-[13px] tabular-nums">
              <span className="text-fg-muted">Now</span>
              <span className="font-semibold text-fg">{formatBytes(nowFree)} free</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-success"
                style={{ width: `${Math.min(100, Math.max(2, nowPct)).toFixed(1)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {result.items.length > 0 && (
        <ul className="space-y-1">
          {result.items.map((item) => (
            <li key={item.id} className="flex items-center gap-2.5 py-1 text-sm">
              <Check
                className={
                  item.ok ? 'size-4 shrink-0 text-success' : 'size-4 shrink-0 text-warning'
                }
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-fg">{item.label}</span>
              <span className="shrink-0 text-xs text-fg-muted">
                {item.ok ? 'Cleared' : item.message}
              </span>
            </li>
          ))}
        </ul>
      )}

      {rebuildBytes > 0 && onOpenFree && (
        <button
          type="button"
          onClick={onOpenFree}
          className="flex cursor-pointer items-center gap-3 rounded-[18px] border border-info/25 bg-info-soft px-4 py-3.5 text-left text-sm leading-snug transition-colors hover:bg-info/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="min-w-0 flex-1 text-fg">
            <strong className="font-semibold">Want more room?</strong>{' '}
            <span className="text-fg-muted">
              {formatBytes(rebuildBytes)} of build files can also go. They come back on your next
              build.
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-fg-muted" aria-hidden />
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-fg-muted">
          Saved to cleanup history · {formatTime(result.atEpoch * 1000)}
        </span>
        {onDismiss && (
          <Button variant="primary" size="sm" onClick={onDismiss}>
            Done
          </Button>
        )}
      </div>
    </section>
  );
};
