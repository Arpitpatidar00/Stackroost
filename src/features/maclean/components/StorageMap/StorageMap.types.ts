import type { StorageReport } from '@/features/maclean/api/maclean.schema';

export interface StorageMapProps {
  report: StorageReport;
}

export interface StorageBreakdownProps {
  report: StorageReport;
  onExplore?: () => void;
}

export interface StorageMapDrilldownProps {
  id: string;
  parentBytes: number;
}
