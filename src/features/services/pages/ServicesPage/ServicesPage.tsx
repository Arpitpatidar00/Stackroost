import { useMemo, useState } from 'react';
import { Activity, LayoutGrid, Play, Plus, RefreshCw, Square } from 'lucide-react';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '@/shared/state/hooks';
import { setCardOrder, setLayout, type Layout } from '@/shared/state/settingsSlice';
import { applyCardOrder, mergeVisibleOrder } from '@/features/services/utils/cardOrder';
import {
  useBulkPower,
  isRunning,
  isStartable,
  summarizeBulk,
  type BulkResult,
} from './useBulkPower';
import { useReconciledServices, type ReconciledService } from '@/shared/brew';
import { confirmBulk } from '@/shared/tauri';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorPanel } from '@/shared/ui/ErrorPanel';
import { StatusHero } from '@/shared/ui/StatusHero';
import { Button } from '@/shared/ui/Button';
import { SearchField } from '@/shared/ui/SearchField';
import { SegmentedControl, type SegmentOption } from '@/shared/ui/SegmentedControl';
import { ServiceGrid } from '@/features/services/components/ServiceGrid';
import { ServiceList } from '@/features/services/components/ServiceList';
import { ConnectServiceModal } from '@/features/services/components/ConnectServiceModal';
import { cn } from '@/shared/lib/cn';

const MAX_NAMES = 8;
const nameList = (svcs: ReconciledService[]) => {
  const names = svcs.map((s) => s.displayName);
  return names.length <= MAX_NAMES
    ? names.join(', ')
    : `${names.slice(0, MAX_NAMES).join(', ')} +${names.length - MAX_NAMES} more`;
};

type FilterOption = 'all' | 'running' | 'stopped';
const FILTER_OPTIONS: SegmentOption<FilterOption>[] = [
  { value: 'all', label: 'All' },
  { value: 'running', label: 'Running' },
  { value: 'stopped', label: 'Stopped' },
];

const LAYOUT_OPTIONS: SegmentOption<Layout>[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
];

export const ServicesPage = () => {
  const { services, isPending, isError, error, isFetching, refetch } = useReconciledServices();
  const layout = useAppSelector((s) => s.settings.layout);
  const cardOrder = useAppSelector((s) => s.settings.cardOrder);
  const dispatch = useAppDispatch();
  const bulk = useBulkPower();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterOption>('all');
  const [connectOpen, setConnectOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const ordered = useMemo(() => applyCardOrder(services, cardOrder), [services, cardOrder]);

  const runningServices = useMemo(() => services.filter(isRunning), [services]);
  const startableServices = useMemo(() => services.filter(isStartable), [services]);

  const totalMemoryMb = useMemo(() => {
    return services.reduce((acc, s) => acc + (s.memoryBytes ?? 0), 0) / (1024 * 1024);
  }, [services]);
  const totalMemoryDisplay =
    totalMemoryMb >= 1024 ? (totalMemoryMb / 1024).toFixed(1) : Math.round(totalMemoryMb);
  const totalMemoryUnit = totalMemoryMb >= 1024 ? 'GB' : 'MB';

  const filtered = useMemo(() => {
    let list = ordered;
    if (filter === 'running') list = list.filter(isRunning);
    else if (filter === 'stopped') list = list.filter((s) => !isRunning(s));
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) => s.displayName.toLowerCase().includes(q) || s.formula.toLowerCase().includes(q),
    );
  }, [ordered, filter, query]);

  const handleReorder = (visible: string[]) =>
    dispatch(setCardOrder(mergeVisibleOrder(ordered, visible)));

  const runBulk = async (verb: string, action: () => Promise<BulkResult>) => {
    setBusy(true);
    try {
      const res = await action();
      const msg = summarizeBulk(verb, res);
      if (res.failed > 0) toast.error(msg);
      else toast.success(msg);
    } finally {
      setBusy(false);
    }
  };

  const onStartAll = () => runBulk('Started', () => bulk.startMany(startableServices));

  const onStopAll = async () => {
    const confirmed = await confirmBulk({
      title: 'Stop all services',
      message: `Stop all ${runningServices.length} running service${runningServices.length === 1 ? '' : 's'}?\n${nameList(runningServices)}`,
      action: 'Stop all',
    });
    if (confirmed) await runBulk('Stopped', () => bulk.stopMany(runningServices));
  };

  const unhealthy = runningServices.filter((s) => s.status === 'starting').length;
  const failed = services.filter((s) => s.status === 'error').length;
  const filterOptions: SegmentOption<FilterOption>[] = FILTER_OPTIONS.map((o) => ({
    ...o,
    label: `${o.label} ${
      o.value === 'all'
        ? services.length
        : o.value === 'running'
          ? runningServices.length
          : services.length - runningServices.length
    }`,
  }));

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto pr-1">
      <ConnectServiceModal open={connectOpen} onOpenChange={setConnectOpen} />

      <StatusHero
        icon={Activity}
        tone={failed ? 'danger' : unhealthy ? 'warn' : runningServices.length ? 'ok' : 'neutral'}
        title={
          services.length === 0
            ? 'No services yet'
            : runningServices.length === 0
              ? 'Nothing is running'
              : `${runningServices.length} of ${services.length} services running`
        }
        detail={
          services.length === 0
            ? 'Add a database or server from Homebrew to start it from here.'
            : failed
              ? `${failed} failed to start. Open it below to see why.`
              : runningServices.length === 0
                ? 'Flip a switch below to start one, or start them all.'
                : `Everything that is on is working. Using ${totalMemoryDisplay} ${totalMemoryUnit} of memory.`
        }
        actions={
          <>
            {services.length > 0 &&
              (runningServices.length > 0 ? (
                <Button variant="glass" disabled={busy} onClick={() => void onStopAll()}>
                  <Square className="size-3.5" />
                  Stop all
                </Button>
              ) : (
                <Button variant="glass" disabled={busy} onClick={onStartAll}>
                  <Play className="size-3.5" />
                  Start all
                </Button>
              ))}
            <Button variant="primary" onClick={() => setConnectOpen(true)}>
              <Plus className="size-4" />
              Add a service
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Show"
          value={filter}
          options={filterOptions}
          onChange={setFilter}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            placeholder="Search services"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-64 max-w-full"
          />
          <SegmentedControl
            ariaLabel="Layout"
            value={layout}
            options={LAYOUT_OPTIONS}
            onChange={(v) => dispatch(setLayout(v))}
          />
          <Button
            variant="glass"
            size="icon"
            aria-label="Refresh"
            title="Refresh"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn(isFetching && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Main Service cards grid / list */}
      <div className="min-h-0 flex-1">
        {isPending ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-xl glass" />
            ))}
          </div>
        ) : isError && services.length === 0 ? (
          <ErrorPanel
            error={error}
            fallback="Failed to load services"
            onRetry={() => void refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<LayoutGrid className="size-10" />}
            title="No services"
            description={
              query ? 'Nothing matches your search query.' : 'Add a service to get started.'
            }
          />
        ) : layout === 'grid' ? (
          <ServiceGrid services={filtered} onReorder={handleReorder} />
        ) : (
          <ServiceList services={filtered} />
        )}
      </div>
      {services.length > 0 && (
        <p className="text-xs text-fg-subtle">Services keep running when you close the window.</p>
      )}
    </div>
  );
};
