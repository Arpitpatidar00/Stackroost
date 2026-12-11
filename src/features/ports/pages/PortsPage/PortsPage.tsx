import { useMemo, useState } from 'react';
import { CircleCheck, Network, RefreshCw, SearchX, TriangleAlert } from 'lucide-react';
import { usePorts } from '@/features/ports/api/usePorts';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Panel } from '@/shared/ui/Panel';
import { Button } from '@/shared/ui/Button';
import { SearchField } from '@/shared/ui/SearchField';
import { Switch } from '@/shared/ui/Switch';
import { StatusHero } from '@/shared/ui/StatusHero';
import { checkPort } from '@/features/ports/utils/portCheck';
import { PortsTable } from '@/features/ports/components/PortsTable';
import { PortsTableSkeleton } from '@/features/ports/components/PortsTableSkeleton';
import { cn } from '@/shared/lib/cn';

export const PortsPage = () => {
  const [query, setQuery] = useState('');
  const [listeningOnly, setListeningOnly] = useState(true);
  const { data, isPending, isError, error, isFetching, refetch } = usePorts(listeningOnly);

  const filtered = useMemo(() => {
    const rows = data ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (p) =>
        p.command.toLowerCase().includes(q) ||
        String(p.port).includes(q) ||
        String(p.pid).includes(q) ||
        p.user.toLowerCase().includes(q),
    );
  }, [data, query]);

  const total = data?.length ?? 0;
  const stray = (data ?? []).filter((p) => p.detached).length;
  const [portQuery, setPortQuery] = useState('');
  const check = portQuery.trim() ? checkPort(data ?? [], portQuery) : null;
  const noun = listeningOnly ? 'listening' : 'active';

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <StatusHero
        icon={stray ? TriangleAlert : Network}
        tone={isPending ? 'neutral' : stray ? 'warn' : 'ok'}
        title={
          isPending
            ? 'Checking ports…'
            : query
              ? `${filtered.length} of ${total} ${noun} ports shown`
              : `${total} ${noun} port${total === 1 ? '' : 's'}`
        }
        detail={
          stray
            ? `${stray} ${stray === 1 ? 'is' : 'are'} still running after the terminal that started ${stray === 1 ? 'it' : 'them'} closed.`
            : 'Need a port for something new? Check it here first.'
        }
        actions={
          <div className="flex items-center gap-2">
            <label htmlFor="port-check" className="text-sm text-fg-muted">
              Check a port
            </label>
            <input
              id="port-check"
              inputMode="numeric"
              placeholder="3000"
              value={portQuery}
              onChange={(e) => setPortQuery(e.target.value)}
              className="h-10 w-24 rounded-full border border-input bg-paper px-3 text-center font-mono text-sm text-fg placeholder:text-fg-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
          </div>
        }
      />

      {check && (
        <p
          role="status"
          className={cn(
            'flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm text-fg',
            check.kind === 'free'
              ? 'border-success/30 bg-success-soft'
              : check.kind === 'taken'
                ? 'border-warning/30 bg-warning-soft'
                : 'border-hairline bg-list',
          )}
        >
          {check.kind === 'free' ? (
            <>
              <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
              <span>
                <b className="font-semibold">Port {check.port} is free.</b> Nothing{' '}
                {listeningOnly ? 'is listening' : 'is using it'} right now.
              </span>
            </>
          ) : check.kind === 'taken' ? (
            <>
              <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden />
              <span>
                <b className="font-semibold">Port {check.port} is taken</b> by {check.by.command}{' '}
                (process {check.by.pid}).
                {check.suggestion && ` ${check.suggestion} is free.`}
              </span>
            </>
          ) : (
            <span className="text-fg-muted">Type a number from 1 to 65535.</span>
          )}
        </p>
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <SearchField
          placeholder="Search port, app or process number"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 w-72 max-w-full"
        />
        <div className="flex items-center gap-3">
          <label
            htmlFor="ports-listening-only-toggle"
            className="flex cursor-pointer items-center gap-2 text-sm text-fg-muted select-none"
          >
            <Switch
              id="ports-listening-only-toggle"
              checked={listeningOnly}
              onChange={setListeningOnly}
              ariaLabel="Listening ports only"
            />
            <span>Listening only</span>
          </label>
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

      {/* Main Table panel */}
      <Panel className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden p-0">
        {isPending ? (
          <PortsTableSkeleton />
        ) : isError ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="rounded-lg border border-destructive/30 bg-danger-soft px-4 py-3 text-sm text-destructive">
              {error instanceof Error ? error.message : 'Failed to list ports'}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={query ? <SearchX className="size-10" /> : <Network className="size-10" />}
            title={query ? 'No matches' : listeningOnly ? 'No listening ports' : 'No active ports'}
            description={
              query
                ? `Nothing matches “${query.trim()}”.`
                : listeningOnly
                  ? 'Nothing is listening right now. Apps that open a port will show up here.'
                  : 'No processes are holding a network connection.'
            }
          />
        ) : (
          <PortsTable ports={filtered} />
        )}
      </Panel>
      <p className="shrink-0 text-xs text-fg-subtle">
        Stopping a process always shows exactly which one first, and asks before anything happens.
      </p>
    </div>
  );
};
