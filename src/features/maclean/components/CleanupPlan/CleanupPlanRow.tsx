import { ChevronRight, ExternalLink } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatBytes } from '@/shared/lib/format';
import { Checkbox } from '@/shared/ui/Checkbox';
import { isCleanable } from '@/features/maclean/utils/storage';
import { CleanupPlanStatus } from './CleanupPlanStatus';
import type { CleanupPlanRowProps } from './CleanupPlan.types';

export const CleanupPlanRow = ({
  item,
  live,
  selected,
  expanded,
  cleaning,
  onToggleSelect,
  onToggleExpand,
  onQuitAndClean,
  quitting,
  onNavigateTab,
}: CleanupPlanRowProps) => {
  const can = isCleanable(item);
  const isDevices =
    item.id === 'simulators' || item.id === 'xcode_devices' || item.id === 'android_images';
  const isDocker = item.id === 'docker_images' || item.id === 'docker_cache';

  return (
    <li
      className={cn(
        'rounded-2xl px-3.5 py-2.5 transition-colors hover:bg-list',
        !can && 'opacity-70',
      )}
    >
      <div className="flex items-center gap-3">
        <Checkbox
          ariaLabel={`Clean ${item.label}`}
          checked={can && selected}
          disabled={!can || cleaning}
          onChange={() => onToggleSelect(item.id)}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[15px] font-medium text-fg">{item.label}</span>
            {item.detail.length > 0 && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={`What's in ${item.label}`}
                onClick={() => onToggleExpand(item.id)}
                className="cursor-pointer rounded p-0.5 text-fg-subtle hover:bg-muted hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronRight
                  className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-90')}
                />
              </button>
            )}
            {isDevices && onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('devices')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-fg-muted hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                title="Manage simulators and devices in Devices"
              >
                <ExternalLink className="h-2.5 w-2.5" /> Devices
              </button>
            )}
            {isDocker && onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('services')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-fg-muted hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                title="Manage Docker in Services"
              >
                <ExternalLink className="h-2.5 w-2.5" /> Services
              </button>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-fg-muted">
            {item.note && <span>{item.note}</span>}
            {item.rebuildCost && (
              <span className="text-xs text-fg-subtle italic">· {item.rebuildCost}</span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end">
          <CleanupPlanStatus
            item={item}
            live={live}
            onQuitAndClean={onQuitAndClean ? () => onQuitAndClean(item) : undefined}
            quitting={quitting}
          />
        </div>
        <span className="min-w-[72px] shrink-0 text-right text-[15px] font-medium text-fg tabular-nums">
          {item.bytes > 0 ? formatBytes(item.bytes) : '—'}
        </span>
      </div>
      {expanded && (
        <ul className="mt-1.5 ml-8 space-y-0.5 text-xs text-fg-muted">
          {item.detail.map((d) => (
            <li key={d} className="truncate font-mono" title={d}>
              {d}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};
