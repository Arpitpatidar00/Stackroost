import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { formatBytes } from '@/shared/lib/format';
import { squarify } from './treemapLayout';
import { SAFETY_COLORS } from './SpaceExplorer.types';
import type { TreemapProps, ExplorerNode, TreemapRect } from './SpaceExplorer.types';

export const Treemap = ({
  nodes,
  parentBytes: _parentBytes,
  onSelect,
  selectedId,
  hoveredId,
  onHover,
  className,
}: TreemapProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 800,
    height: 240,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width, height });
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Compute squarified layout
  const rects = useMemo<TreemapRect[]>(() => {
    if (nodes.length === 0 || dimensions.width <= 0 || dimensions.height <= 0) return [];
    return squarify(nodes, 0, 0, dimensions.width, dimensions.height);
  }, [nodes, dimensions.width, dimensions.height]);

  // Handle keyboard navigation among rectangles
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGGElement>, node: ExplorerNode, idx: number) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect(node);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = rects[(idx + 1) % rects.length];
        if (next) onSelect(next.node);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = rects[(idx - 1 + rects.length) % rects.length];
        if (prev) onSelect(prev.node);
      }
    },
    [rects, onSelect],
  );

  if (nodes.length === 0) {
    return (
      <div
        ref={containerRef}
        className="flex h-[220px] w-full items-center justify-center rounded-[20px] border border-dashed border-border p-6 text-sm text-fg-muted"
      >
        Folder is empty or unallocated.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative h-[240px] w-full overflow-hidden rounded-[20px] ${className ?? ''}`}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
        className="block select-none"
      >
        {rects.map((r, idx) => {
          const isSelected = selectedId === r.node.id;
          const isHovered = hoveredId === r.node.id;
          const color = SAFETY_COLORS[r.node.safety];
          const showLabel = r.w >= 54 && r.h >= 28;
          const showSub = r.w >= 72 && r.h >= 48;

          return (
            <g
              key={r.node.id}
              tabIndex={0}
              role="button"
              aria-label={`${r.node.name}, ${formatBytes(r.node.allocatedBytes)}`}
              onClick={() => onSelect(r.node)}
              onMouseEnter={() => {
                onHover(r.node);
              }}
              onMouseLeave={() => {
                onHover(null);
              }}
              onKeyDown={(e) => handleKeyDown(e, r.node, idx)}
              className="cursor-pointer transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <rect
                x={r.x + 2}
                y={r.y + 2}
                width={Math.max(0, r.w - 4)}
                height={Math.max(0, r.h - 4)}
                rx={12}
                fill={color}
                fillOpacity={isSelected ? 0.42 : isHovered ? 0.32 : 0.22}
                stroke={isSelected ? 'var(--foreground)' : color}
                strokeWidth={isSelected ? 2 : isHovered ? 1.5 : 1}
                strokeOpacity={isSelected ? 0.95 : isHovered ? 0.85 : 0.45}
              />
              {showLabel && (
                <text
                  x={r.x + 12}
                  y={r.y + 24}
                  fontSize={13}
                  fontWeight={600}
                  fill="currentColor"
                  className="pointer-events-none fill-foreground font-sans select-none"
                >
                  {truncateText(r.node.name, Math.floor((r.w - 22) / 7.5))}
                </text>
              )}
              {showSub && (
                <text
                  x={r.x + 12}
                  y={r.y + 42}
                  fontSize={11}
                  fill="currentColor"
                  className="pointer-events-none fill-muted-foreground font-mono select-none"
                >
                  {formatBytes(r.node.allocatedBytes)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

function truncateText(str: string, maxChars: number): string {
  if (maxChars <= 3) return '…';
  if (str.length <= maxChars) return str;
  return str.slice(0, maxChars - 1) + '…';
}
