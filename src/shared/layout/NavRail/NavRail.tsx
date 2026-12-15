import { Settings, type LucideIcon } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/shared/state/hooks';
import { setActiveTab, type Tab } from '@/shared/state/uiSlice';
import { HOME_NAV, hubOfTab, useModuleEnabled, useVisibleHubs } from '@/shared/modules';
import { Mark } from '@/shared/ui/Logo';
import { cn } from '@/shared/lib/cn';

/** Icon with its name underneath: the label is always visible, so nobody has
 * to hover to learn what a hub is. */
const RailButton = ({
  label,
  icon: Icon,
  active,
  badge,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  badge?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={cn(
      'group flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl pt-1 pb-1.5 text-[11px] leading-tight transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
      active ? 'font-semibold text-fg' : 'text-sidebar-foreground hover:text-fg',
    )}
  >
    <span
      className={cn(
        'relative flex h-8 w-11 items-center justify-center rounded-full transition-colors',
        active
          ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-ring-ember'
          : 'group-hover:bg-sidebar-accent group-hover:text-sidebar-accent-foreground',
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {badge && (
        <span className="absolute top-0.5 right-1.5 size-2 rounded-full bg-ember" aria-hidden />
      )}
    </span>
    <span className="line-clamp-2 max-w-full px-0.5 text-center break-words">{label}</span>
  </button>
);

/** One entry per hub (PLAN F.1) — the pages inside a hub are tabs (`HubTabs`). */
export const NavRail = () => {
  const activeTab = useAppSelector((s) => s.ui.activeTab);
  const lastTabByHub = useAppSelector((s) => s.ui.lastTabByHub);
  const dispatch = useAppDispatch();
  const hubs = useVisibleHubs();
  const homebrewOn = useModuleEnabled('homebrew');
  const activeHub = hubOfTab(activeTab);

  const select = (tab: Tab) => dispatch(setActiveTab(tab));

  return (
    <nav
      aria-label="Main Navigation"
      className="sr-rail z-30 flex min-h-0 w-[76px] flex-1 shrink-0 flex-col items-center gap-3 rounded-2xl bg-sidebar/80 px-1.5 py-3 shadow-float glass select-none"
    >
      <div className="flex items-center justify-center pt-1">
        <button
          type="button"
          onClick={() => select('home')}
          aria-label="Stackroost Home"
          className="cursor-pointer rounded-full transition-transform duration-200 outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        >
          <Mark size={32} />
        </button>
      </div>

      <div className="flex w-full flex-col items-center gap-1">
        <RailButton
          label={HOME_NAV.label}
          icon={HOME_NAV.icon}
          active={activeTab === 'home'}
          onClick={() => select('home')}
        />
        {hubs.map((hub) => {
          const remembered = lastTabByHub[hub.id];
          const target = hub.tabs.find((t) => t.tab === remembered)?.tab ?? hub.tabs[0].tab;
          return (
            <RailButton
              key={hub.id}
              label={hub.label}
              icon={hub.icon}
              active={activeHub === hub.id}
              badge={hub.id === 'local' && homebrewOn}
              onClick={() => select(target)}
            />
          );
        })}
      </div>

      <div className="mt-auto flex w-full flex-col items-center border-t border-hairline pt-2">
        <RailButton
          label="Settings"
          icon={Settings}
          active={activeTab === 'settings'}
          onClick={() => select('settings')}
        />
      </div>
    </nav>
  );
};
