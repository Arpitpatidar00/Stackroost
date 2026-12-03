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
      // Don't intercept when focusing input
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
    <div
      ref={containerRef}
      className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-edge"
    >
      {/* Header with Navigation & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex min-w-0 items-center gap-2">
          {state.history.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              data-testid="explorer-back-btn"
              onClick={handleBack}
              className="gap-1 px-2 text-xs"
              title="Go back (Backspace)"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-display text-base font-semibold text-fg">
                {parentNode?.name || 'Storage Explorer'}
              </h2>
              <span className="font-mono text-xs text-fg-muted tabular-nums">
                ({formatBytes(totalAllocated)})
              </span>
            </div>
            <NodeBreadcrumbs breadcrumbs={breadcrumbs} onJump={handleJump} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2 h-3.5 w-3.5 text-fg-subtle" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter items…"
              className="h-7 w-36 rounded-md border border-border bg-background pr-2 pl-7 text-xs text-fg transition-all placeholder:text-fg-subtle focus:w-48 focus:ring-1 focus:ring-ring focus:outline-none"
            />
          </div>

          {onRescan && (
            <Button variant="ghost" size="sm" onClick={onRescan} className="h-7 px-2 text-xs">
              <RotateCw className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Main visualization grid: Treemap + ColumnBrowser */}
      {childrenQuery.isPending && !page ? (
        <div className="flex h-72 items-center justify-center gap-2 text-sm text-fg-muted">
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Treemap visualizer (7 cols on large screens) */}
          <div className="lg:col-span-7">
            <Treemap
              nodes={children}
              parentBytes={totalAllocated}
              selectedId={selectedNode?.id ?? null}
              hoveredId={hoveredNode?.id ?? null}
              onSelect={(node) => {
                setSelectedNode(node);
                // Double click behavior handled in onDoubleClick or enter
              }}
              onHover={handleHover}
            />
          </div>

          {/* Column browser (5 cols on large screens) */}
          <div className="h-[380px] lg:col-span-5">
            <ColumnBrowser
              nodes={children}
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
        </div>
      )}

      {/* Selected Node Action Bar */}
      {selectedNode && <NodeActions node={selectedNode} />}

      {/* Floating Hover Card */}
      {hoveredNode && <NodeHoverCard node={hoveredNode} anchorRect={hoverAnchor} />}
    </div>
  );
};
