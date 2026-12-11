import { formatBytes, formatRelative } from '@/shared/lib/format';
import { SAFETY_LABEL, SAFETY_BG } from './SpaceExplorer.types';
import type { NodeHoverCardProps } from './SpaceExplorer.types';

export const NodeHoverCard = ({ node, anchorRect }: NodeHoverCardProps) => {
  if (!anchorRect) return null;

  // Position relative to viewport, staying within screen bounds
  const left = Math.min(
    Math.max(10, anchorRect.left + anchorRect.width / 2 - 140),
    window.innerWidth - 290,
  );
  const top = anchorRect.top > 220 ? anchorRect.top - 200 : anchorRect.bottom + 10;

  return (
    <div
      style={{ left: `${left}px`, top: `${top}px` }}
      className="pointer-events-none fixed z-50 w-72 rounded-lg border border-border bg-popover/95 p-3 text-popover-foreground shadow-lg backdrop-blur-md transition-opacity"
    >
      <div className="space-y-2">
        <div className="border-b border-border pb-1.5">
          <p className="truncate text-xs font-semibold text-fg" title={node.name}>
            {node.name}
          </p>
          <p className="truncate font-mono text-[10px] text-fg-subtle" title={node.path}>
            {node.path}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
          <div>
            <span className="text-[10px] text-fg-subtle">Allocated</span>
            <p className="font-mono font-medium text-fg tabular-nums">
              {formatBytes(node.allocatedBytes)}
            </p>
          </div>
          <div>
            <span className="text-[10px] text-fg-subtle">Apparent</span>
            <p className="font-mono font-medium text-fg tabular-nums">
              {formatBytes(node.apparentBytes)}
            </p>
          </div>

          {node.itemCount > 0 && (
            <div>
              <span className="text-[10px] text-fg-subtle">Items</span>
              <p className="font-mono font-medium text-fg tabular-nums">
                {node.itemCount.toLocaleString()}
              </p>
            </div>
          )}

          {node.sharedBytes > 0 && (
            <div>
              <span className="text-[10px] text-fg-subtle">Shared (Hardlinks)</span>
              <p className="font-mono font-medium text-fg tabular-nums">
                {formatBytes(node.sharedBytes)}
              </p>
            </div>
          )}

          {node.mtime > 0 && (
            <div className="col-span-2">
              <span className="text-[10px] text-fg-subtle">Modified</span>
              <p className="text-[11px] text-fg-muted">{formatRelative(node.mtime * 1000)}</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span
            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${SAFETY_BG[node.safety]}`}
          >
            {SAFETY_LABEL[node.safety]}
          </span>
          {node.compressed && (
            <span className="rounded bg-info/10 px-1 py-0.5 text-[10px] text-info">Compressed</span>
          )}
          {node.dataless && (
            <span className="rounded bg-warning/10 px-1 py-0.5 text-[10px] text-warning">
              iCloud evicted
            </span>
          )}
          {node.sparse && (
            <span className="rounded bg-info/10 px-1 py-0.5 text-[10px] text-info">Sparse</span>
          )}
          {node.protected && (
            <span className="rounded bg-destructive/10 px-1 py-0.5 text-[10px] text-destructive">
              Protected
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
