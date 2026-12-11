import type { CleanResult, StorageReport } from '@/features/maclean/api/maclean.schema';

export interface CleanSummaryBannerProps {
  result: CleanResult;
  disk?: StorageReport['disk'];
  rebuildBytes?: number;
  onOpenFree?: () => void;
  onDismiss?: () => void;
}
