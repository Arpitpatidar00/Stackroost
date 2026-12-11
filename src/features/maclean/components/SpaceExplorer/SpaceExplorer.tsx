import { useState, useReducer, useEffect, useCallback, useMemo, useRef } from 'react';
import { ArrowLeft, RotateCw, Search } from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Spinner } from '@/shared/ui/Spinner';
import { useIndexChildren } from '@/features/maclean/api/useStorageIndex';
import { Treemap } from './Treemap';
import { ColumnBrowser } from './ColumnBrowser';
import { NodeBreadcrumbs } from './NodeBreadcrumbs';
import { NodeHoverCard } from './NodeHoverCard';
import { NodeActions } from './NodeActions';
import type {
  SpaceExplorerProps,
  ExplorerNode,
  ExplorerState,
  ExplorerAction,
} from './SpaceExplorer.types';

function explorerReducer(state: ExplorerState, action: ExplorerAction): ExplorerState {
  switch (action.type) {
    case 'navigate':
      if (state.currentNodeId === action.nodeId) return state;
      return {
        ...state,
        currentNodeId: action.nodeId,
        history: [...state.history, state.currentNodeId],
        offset: 0,
      };
    case 'back': {
      if (state.history.length === 0) return state;
      const prev = state.history[state.history.length - 1];
      return {
        ...state,
        currentNodeId: prev,
        history: state.history.slice(0, -1),
        offset: 0,
      };
    }
    case 'jump': {
      if (state.currentNodeId === action.nodeId) return state;
      const idx = state.history.indexOf(action.nodeId);
      const newHistory = idx >= 0 ? state.history.slice(0, idx) : state.history;
      return {
        ...state,
        currentNodeId: action.nodeId,
        history: newHistory,
        offset: 0,
      };
    }
    case 'sort':
      return { ...state, sort: action.sort, offset: 0 };
    case 'page':
      return { ...state, offset: action.offset };
    case 'reset':
      return {
        currentNodeId: action.rootId,
        history: [],
        sort: 'allocated_desc',
        offset: 0,
      };
    default:
      return state;
  }
}

const LEGEND = [
  { label: 'Safe to clear', color: 'var(--color-success)' },
  { label: 'Rebuilds', color: 'var(--color-info)' },
  { label: 'Yours', color: 'var(--color-warning)' },
  { label: 'Protected', color: 'var(--muted-foreground)' },
] as const;

export const SpaceExplorer = ({ summary, onRescan, targetNodeId }: SpaceExplorerProps) => {
  const initialRoot = summary.homeId ?? summary.rootId;
  const [state, dispatch] = useReducer(explorerReducer, {
    currentNodeId: initialRoot,
    history: [],
    sort: 'allocated_desc',
    offset: 0,
  });

  const [selectedNode, setSelectedNode] = useState<ExplorerNode | null>(null);

  useEffect(() => {
    if (targetNodeId != null && targetNodeId !== state.currentNodeId) {
      dispatch({ type: 'navigate', nodeId: targetNodeId });
    }
  }, [targetNodeId, state.currentNodeId]);

  const [hoveredNode, setHoveredNode] = useState<ExplorerNode | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<DOMRect | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  // Fetch children for current node from server
  const childrenQuery = useIndexChildren(state.currentNodeId, state.sort, state.offset, 100, true);

  const page = childrenQuery.data;
  const parentNode = page?.parent;
  const breadcrumbs = useMemo(() => page?.breadcrumbs ?? [], [page?.breadcrumbs]);
  const rawChildren = useMemo(() => page?.children ?? [], [page?.children]);

  // Filter children by search query if any
  const children = searchQuery.trim()
    ? rawChildren.filter((c) => c.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : rawChildren;

  // Sync selected node when page changes
  useEffect(() => {
    if (selectedNode && !rawChildren.some((c) => c.id === selectedNode.id)) {
      setSelectedNode(rawChildren[0] ?? null);
    } else if (!selectedNode && rawChildren.length > 0) {
      setSelectedNode(rawChildren[0]);
    }
  }, [rawChildren, selectedNode]);

  // Keyboard navigation for whole explorer
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'Backspace' && state.history.length > 0) {
        e.preventDefault();
        dispatch({ type: 'back' });
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [state.history.length]);

  const handleNavigate = useCallback((node: ExplorerNode) => {
    if (node.hasChildren || node.kind === 'dir' || node.kind === 'package') {
      dispatch({ type: 'navigate', nodeId: node.id });
      setSelectedNode(null);
      setSearchQuery('');
    }
  }, []);

  const handleBack = useCallback(() => {
    dispatch({ type: 'back' });
    setSelectedNode(null);
    setSearchQuery('');
  }, []);

  const handleJump = useCallback((nodeId: number) => {
    dispatch({ type: 'jump', nodeId });
    setSelectedNode(null);
    setSearchQuery('');
  }, []);

  const handleHover = useCallback((node: ExplorerNode | null) => {
    setHoveredNode(node);
    if (!node) {
      setHoverAnchor(null);
    }
  }, []);

  const totalAllocated = parentNode ? parentNode.allocatedBytes : summary.indexedAllocatedBytes;

  return (
    <div ref={containerRef} className="space-y-5">
      {/* Top card: Folder title, search, breadcrumbs, safety legend, and proportional treemap */}
      <section className="space-y-4 rounded-[28px] p-5 shadow-edge glass">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {state.history.length > 0 && (
              <Button
                variant="glass"
                size="icon"
                data-testid="explorer-back-btn"
                onClick={handleBack}
                className="size-9 shrink-0"
                title="Go back (Backspace)"
                aria-label="Go back"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-lg font-semibold text-fg">
                  {parentNode?.name || 'Storage Explorer'}
                </h2>
                <span className="font-mono text-xs text-fg-muted tabular-nums">
                  {formatBytes(totalAllocated)}
                </span>
              </div>
              <NodeBreadcrumbs breadcrumbs={breadcrumbs} onJump={handleJump} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-10 w-56 items-center gap-2 rounded-full border border-hairline bg-muted px-3.5 text-fg-muted focus-within:ring-2 focus-within:ring-ring sm:w-64">
              <Search className="size-4 shrink-0" aria-hidden />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find a file or folder"
                aria-label="Find a file or folder"
                className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-subtle focus:outline-none"
              />
            </label>

            {onRescan && (
              <Button
                variant="glass"
                size="icon"
                onClick={onRescan}
                className="size-10 shrink-0"
                aria-label="Rescan folders"
                title="Rescan folders"
              >
                <RotateCw className="size-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Safety color legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted">
          {LEGEND.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-[3px]"
                style={{ backgroundColor: item.color }}
                aria-hidden
              />
              {item.label}
            </span>
          ))}
        </div>

        {childrenQuery.isPending && !page ? (
          <div className="flex h-[240px] items-center justify-center gap-2 text-sm text-fg-muted">
            <Spinner className="h-4 w-4" /> Reading folder contents…
          </div>
        ) : childrenQuery.isError ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-sm text-destructive">
            <p>Failed to read folder contents.</p>
            <Button variant="secondary" size="sm" onClick={() => childrenQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <Treemap
            nodes={children}
            parentBytes={totalAllocated}
            selectedId={selectedNode?.id ?? null}
            hoveredId={hoveredNode?.id ?? null}
            onSelect={setSelectedNode}
            onHover={handleHover}
          />
        )}
      </section>

      {/* Bottom 2-column Master-Detail: Largest-first list + Selected Node Inspector */}
      {!childrenQuery.isPending && !childrenQuery.isError && (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <ColumnBrowser
              nodes={children}
              parentName={parentNode?.name}
              parentBytes={totalAllocated}
              totalChildren={page?.totalChildren ?? 0}
              hasMore={page?.hasMore ?? false}
              selectedId={selectedNode?.id ?? null}
              hoveredId={hoveredNode?.id ?? null}
              onSelect={setSelectedNode}
              onNavigate={handleNavigate}
              onHover={handleHover}
              sort={state.sort}
              onSortChange={(s) => dispatch({ type: 'sort', sort: s })}
              onLoadMore={() => {
                // Future multi-page support
              }}
              loading={childrenQuery.isFetching}
            />
          </div>

          {selectedNode && (
            <div className="w-full shrink-0 lg:sticky lg:top-4 lg:w-[340px]">
              <NodeActions node={selectedNode} onNavigate={handleNavigate} />
            </div>
          )}
        </div>
      )}

      {/* Floating Hover Card */}
      {hoveredNode && <NodeHoverCard node={hoveredNode} anchorRect={hoverAnchor} />}
    </div>
  );
};
