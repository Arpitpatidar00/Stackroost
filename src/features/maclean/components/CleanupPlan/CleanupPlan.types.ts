import type { CleanEvent, CleanItem } from '@/features/maclean/api/maclean.schema';
import type { CleanLane } from '@/features/maclean/utils/storage';
import type { Tab as AppTab } from '@/shared/state/uiSlice';

export type LiveCleanEvents = Record<string, CleanEvent>;

export interface CleanupPlanProps {
  items: CleanItem[];
  cleaning: boolean;
  onClean: (ids: string[]) => void;
  onNavigateTab?: (tab: AppTab) => void;
  initialOpenLane?: CleanLane;
}

export interface CleanupPlanRowProps {
  item: CleanItem;
  live?: CleanEvent;
  selected: boolean;
  expanded: boolean;
  cleaning: boolean;
  onToggleSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onQuitAndClean?: (item: CleanItem) => void;
  quitting?: boolean;
  onNavigateTab?: (tab: AppTab) => void;
}

export interface CleanupPlanStatusProps {
  item: CleanItem;
  live?: CleanEvent;
  onQuitAndClean?: () => void;
  quitting?: boolean;
}
