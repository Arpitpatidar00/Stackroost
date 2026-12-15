import { useState } from 'react';
import {
  ChevronDown,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatBytes } from '@/shared/lib/format';
import { useIpcEvent } from '@/shared/tauri';
import { Button } from '@/shared/ui/Button';
import { Spinner } from '@/shared/ui/Spinner';
import {
  CLEAN_EVENT,
  cleanEventSchema,
  type CleanItem,
} from '@/features/maclean/api/maclean.schema';
import {
  cleanLane,
  defaultSelection,
  isCleanable,
  selectedTotal,
  type CleanLane,
} from '@/features/maclean/utils/storage';
import { cleanableIds } from '@/features/maclean/utils/shortcuts';
import { useQuitApp } from '@/features/maclean/api/macleanMutations';
import { CleanupPlanRow } from './CleanupPlanRow';
import type { CleanupPlanProps, LiveCleanEvents } from './CleanupPlan.types';

interface GroupDef {
  key: CleanLane;
  title: string;
  description: string;
  icon: LucideIcon;
  iconWrap: string;
  dot: string;
}

/** Three lanes by how safe removal is, not by where things live. */
const GROUPS: GroupDef[] = [
  {
    key: 'safe',
    title: 'Safe to clear',
    description: 'Caches and old copies. Apps make them again on their own.',
    icon: ShieldCheck,
    iconWrap: 'bg-success-soft text-success',
    dot: 'bg-success',
  },
  {
    key: 'rebuild',
    title: 'Rebuilds when needed',
    description: 'Your next build or install brings these back. It just takes a little longer.',
    icon: RotateCcw,
    iconWrap: 'bg-info-soft text-info',
    dot: 'bg-info',
  },
  {
    key: 'yours',
    title: 'Your call',
    description: 'Things you made or downloaded. They go to the Trash, never straight to deletion.',
    icon: User,
    iconWrap: 'bg-warning-soft text-warning',
    dot: 'bg-warning',
  },
];

function initialExpandedLanes(items: CleanItem[], initialOpenLane?: CleanLane): Set<CleanLane> {
  const open = new Set<CleanLane>(['safe']);
  if (initialOpenLane) open.add(initialOpenLane);
  const defaults = defaultSelection(items);
  for (const item of items) {
    if (defaults.has(item.id)) {
      open.add(cleanLane(item));
    }
  }
  return open;
}

/** Cleanup plan grouped into three safety lanes with a sticky summary card. */
export const CleanupPlan = ({
  items,
  cleaning,
  onClean,
  onNavigateTab,
  initialOpenLane,
}: CleanupPlanProps) => {
  const [selected, setSelected] = useState(() => defaultSelection(items));
  const [openLanes, setOpenLanes] = useState<Set<CleanLane>>(() =>
    initialExpandedLanes(items, initialOpenLane),
  );
  const [openDetails, setOpenDetails] = useState<Set<string>>(new Set());
  const [live, setLive] = useState<LiveCleanEvents>({});
  const [quittingId, setQuittingId] = useState<string | null>(null);

  const quitApp = useQuitApp();

  useIpcEvent<unknown>(CLEAN_EVENT, (e) => {
    const ev = cleanEventSchema.safeParse(e.payload);
    if (ev.success) setLive((l) => ({ ...l, [ev.data.id]: ev.data }));
  });

  const reclaimable = items.filter(isCleanable).reduce((n, i) => n + i.bytes, 0);
  const total = selectedTotal(items, selected);
  const selectedCount = items.filter((i) => selected.has(i.id) && isCleanable(i)).length;

  const toggleDetail = (id: string) => {
    setOpenDetails((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleLaneOpen = (lane: CleanLane) => {
    setOpenLanes((prev) => {
      const next = new Set(prev);
      if (next.has(lane)) next.delete(lane);
      else next.add(lane);
      return next;
    });
  };

  const recommended = defaultSelection(items);
  const everything = cleanableIds(items);

  const handleQuitAndClean = async (item: CleanItem) => {
    const appName =
      item.id === 'chrome'
        ? 'Google Chrome'
        : item.id === 'vscode'
          ? 'Visual Studio Code'
          : item.id === 'antigravity'
            ? 'Antigravity IDE'
            : item.id === 'xcode' || item.id === 'xcode_devices' || item.id === 'simulators'
              ? 'Xcode'
              : null;
    if (!appName) return;
    setQuittingId(item.id);
    try {
      const didQuit = await quitApp.mutateAsync(appName);
      if (didQuit) {
        onClean([item.id]);
      }
    } catch {
      // User cancelled native prompt or quit failed
    } finally {
      setQuittingId(null);
    }
  };

  const groupedItems: Record<CleanLane, CleanItem[]> = {
    safe: [],
    rebuild: [],
    yours: [],
  };
  for (const item of items) {
    groupedItems[cleanLane(item)].push(item);
  }

  const toggleGroup = (laneKey: CleanLane, groupItems: CleanItem[]) => {
    const cleanableGroupIds = groupItems.filter(isCleanable).map((i) => i.id);
    const allSelected =
      cleanableGroupIds.length > 0 && cleanableGroupIds.every((id) => selected.has(id));

    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of cleanableGroupIds) next.delete(id);
      } else {
        for (const id of cleanableGroupIds) next.add(id);
      }
      return next;
    });
    if (!allSelected) {
      setOpenLanes((prev) => new Set(prev).add(laneKey));
    }
  };

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      {/* Left: Three collapsible safety-lane cards */}
      <div className="min-w-0 flex-1 space-y-4">
        {GROUPS.map((grp) => {
          const groupList = groupedItems[grp.key];
          if (groupList.length === 0) return null;

          const sortedList = [...groupList].sort(
            (a, b) => Number(isCleanable(b)) - Number(isCleanable(a)) || b.bytes - a.bytes,
          );
          const groupCleanable = sortedList.filter(isCleanable);
          const groupTotal = groupCleanable.reduce((acc, i) => acc + i.bytes, 0);
          const groupSelectedBytes = sortedList
            .filter((i) => selected.has(i.id) && isCleanable(i))
            .reduce((acc, i) => acc + i.bytes, 0);
          const allGroupSelected =
            groupCleanable.length > 0 && groupCleanable.every((i) => selected.has(i.id));
          const isOpen = openLanes.has(grp.key);
          const Icon = grp.icon;

          return (
            <section key={grp.key} className="flex flex-col rounded-[24px] p-2 shadow-edge glass">
              <div className="flex flex-wrap items-center gap-3.5 px-3.5 py-3">
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full',
                    grp.iconWrap,
                  )}
                  aria-hidden
                >
                  <Icon className="size-[18px]" />
                </span>

                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-[17px] font-semibold text-fg">
                    {grp.title}{' '}
                    <span className="font-normal text-fg-muted tabular-nums">
                      · {formatBytes(groupTotal)}
                    </span>
                  </h3>
                  <p className="mt-0.5 text-[13px] text-fg-muted">{grp.description}</p>
                </div>

                {groupCleanable.length > 0 && (
                  <Button
                    variant="glass"
                    size="sm"
                    disabled={cleaning}
                    onClick={() => toggleGroup(grp.key, sortedList)}
                  >
                    {allGroupSelected ? 'Untick all' : 'Tick all'}
                  </Button>
                )}

                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? 'Hide' : 'Show'} ${grp.title}`}
                  onClick={() => toggleLaneOpen(grp.key)}
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg transition-colors hover:bg-list focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <ChevronDown
                    className={cn('size-5 transition-transform', isOpen && 'rotate-180')}
                    aria-hidden
                  />
                </button>
              </div>

              {isOpen ? (
                <ul className="space-y-0.5">
                  {sortedList.map((item) => (
                    <CleanupPlanRow
                      key={item.id}
                      item={item}
                      live={live[item.id]}
                      selected={selected.has(item.id)}
                      expanded={openDetails.has(item.id)}
                      cleaning={cleaning}
                      onToggleSelect={(id) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        })
                      }
                      onToggleExpand={toggleDetail}
                      onQuitAndClean={handleQuitAndClean}
                      quitting={quittingId === item.id}
                      onNavigateTab={onNavigateTab}
                    />
                  ))}
                </ul>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleLaneOpen(grp.key)}
                  className="mx-3 mb-2 ml-[68px] cursor-pointer text-left text-[13px] text-fg-muted underline hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Show {groupList.length} {groupList.length === 1 ? 'item' : 'items'}
                  {groupSelectedBytes > 0 ? ` · ${formatBytes(groupSelectedBytes)} ticked` : ''}
                </button>
              )}
            </section>
          );
        })}
      </div>

      {/* Right: Sticky summary & safety assurances */}
      <aside className="flex w-full shrink-0 flex-col gap-4 rounded-[28px] p-6 shadow-edge glass lg:sticky lg:top-4 lg:w-[340px]">
        <div>
          <div className="text-sm text-fg-muted">You will get back</div>
          <div className="mt-0.5 font-display text-[42px] leading-[1.1] font-semibold tracking-tight text-fg tabular-nums">
            {formatBytes(total)}
          </div>
          <div className="mt-1 text-[13px] text-fg-muted tabular-nums">
            {selectedCount === 0
              ? 'Nothing ticked yet'
              : `${selectedCount} ${selectedCount === 1 ? 'item' : 'items'} ticked of ${formatBytes(reclaimable)}`}
          </div>
        </div>

        {/* Per-lane ticked breakdown */}
        <div className="flex flex-col gap-2">
          {GROUPS.map((grp) => {
            const laneBytes = groupedItems[grp.key]
              .filter((i) => selected.has(i.id) && isCleanable(i))
              .reduce((acc, i) => acc + i.bytes, 0);
            return (
              <div key={grp.key} className="flex items-center gap-2.5 text-sm">
                <span className={cn('size-2 shrink-0 rounded-full', grp.dot)} aria-hidden />
                <span className="flex-1 text-fg-muted">{grp.title}</span>
                <span className="text-fg tabular-nums">{formatBytes(laneBytes)}</span>
              </div>
            );
          })}
        </div>

        {/* One-click quick selections */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="glass"
            size="sm"
            disabled={cleaning}
            onClick={() => setSelected(recommended)}
          >
            Recommended
          </Button>
          <Button
            variant="glass"
            size="sm"
            disabled={cleaning}
            onClick={() => setSelected(everything)}
          >
            Everything
          </Button>
          {selected.size > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={cleaning}
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
          )}
        </div>

        <div className="h-px bg-hairline" />

        {/* Safety guarantees */}
        <div className="flex flex-col gap-2.5 text-[13px] leading-snug text-fg-muted">
          <div className="flex gap-2.5">
            <Trash2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>Your own files go to the Trash, so you can put them back</span>
          </div>
          <div className="flex gap-2.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>Source code, .git and .env are never touched</span>
          </div>
          <div className="flex gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>Apps in use are checked again just before</span>
          </div>
        </div>

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={total === 0 || cleaning}
          onClick={() => onClean([...selected])}
        >
          {cleaning ? <Spinner className="text-current" /> : <Sparkles className="size-4" />}
          Clean selected…
        </Button>

        <p className="text-center text-xs text-fg-muted">
          You will see the full list once more before anything happens
        </p>
      </aside>
    </div>
  );
};
