import { ChevronRight, Home, HardDrive } from 'lucide-react';
import type { BreadcrumbsProps } from './SpaceExplorer.types';

export const NodeBreadcrumbs = ({ breadcrumbs, onJump }: BreadcrumbsProps) => {
  if (breadcrumbs.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 overflow-x-auto py-1 text-xs">
      {breadcrumbs.map((crumb, idx) => {
        const isLast = idx === breadcrumbs.length - 1;
        const isRoot = idx === 0;
        const isHome = crumb.name === 'Home' || crumb.path.startsWith('/Users/');

        return (
          <div key={crumb.id} className="flex shrink-0 items-center gap-1">
            {idx > 0 && <ChevronRight className="h-3 w-3 text-fg-subtle" aria-hidden />}
            <button
              type="button"
              disabled={isLast}
              onClick={() => onJump(crumb.id)}
              className={
                isLast
                  ? 'flex items-center gap-1 font-semibold text-fg'
                  : 'flex items-center gap-1 text-fg-muted hover:text-fg hover:underline focus:outline-none focus-visible:ring-1 focus-visible:ring-ring'
              }
            >
              {isRoot ? (
                <HardDrive className="h-3.5 w-3.5 text-fg-subtle" />
              ) : isHome && idx === 1 ? (
                <Home className="h-3.5 w-3.5 text-fg-subtle" />
              ) : null}
              <span className="max-w-[150px] truncate">{crumb.name || '/'}</span>
            </button>
          </div>
        );
      })}
    </nav>
  );
};
