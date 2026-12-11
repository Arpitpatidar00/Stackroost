import {
  Folder,
  File,
  FileArchive,
  Lock,
  ArrowUpDown,
  ChevronRight,
  HardDrive,
  Link2,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { SAFETY_BG, SAFETY_COLORS, SAFETY_LABEL } from './SpaceExplorer.types';
import type { ColumnBrowserProps } from './SpaceExplorer.types';
import type { NodeKind, ChildrenSort } from '@/features/maclean/api/maclean.schema';

const KIND_ICON: Record<NodeKind, typeof Folder> = {
  dir: Folder,
  file: File,
  package: FileArchive,
  locked: Lock,
  mount_boundary: HardDrive,
  symlink: Link2,
};

export const ColumnBrowser = ({
  nodes,
  parentName,
  parentBytes,
  totalChildren,
  hasMore,
  onSelect,
  onNavigate,
  selectedId,
  hoveredId,
  onHover,
  sort,
  onSortChange,
  onLoadMore,
  loading,
}: ColumnBrowserProps) => {
  const denom = parentBytes > 0 ? parentBytes : 1;

  return (
    <div className="flex flex-col rounded-[24px] p-2 shadow-edge glass">
      {/* Header with Count and Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-2.5 pb-2 text-[13px] text-fg-muted">
        <span className="tabular-nums">
          {totalChildren.toLocaleString()} {totalChildren === 1 ? 'item' : 'items'}
          {parentName ? ` in ${parentName}` : ''} · {formatBytes(parentBytes)}
        </span>
        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
          <select
            aria-label="Sort folder items"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as ChildrenSort)}
            className="rounded-full border border-hairline bg-muted px-2.5 py-1 text-xs text-fg focus:ring-2 focus:ring-ring focus:outline-none"
          >
            <option value="allocated_desc">Largest first</option>
            <option value="apparent_desc">Size (Apparent)</option>
            <option value="name_asc">Name (A-Z)</option>
            <option value="mtime_desc">Date modified (Newest)</option>
            <option value="mtime_asc">Date modified (Oldest)</option>
          </select>
        </div>
      </div>

      {/* Item list */}
      <div className="max-h-[420px] space-y-0.5 overflow-y-auto">
        {nodes.map((node) => {
          const isSelected = selectedId === node.id;
          const isHovered = hoveredId === node.id;
          const Icon = KIND_ICON[node.kind] || Folder;
          const canNavigate = node.hasChildren || node.kind === 'dir' || node.kind === 'package';
          const sharePct = Math.min(100, Math.max(2, (node.allocatedBytes / denom) * 100));

          return (
            <div
              key={node.id}
              data-testid={`node-row-${node.name}`}
              className={cn(
                'flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-sm transition-colors',
                isSelected ? 'bg-list font-medium' : isHovered ? 'bg-list/60' : 'hover:bg-list',
              )}
            >
              {/* Left: Selection & Double-click to open */}
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(node)}
                onDoubleClick={() => {
                  if (canNavigate) onNavigate(node);
                }}
                onMouseEnter={() => onHover(node)}
                onMouseLeave={() => onHover(null)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: SAFETY_COLORS[node.safety] }}
                  aria-hidden
                />
                <Icon
                  className={cn(
                    'size-4 shrink-0',
                    node.kind === 'locked' ? 'text-destructive' : 'text-fg-muted',
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-[15px] text-fg" title={node.name}>
                  {node.name}
                </span>
                <span
                  className={cn(
                    'hidden h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium sm:inline-flex',
                    SAFETY_BG[node.safety],
                  )}
                >
                  {SAFETY_LABEL[node.safety]}
                </span>
              </button>

              {/* Right: Proportion bar, Size & Drill button */}
              <div className="flex shrink-0 items-center gap-3 tabular-nums">
                <span
                  className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-muted md:block"
                  aria-hidden
                >
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${sharePct.toFixed(0)}%`,
                      backgroundColor: SAFETY_COLORS[node.safety],
                    }}
                  />
                </span>
                <span className="min-w-[68px] text-right text-sm text-fg">
                  {formatBytes(node.allocatedBytes)}
                </span>
                {canNavigate ? (
                  <button
                    type="button"
                    data-testid={`drill-${node.name}`}
                    title={`Open ${node.name}`}
                    aria-label={`Open ${node.name}`}
                    onClick={() => onNavigate(node)}
                    className="flex size-7 cursor-pointer items-center justify-center rounded-full text-fg-subtle transition-colors hover:bg-muted hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                ) : (
                  <span className="size-7 shrink-0" aria-hidden />
                )}
              </div>
            </div>
          );
        })}

        {nodes.length === 0 && (
          <p className="p-8 text-center text-sm text-fg-muted">No items to display.</p>
        )}
      </div>

      {/* Pagination Load More */}
      {hasMore && (
        <div className="border-t border-hairline p-2 text-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={onLoadMore}
            disabled={loading}
            className="w-full text-xs"
          >
            {loading ? 'Loading…' : 'Load more items'}
          </Button>
        </div>
      )}
    </div>
  );
};
