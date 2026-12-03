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
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { SAFETY_BG, SAFETY_LABEL } from './SpaceExplorer.types';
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
  return (
    <div className="flex h-full flex-col rounded-lg border border-border bg-card/40">
      {/* Header with Sort and Count */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs">
        <span className="font-medium text-fg-muted">
          {totalChildren.toLocaleString()} {totalChildren === 1 ? 'item' : 'items'}
        </span>
        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-3 w-3 text-fg-subtle" />
          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value as ChildrenSort)}
            className="rounded border border-border bg-background px-1.5 py-0.5 text-xs text-fg focus:ring-1 focus:ring-ring focus:outline-none"
          >
            <option value="allocated_desc">Size (Allocated)</option>
            <option value="apparent_desc">Size (Apparent)</option>
            <option value="name_asc">Name (A-Z)</option>
            <option value="mtime_desc">Date modified (Newest)</option>
            <option value="mtime_asc">Date modified (Oldest)</option>
          </select>
        </div>
      </div>

      {/* Item list */}
      <div className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto">
        {nodes.map((node) => {
          const isSelected = selectedId === node.id;
          const isHovered = hoveredId === node.id;
          const Icon = KIND_ICON[node.kind] || Folder;
          const canNavigate = node.hasChildren || node.kind === 'dir' || node.kind === 'package';

          return (
            <div
              key={node.id}
              data-testid={`node-row-${node.name}`}
              className={`flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors ${
                isSelected
                  ? 'bg-accent/20 font-medium'
                  : isHovered
                    ? 'bg-muted/40'
                    : 'hover:bg-muted/30'
              }`}
            >
              {/* Left: Button for Selection & Keyboard */}
              <button
                type="button"
                onClick={() => onSelect(node)}
                onDoubleClick={() => {
                  if (canNavigate) onNavigate(node);
                }}
                onMouseEnter={() => onHover(node)}
                onMouseLeave={() => onHover(null)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    node.kind === 'locked'
                      ? 'text-destructive'
                      : node.kind === 'dir'
                        ? 'text-primary'
                        : 'text-fg-subtle'
                  }`}
                />
                <span className="truncate text-fg" title={node.name}>
                  {node.name}
                </span>
                <span
                  className={`py-0.2 inline-block shrink-0 rounded px-1.5 text-[10px] ${
                    SAFETY_BG[node.safety]
                  }`}
                >
                  {SAFETY_LABEL[node.safety]}
                </span>
              </button>

              {/* Right: Size & Navigation button */}
              <div className="flex shrink-0 items-center gap-2 font-mono text-fg-muted tabular-nums">
                <span>{formatBytes(node.allocatedBytes)}</span>
                {canNavigate && (
                  <button
                    type="button"
                    data-testid={`drill-${node.name}`}
                    title={`Open ${node.name}`}
                    aria-label={`Open ${node.name}`}
                    onClick={() => onNavigate(node)}
                    className="rounded p-0.5 text-fg-subtle hover:bg-muted hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {nodes.length === 0 && (
          <p className="p-6 text-center text-xs text-fg-muted">No items to display.</p>
        )}
      </div>

      {/* Pagination Load More */}
      {hasMore && (
        <div className="border-t border-border p-2 text-center">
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
