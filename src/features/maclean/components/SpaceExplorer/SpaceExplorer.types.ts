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
}

export interface BreadcrumbsProps {
  breadcrumbs: { id: number; name: string; path: string }[];
  onJump: (nodeId: number) => void;
}

/** Token colors per SafetyClass. Uses theme tokens, never raw hex. */
export const SAFETY_COLORS: Record<SafetyClass, string> = {
  safe_cache: 'var(--color-success)',
  rebuildable: 'var(--color-info)',
  container_vm: 'var(--color-warning)',
  sdk: 'var(--color-accent)',
  ai_model: 'var(--color-purple, var(--color-info))',
  personal: 'var(--color-destructive)',
  protected: 'var(--color-muted)',
};

export const SAFETY_BG: Record<SafetyClass, string> = {
  safe_cache: 'bg-success/15',
  rebuildable: 'bg-info/15',
  container_vm: 'bg-warning/15',
  sdk: 'bg-accent/15',
  ai_model: 'bg-info/15',
  personal: 'bg-destructive/15',
  protected: 'bg-muted/30',
};

export const SAFETY_LABEL: Record<SafetyClass, string> = {
  safe_cache: 'Cache (safe to delete)',
  rebuildable: 'Rebuildable',
  container_vm: 'Container / VM',
  sdk: 'SDK / Toolchain',
  ai_model: 'AI Model',
  personal: 'Personal data',
  protected: 'Protected',
};
