import { useState, useCallback, type ReactNode } from 'react';
import { ChevronDown, History, RotateCw, X } from 'lucide-react';
import { z } from 'zod';
import { formatTime } from '@/shared/lib/format';
import { IpcError, ipc, CMD } from '@/shared/tauri';
import { Button } from '@/shared/ui/Button';
import { ErrorPanel } from '@/shared/ui/ErrorPanel';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { ProjectsPanel } from '@/features/maclean/components/ProjectsPanel';
import { AppDataPanel } from '@/features/maclean/components/AppDataPanel';
import { laneTotals, type CleanLane } from '@/features/maclean/utils/storage';
import { cn } from '@/shared/lib/cn';
import { useStorageReport } from '@/features/maclean/api/useStorageReport';
import { useClean, useCleanJournal } from '@/features/maclean/api/macleanMutations';
import { DiskSummary } from '@/features/maclean/components/DiskSummary';
import { SpaceExplorer } from '@/features/maclean/components/SpaceExplorer';
import { StorageBreakdown, StorageMap } from '@/features/maclean/components/StorageMap';
import { VolumesList } from '@/features/maclean/components/VolumesList';
import { CleanupPlan } from '@/features/maclean/components/CleanupPlan';
import { WorthALook } from '@/features/maclean/components/WorthALook';
import { CleanJournalDialog } from '@/features/maclean/components/CleanJournalDialog';
import { UsageBar } from '@/features/maclean/components/UsageBar';
import { DeepScanCard } from '@/features/maclean/components/DeepScanCard';
import { LargeFiles } from '@/features/maclean/components/LargeFiles';
import { CleanSummaryBanner } from '@/features/maclean/components/CleanSummaryBanner';
import { StorageSkeleton } from '@/features/maclean/components/StorageSkeleton';
import { WeeklyTrendsCard } from '@/features/maclean/components/WeeklyTrendsCard';
import { GhostLeftoversCard } from '@/features/maclean/components/GhostLeftoversCard';
import { DuplicateFilesCard } from '@/features/maclean/components/DuplicateFilesCard';
import { AppUninstaller } from '@/features/maclean/components/AppUninstaller';
import { useStorageIndex } from '@/features/maclean/api/useStorageIndex';
import { ConsentGate } from '@/shared/privacy';
import { useAppDispatch } from '@/shared/state/hooks';
import { setActiveTab } from '@/shared/state/uiSlice';

type View = 'overview' | 'free' | 'explore';

/** A titled section that mounts its tool only when opened, so nothing scans
 * until you ask for it. */
const MoreSection = ({
  title,
  what,
  children,
}: {
  title: string;
  what: string;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-[24px] shadow-edge glass">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-[24px] px-5 py-4 text-left hover:bg-list focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-fg">{title}</span>
          <span className="block text-[13px] text-fg-muted">{what}</span>
        </span>
        <ChevronDown
          className={cn('size-5 text-fg-subtle transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && <div className="space-y-4 border-t border-hairline p-4">{children}</div>}
    </section>
  );
};

/** Storage in three views: how full and what can come back; free it up by
 * lane; explore any folder. Every deletion is confirmed natively in Rust. */
const StorageView = () => {
  const dispatch = useAppDispatch();
  const [view, setView] = useState<View>('overview');
  const [preferredLane, setPreferredLane] = useState<CleanLane | undefined>(undefined);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const report = useStorageReport();
  const storageIndex = useStorageIndex();
  const clean = useClean();
  const journal = useCleanJournal(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [targetNodeId, setTargetNodeId] = useState<number | null>(null);

  const handleNavigatePath = useCallback(async (path: string) => {
    try {
      const resolved = await ipc(CMD.MACLEAN_INDEX_RESOLVE_PATH, { path }, z.number().nullable());
      if (resolved != null) {
        setTargetNodeId(resolved);
        setView('explore');
      }
    } catch (err) {
      console.warn('Failed to resolve path to index node:', err);
    }
  }, []);

  const openFreeLane = (lane?: CleanLane) => {
    setPreferredLane(lane);
    setView('free');
  };

  const runClean = (ids: string[]) => {
    setBannerDismissed(false);
    clean.mutate(ids);
  };

  const r = report.data;
  const scanning = report.isFetching;
  const p = report.progress;
  const cancelled = report.error instanceof IpcError && report.error.kind === 'cancelled';
  const lanes = r ? laneTotals(r.items) : null;
  const reclaimable = lanes ? lanes.safe.bytes + lanes.rebuild.bytes + lanes.yours.bytes : 0;

  const status = scanning
    ? p
      ? `Measuring ${p.label}… ${p.done}/${p.total}`
      : 'Reading disk usage…'
    : r
      ? `Checked ${formatTime(r.scannedAt * 1000)} · nothing is removed until you say so`
      : 'Nothing is removed until you say so';

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pb-3">
        <SegmentedControl<View>
          ariaLabel="Storage view"
          value={view}
          onChange={(v) => {
            if (v !== 'free') setPreferredLane(undefined);
            setView(v);
          }}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'free', label: 'Free up space' },
            { value: 'explore', label: 'Explore' },
          ]}
        />
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-fg-muted tabular-nums md:inline">{status}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Cleanup history"
            title="Cleanup history"
            onClick={() => setHistoryOpen(true)}
          >
            <History className="h-4 w-4" />
          </Button>
          {scanning ? (
            <Button variant="secondary" size="sm" onClick={report.cancel}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              disabled={clean.isPending}
              onClick={report.rescan}
            >
              <RotateCw className="h-4 w-4" />
              {r ? 'Check again' : 'Check'}
            </Button>
          )}
        </div>
      </div>
      {scanning && (
        <UsageBar pct={p ? (p.done * 100) / p.total : 2} className="h-0.5 shrink-0 rounded-none" />
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-[90rem] space-y-5 py-3 pr-1">
          {report.isError && !cancelled && !r ? (
            <ErrorPanel error={report.error} fallback="The scan failed" onRetry={report.rescan} />
          ) : !r || !lanes ? (
            cancelled ? (
              <p className="text-sm text-fg-muted">Check cancelled. Nothing was measured.</p>
            ) : (
              <StorageSkeleton />
            )
          ) : view === 'overview' ? (
            <>
              {clean.data && !bannerDismissed && (
                <CleanSummaryBanner
                  result={clean.data}
                  disk={r.disk}
                  rebuildBytes={lanes.rebuild.bytes}
                  onOpenFree={() => openFreeLane('rebuild')}
                  onDismiss={() => setBannerDismissed(true)}
                />
              )}

              <DiskSummary
                disk={r.disk}
                lastClean={journal.data?.[0]}
                lanes={lanes}
                reclaimable={reclaimable}
                cleaning={clean.isPending}
                onCleanSafe={() => runClean(lanes.safe.ids)}
                onOpenFree={openFreeLane}
              />

              <StorageBreakdown report={r} onExplore={() => setView('explore')} />

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <WeeklyTrendsCard onNavigatePath={handleNavigatePath} />
                <WorthALook insights={r.insights} causes={r.causes} />
              </div>
            </>
          ) : view === 'free' ? (
            <>
              {clean.data && !bannerDismissed && (
                <CleanSummaryBanner
                  result={clean.data}
                  disk={r.disk}
                  rebuildBytes={lanes.rebuild.bytes}
                  onDismiss={() => setBannerDismissed(true)}
                />
              )}

              <CleanupPlan
                key={`${r.scannedAt}-${preferredLane ?? 'default'}`}
                items={r.items}
                cleaning={clean.isPending}
                onClean={runClean}
                onNavigateTab={(t) => dispatch(setActiveTab(t))}
                initialOpenLane={preferredLane}
              />

              <h2 className="pt-2 font-display text-base font-semibold text-fg">
                More places to look
              </h2>
              <MoreSection
                title="Build folders in your projects"
                what="node_modules, .next, target, Pods and .venv. They come back on your next install or build."
              >
                <ProjectsPanel />
              </MoreSection>
              <MoreSection
                title="Apps and AI tools"
                what="App caches, AI agent backups, virtual machines and models"
              >
                <AppDataPanel />
              </MoreSection>
              <MoreSection
                title="Apps you no longer use"
                what="Remove an app together with everything it left around your Mac"
              >
                <AppUninstaller />
              </MoreSection>
              <MoreSection
                title="Big files, duplicates and leftovers"
                what="Large files, identical copies, and what uninstalled apps left behind"
              >
                {r.largeFiles.length > 0 && <LargeFiles files={r.largeFiles} />}
                <DuplicateFilesCard />
                <GhostLeftoversCard />
              </MoreSection>
            </>
          ) : (
            <>
              {storageIndex.summary ? (
                <SpaceExplorer
                  summary={storageIndex.summary}
                  targetNodeId={targetNodeId}
                  onRescan={() => {
                    storageIndex.startScan();
                    report.rescan();
                  }}
                />
              ) : (
                <StorageMap report={r} />
              )}
              <VolumesList report={r} />
              <DeepScanCard
                unexplainedBytes={r.map.find((m) => m.id === 'other')?.bytes ?? 0}
                dataUsedBytes={r.disk.dataUsedBytes}
              />
            </>
          )}
        </div>
      </div>
      <CleanJournalDialog open={historyOpen} onOpenChange={setHistoryOpen} />
    </div>
  );
};

export const StoragePage = () => (
  <ConsentGate
    source="library_scan"
    reason="Storage measures folder sizes under ~/Library (caches, logs, app leftovers) to show what can be cleaned. It reads sizes and names only, never file contents."
  >
    <StorageView />
  </ConsentGate>
);
