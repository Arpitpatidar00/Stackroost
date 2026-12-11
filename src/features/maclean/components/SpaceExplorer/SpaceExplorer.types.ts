import type {
  IndexNodeSummary,
  IndexSummary,
  ChildrenSort,
  SafetyClass,
} from '@/features/maclean/api/maclean.schema';

export type ExplorerNode = IndexNodeSummary;

export interface TreemapRect {
  node: ExplorerNode;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
}

export interface ExplorerState {
  /** ID of the node currently being explored (its children are shown). */
  currentNodeId: number;
  /** Navigation history stack for back navigation. */
  history: number[];
  /** Current sort order. */
  sort: ChildrenSort;
  /** Current page offset for the column browser. */
  offset: number;
}

export type ExplorerAction =
  | { type: 'navigate'; nodeId: number }
  | { type: 'back' }
  | { type: 'jump'; nodeId: number }
  | { type: 'sort'; sort: ChildrenSort }
  | { type: 'page'; offset: number }
  | { type: 'reset'; rootId: number };

export interface SpaceExplorerProps {
  summary: IndexSummary;
  onRescan?: () => void;
  targetNodeId?: number | null;
}

export interface TreemapProps {
  nodes: ExplorerNode[];
  parentBytes: number;
  onSelect: (node: ExplorerNode) => void;
  selectedId: number | null;
  hoveredId: number | null;
  onHover: (node: ExplorerNode | null) => void;
  className?: string;
}

export interface ColumnBrowserProps {
  nodes: ExplorerNode[];
  parentName?: string;
  parentBytes: number;
  totalChildren: number;
  hasMore: boolean;
  onSelect: (node: ExplorerNode) => void;
  onNavigate: (node: ExplorerNode) => void;
  selectedId: number | null;
  hoveredId: number | null;
  onHover: (node: ExplorerNode | null) => void;
  sort: ChildrenSort;
  onSortChange: (sort: ChildrenSort) => void;
  onLoadMore: () => void;
  loading: boolean;
}

export interface NodeHoverCardProps {
  node: ExplorerNode;
  anchorRect: DOMRect | null;
}

export interface NodeActionsProps {
  node: ExplorerNode;
  onNavigate?: (node: ExplorerNode) => void;
}

export interface BreadcrumbsProps {
  breadcrumbs: { id: number; name: string; path: string }[];
  onJump: (nodeId: number) => void;
}

/** Token colors per SafetyClass. Uses theme tokens, never raw hex. */
export const SAFETY_COLORS: Record<SafetyClass, string> = {
  safe_cache: 'var(--color-success)',
  rebuildable: 'var(--color-info)',
  container_vm: 'var(--color-info)',
  sdk: 'var(--color-info)',
  ai_model: 'var(--color-warning)',
  personal: 'var(--color-warning)',
  protected: 'var(--muted-foreground)',
};

export const SAFETY_BG: Record<SafetyClass, string> = {
  safe_cache: 'bg-success-soft text-success',
  rebuildable: 'bg-info-soft text-info',
  container_vm: 'bg-info-soft text-info',
  sdk: 'bg-info-soft text-info',
  ai_model: 'bg-warning-soft text-warning',
  personal: 'bg-warning-soft text-warning',
  protected: 'bg-muted text-fg-muted',
};

export const SAFETY_LABEL: Record<SafetyClass, string> = {
  safe_cache: 'Safe to clear',
  rebuildable: 'Rebuilds',
  container_vm: 'Rebuilds',
  sdk: 'Rebuilds',
  ai_model: 'Yours',
  personal: 'Yours',
  protected: 'Protected',
};
