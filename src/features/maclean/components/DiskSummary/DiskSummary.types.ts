import type { CleanJournal, StorageReport } from '@/features/maclean/api/maclean.schema';
import type { CleanLane } from '@/features/maclean/utils/storage';

export interface DiskSummaryProps {
  disk: StorageReport['disk'];
  lastClean?: CleanJournal[number];
  lanes?: Record<CleanLane, { bytes: number; ids: string[] }>;
  reclaimable?: number;
  cleaning?: boolean;
  onCleanSafe?: () => void;
  onOpenFree?: (lane?: CleanLane) => void;
}
