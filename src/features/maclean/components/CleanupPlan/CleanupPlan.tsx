import { useState } from 'react';
import { Sparkles, ShieldCheck, Layers } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { useIpcEvent } from '@/shared/tauri';
import { Button } from '@/shared/ui/Button';
import { Spinner } from '@/shared/ui/Spinner';
import { Checkbox } from '@/shared/ui/Checkbox';
import {
  CLEAN_EVENT,
  cleanEventSchema,
  type CleanItem,
} from '@/features/maclean/api/maclean.schema';
import { defaultSelection, isCleanable, selectedTotal } from '@/features/maclean/utils/storage';
import { Card } from '@/features/maclean/components/Card';
import { ShortcutBar } from '@/features/maclean/components/ShortcutBar';
import { cleanableIds } from '@/features/maclean/utils/shortcuts';
import { useQuitApp } from '@/features/maclean/api/macleanMutations';
import { CleanupPlanRow } from './CleanupPlanRow';
import type { CleanupPlanProps, LiveCleanEvents } from './CleanupPlan.types';

type GroupKey = 'safe_cache' | 'rebuildable' | 'container_vm' | 'personal';

interface GroupDef {
  key: GroupKey;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
}

const GROUPS: GroupDef[] = [
  {
    key: 'safe_cache',
    title: 'Zero-Risk Caches',
    badge: 'Zero Risk',
    badgeColor: 'border-running/30 bg-running/10 text-running',
    description:
      'Safe to delete immediately. Tools and apps will recreate empty cache directories on demand.',
  },
  {
    key: 'rebuildable',
    title: 'Rebuildable Artifacts',
    badge: 'Rebuildable',
    badgeColor: 'border-primary/30 bg-primary/10 text-primary',
    description:
      'Package manager stores and build directories. Re-downloaded or recompiled on your next build.',
  },
  {
    key: 'container_vm',
    title: 'Containers & SDKs',
    badge: 'Containers & VMs',
    badgeColor: 'border-warn/30 bg-warn/10 text-warn',
    description:
      'Unused container images, build caches, simulator runtimes and virtual machine disks.',
  },
  {
    key: 'personal',
    title: 'Personal & Large Files',
    badge: 'Personal',
    badgeColor: 'border-ember/30 bg-ember/10 text-ember',
    description:
      'Old screenshots and media older than 30 days. Moved to Trash; put back is available in Finder.',
  },
];

const resolveGroupKey = (item: CleanItem): GroupKey => {
  const sc = item.safetyClass;
  if (sc === 'safe_cache') return 'safe_cache';
  if (sc === 'personal') return 'personal';
  if (sc === 'container_vm' || sc === 'sdk' || sc === 'ai_model') return 'container_vm';
  return 'rebuildable';
};

/** The script's cleanup plan grouped by SafetyClass: pick items, one native confirm in Rust, live
 * per-item progress, pre-clean impact analysis, and open-app graceful termination. */
export const CleanupPlan = ({ items, cleaning, onClean, onNavigateTab }: CleanupPlanProps) => {
  const [selected, setSelected] = useState(() => defaultSelection(items));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [live, setLive] = useState<LiveCleanEvents>({});
  const [quittingId, setQuittingId] = useState<string | null>(null);

  const quitApp = useQuitApp();

  useIpcEvent<unknown>(CLEAN_EVENT, (e) => {
    const ev = cleanEventSchema.safeParse(e.payload);
    if (ev.success) setLive((l) => ({ ...l, [ev.data.id]: ev.data }));
  });

  const reclaimable = items.filter(isCleanable).reduce((n, i) => n + i.bytes, 0);
  const total = selectedTotal(items, selected);

  const toggleSet = (id: string, setter: React.Dispatch<React.SetStateAction<Set<string>>>) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
    a.size > 0 && a.size === b.size && [...a].every((x) => b.has(x));
  const recommended = defaultSelection(items);
  const everything = cleanableIds(items);
  const shortcuts = [
    {
      label: 'Recommended',
      hint: 'Everything that comes back on its own. Unused Docker images stay unticked: you may still want them.',
      bytes: selectedTotal(items, recommended),
      active: same(selected, recommended),
      onClick: () => setSelected(recommended),
    },
    {
      label: 'Everything',
      hint: 'Every item that can be cleaned right now, including unused Docker images.',
      bytes: selectedTotal(items, everything),
      active: same(selected, everything),
      onClick: () => setSelected(everything),
    },
  ];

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

  // Group items by safety class
  const groupedItems: Record<GroupKey, CleanItem[]> = {
    safe_cache: [],
    rebuildable: [],
    container_vm: [],
    personal: [],
  };

  for (const item of items) {
    groupedItems[resolveGroupKey(item)].push(item);
  }

  // Pre-clean impact summary calculations
  const selectedItems = items.filter((i) => selected.has(i.id));
  const rebuildItems = selectedItems.filter((i) => resolveGroupKey(i) === 'rebuildable');
  const rebuildBytes = rebuildItems.reduce((acc, i) => acc + i.bytes, 0);

  const toggleGroup = (groupItems: CleanItem[]) => {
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
  };

  return (
    <div className="space-y-4">
      {/* Pre-Clean Impact Summary */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ember/10 text-ember">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-fg">
                Pre-Clean Impact Analysis ·{' '}
                <span className="font-semibold text-fg">{formatBytes(total)}</span> selected
              </p>
              <p className="text-xs text-fg-muted">
                {rebuildBytes > 0 ? (
                  <span>
                    ~{formatBytes(rebuildBytes)} will be re-downloaded or recompiled across{' '}
                    {rebuildItems.length} toolchain{rebuildItems.length === 1 ? '' : 's'} on
                    subsequent builds.
                  </span>
                ) : (
                  <span>Zero rebuild cost — all selected items are safe caches.</span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-fg-subtle">
            <Layers className="h-4 w-4" />
            <span>Source code & git branches strictly protected</span>
          </div>
        </div>
      </div>

      <Card
        title="Cleanup plan"
        aside={
          <span className="text-xs text-fg-subtle">
            Categorized by safety class · live skip re-checking
          </span>
        }
      >
        <ShortcutBar
          label="One click:"
          shortcuts={shortcuts}
          onClear={selected.size > 0 && !cleaning ? () => setSelected(new Set()) : undefined}
          className="border-b border-hairline px-5 py-2.5"
        />

        <div className="divide-y divide-border">
          {GROUPS.map((grp) => {
            const groupList = groupedItems[grp.key];
            if (groupList.length === 0) return null;

            // Sort within group: cleanable first, then size descending
            const sortedList = [...groupList].sort(
              (a, b) => Number(isCleanable(b)) - Number(isCleanable(a)) || b.bytes - a.bytes,
            );

            const groupCleanable = sortedList.filter(isCleanable);
            const groupTotal = groupList.reduce((acc, i) => acc + i.bytes, 0);
            const groupSelectedCount = sortedList.filter((i) => selected.has(i.id)).length;
            const allGroupSelected =
              groupCleanable.length > 0 && groupCleanable.every((i) => selected.has(i.id));

            return (
              <div key={grp.key} className="py-2">
                {/* Group Header */}
                <div className="bg-panel/50 flex flex-wrap items-center justify-between gap-3 px-5 py-2">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      ariaLabel={`Select all in ${grp.title}`}
                      checked={allGroupSelected}
                      disabled={groupCleanable.length === 0 || cleaning}
                      onChange={() => toggleGroup(sortedList)}
                    />
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-fg">{grp.title}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${grp.badgeColor}`}
                      >
                        {grp.badge}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-fg-subtle">
                      {groupSelectedCount}/{groupList.length} items
                    </span>
                    <span className="text-xs font-medium text-fg-muted tabular-nums">
                      {formatBytes(groupTotal)}
                    </span>
                  </div>
                </div>
                <p className="px-5 py-1 text-xs text-fg-subtle">{grp.description}</p>

                <ul className="divide-y divide-border/60">
                  {sortedList.map((item) => (
                    <CleanupPlanRow
                      key={item.id}
                      item={item}
                      live={live[item.id]}
                      selected={selected.has(item.id)}
                      expanded={open.has(item.id)}
                      cleaning={cleaning}
                      onToggleSelect={(id) => toggleSet(id, setSelected)}
                      onToggleExpand={(id) => toggleSet(id, setOpen)}
                      onQuitAndClean={handleQuitAndClean}
                      quitting={quittingId === item.id}
                      onNavigateTab={onNavigateTab}
                    />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
          <p className="text-sm text-fg-muted tabular-nums">
            Selected <span className="font-semibold text-fg">{formatBytes(total)}</span> of{' '}
            {formatBytes(reclaimable)} reclaimable
          </p>
          <Button
            size="sm"
            disabled={total === 0 || cleaning}
            onClick={() => onClean([...selected])}
          >
            {cleaning ? <Spinner className="text-current" /> : <Sparkles className="h-4 w-4" />}
            Clean selected…
          </Button>
        </footer>
      </Card>
    </div>
  );
};
