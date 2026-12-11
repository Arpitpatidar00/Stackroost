import {
  CircleAlert,
  CircleCheck,
  HardDrive,
  LayoutGrid,
  MemoryStick,
  Network,
  Server,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useAppDispatch } from '@/shared/state/hooks';
import { setActiveTab } from '@/shared/state/uiSlice';
import { useModuleEnabled } from '@/shared/modules';
import { useLicense } from '@/shared/license';
import { LicenseCard } from '@/features/license/components/LicenseCard';
import { Button } from '@/shared/ui/Button';
import { Skeleton } from '@/shared/ui/Skeleton';
import { cn } from '@/shared/lib/cn';
import { useHomeIssues } from '../../api/useHomeIssues';
import type { CardTone, HomeCard } from '../../api/homeIssues';

const CARD_ICON: Record<HomeCard['id'], LucideIcon> = {
  services: LayoutGrid,
  ports: Network,
  servers: Server,
  storage: HardDrive,
  memory: MemoryStick,
};

const TONE: Record<CardTone, { chip: string; dot: string }> = {
  ok: { chip: 'bg-success-soft text-success', dot: 'bg-success' },
  warn: { chip: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  danger: { chip: 'bg-danger-soft text-destructive', dot: 'bg-destructive' },
};

/** What needs you first, then one tile per enabled area (PLAN F.2). */
export const HomePage = () => {
  const dispatch = useAppDispatch();
  const { issues, cards, isLoading, checkedServers } = useHomeIssues();
  const remoteOn = useModuleEnabled('remote');
  const license = useLicense().data;

  if (license?.enforced && !license.plan) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-y-auto px-6 py-4">
        <LicenseCard />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto px-6 py-4">
      <section className="rounded-2xl p-2 shadow-edge glass" aria-labelledby="home-worth">
        <h2 id="home-worth" className="px-4 pt-3 pb-2 font-display text-base font-semibold text-fg">
          {issues.length === 0
            ? 'Nothing needs you'
            : `${issues.length} ${issues.length === 1 ? 'thing' : 'things'} worth a look`}
        </h2>
        {isLoading && issues.length === 0 ? (
          <Skeleton lines={2} className="px-4 pb-3" />
        ) : issues.length === 0 ? (
          <p className="flex items-center gap-3 px-4 pb-4 text-sm text-fg-muted">
            <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
            No failed services, low disk, memory trouble, down monitors or stray ports right now.
          </p>
        ) : (
          <ul className="flex flex-col">
            {issues.map((issue) => {
              const red = issue.severity === 'red';
              const Icon = red ? CircleAlert : TriangleAlert;
              return (
                <li
                  key={issue.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 hover:bg-list"
                >
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-full',
                      red ? 'bg-danger-soft text-destructive' : 'bg-warning-soft text-warning',
                    )}
                  >
                    <Icon className="size-[18px]" aria-label={red ? 'Problem' : 'Warning'} />
                  </span>
                  <span className="min-w-0 flex-[1_1_240px]">
                    <span className="block text-[15px] font-medium text-fg">{issue.title}</span>
                    <span className="mt-0.5 block text-[13px] text-fg-muted">{issue.detail}</span>
                  </span>
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() => dispatch(setActiveTab(issue.tab))}
                  >
                    {issue.cta}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {cards.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
          {cards.map((c) => {
            const Icon = CARD_ICON[c.id];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => dispatch(setActiveTab(c.tab))}
                className="flex min-h-[128px] cursor-pointer flex-col gap-2 rounded-2xl p-4 text-left shadow-edge glass transition-colors hover:bg-glass-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-full bg-list text-fg-muted">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="flex-1 text-sm font-medium text-fg">{c.label}</span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                      TONE[c.tone].chip,
                    )}
                  >
                    <span className={cn('size-1.5 rounded-full', TONE[c.tone].dot)} aria-hidden />
                    {c.state}
                  </span>
                </span>
                <span className="font-display text-2xl font-semibold tracking-tight text-fg">
                  {c.value}
                </span>
                <span className="-mt-1 text-[13px] text-fg-muted">{c.detail}</span>
              </button>
            );
          })}
        </div>
      )}

      {remoteOn && (
        <p className="text-xs text-fg-subtle">
          {checkedServers > 0
            ? `Server status comes from the last check of ${checkedServers} server${checkedServers === 1 ? '' : 's'}. Home never connects on its own.`
            : 'Open a server on the Servers page to include it here. Home never connects on its own.'}
        </p>
      )}
    </div>
  );
};
