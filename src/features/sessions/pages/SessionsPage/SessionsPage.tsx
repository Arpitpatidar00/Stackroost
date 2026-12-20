import { useMemo } from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/shared/state/hooks';
import { clearAllSessions } from '@/shared/state/sessionsSlice';
import { setCardOrder } from '@/shared/state/settingsSlice';
import { useReconciledServices } from '@/shared/brew';
import { applyCardOrder } from '@/features/services/utils/cardOrder';
import { useDragReorder } from '@/shared/lib/useDragReorder';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { SessionCard } from '@/features/sessions/components/SessionCard';

export const SessionsPage = () => {
  const { services } = useReconciledServices();
  const runs = useAppSelector((s) => s.sessions.runs);
  const cardOrder = useAppSelector((s) => s.settings.cardOrder);
  const dispatch = useAppDispatch();
  const hasRuns = Object.values(runs).some((r) => r.length > 0);

  // Shares the dashboard's card order — reordering here reflects there and back.
  const ordered = useMemo(() => applyCardOrder(services, cardOrder), [services, cardOrder]);
  const { dragId, overId, getItemProps } = useDragReorder(
    ordered.map((s) => s.formula),
    (next) => dispatch(setCardOrder(next)),
  );

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto pr-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs text-fg-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-[4px] bg-ember" aria-hidden /> Ran that day
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-[4px] bg-list" aria-hidden /> Off
          </span>
          <span>Last 14 days, oldest on the left</span>
        </div>
        {hasRuns && (
          <Button variant="dangerGhost" size="sm" onClick={() => dispatch(clearAllSessions())}>
            <Trash2 className="size-4" />
            Clear history
          </Button>
        )}
      </div>

      <div className="space-y-3">
        {ordered.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-8 w-8" />}
            title="No services"
            description="Add a service and its history shows up here."
          />
        ) : (
          ordered.map((s, i) => (
            <div
              key={s.formula}
              {...getItemProps(i, s.formula)}
              className={cn(
                'cursor-grab rounded-xl transition active:cursor-grabbing',
                dragId === s.formula && 'opacity-40',
                overId === s.formula && dragId !== s.formula && 'ring-2 ring-ember',
              )}
            >
              <SessionCard
                formula={s.formula}
                displayName={s.displayName}
                runs={runs[s.formula] ?? []}
              />
            </div>
          ))
        )}
      </div>
      <p className="text-xs text-fg-subtle">
        History is recorded while Stackroost is open and stays on this Mac.
        {ordered.length > 1 && ' Drag a row to reorder.'}
      </p>
    </div>
  );
};
