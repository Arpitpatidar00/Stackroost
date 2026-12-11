import { ChevronRight, Home, HardDrive } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { BreadcrumbsProps } from './SpaceExplorer.types';

export const NodeBreadcrumbs = ({ breadcrumbs, onJump }: BreadcrumbsProps) => {
  if (breadcrumbs.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1 overflow-x-auto py-0.5 text-sm"
    >
      {breadcrumbs.map((crumb, idx) => {
        const isLast = idx === breadcrumbs.length - 1;
        const isRoot = idx === 0;
        const isHome = crumb.name === 'Home' || crumb.path.startsWith('/Users/');

        return (
          <div key={crumb.id} className="flex shrink-0 items-center gap-1">
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />}
            <button
              type="button"
              disabled={isLast}
              aria-current={isLast ? 'page' : undefined}
              onClick={() => onJump(crumb.id)}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isLast
                  ? 'bg-secondary font-medium text-fg'
                  : 'cursor-pointer text-fg-muted hover:bg-list hover:text-fg',
              )}
            >
              {isRoot ? (
                <HardDrive className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
              ) : isHome && idx === 1 ? (
                <Home className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
              ) : null}
              <span className="max-w-[160px] truncate">{crumb.name || '/'}</span>
            </button>
          </div>
        );
      })}
    </nav>
  );
};
