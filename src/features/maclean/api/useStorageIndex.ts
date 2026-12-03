import { useState, useCallback } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ipc, ipcVoid, CMD, useIpcEvent } from '@/shared/tauri';
import { macleanKeys } from './keys';
import {
  indexSummarySchema,
  indexChildrenPageSchema,
  indexProgressSchema,
  INDEX_PROGRESS_EVENT,
  INDEX_READY_EVENT,
  type IndexProgress,
  type IndexSummary,
  type ChildrenSort,
} from './maclean.schema';

// ─── query keys ──────────────────────────────────────────────────────────────

const indexKeys = {
  summary: () => ['maclean', 'index', 'summary'] as const,
  children: (nodeId: number, sort: ChildrenSort, offset: number, limit: number) =>
    ['maclean', 'index', 'children', nodeId, sort, offset, limit] as const,
};

// ─── useStorageIndex ─────────────────────────────────────────────────────────

/** Drives the full-disk storage index: start/cancel scan, stream progress,
 *  read the summary once it's ready. */
export function useStorageIndex() {
  const qc = useQueryClient();
  const [progress, setProgress] = useState<IndexProgress | null>(null);
  const [scanning, setScanning] = useState(false);

  useIpcEvent<unknown>(INDEX_PROGRESS_EVENT, (e) => {
    const p = indexProgressSchema.safeParse(e.payload);
    if (p.success) {
      setProgress(p.data);
      setScanning(true);
    }
  });

  useIpcEvent<unknown>(INDEX_READY_EVENT, () => {
    setScanning(false);
    setProgress(null);
    void qc.invalidateQueries({ queryKey: macleanKeys.indexSummary() });
  });

  const summary = useQuery({
    queryKey: macleanKeys.indexSummary(),
    queryFn: () => ipc(CMD.MACLEAN_INDEX_SUMMARY, undefined, indexSummarySchema.nullable()),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const startScan = useMutation({
    mutationFn: () => {
      setScanning(true);
      setProgress(null);
      return ipc(CMD.MACLEAN_INDEX_SCAN, undefined, indexSummarySchema);
    },
    onSuccess: (data: IndexSummary) => {
      setScanning(false);
      setProgress(null);
      qc.setQueryData(macleanKeys.indexSummary(), data);
    },
    onError: () => {
      setScanning(false);
      setProgress(null);
    },
    meta: { quiet: true },
  });

  const cancelScan = useCallback(() => {
    void ipcVoid(CMD.MACLEAN_INDEX_CANCEL);
    setScanning(false);
    setProgress(null);
  }, []);

  return {
    summary: summary.data ?? null,
    summaryQuery: summary,
    scanning,
    progress,
    startScan: startScan.mutate,
    cancelScan,
  };
}

// ─── useIndexChildren ────────────────────────────────────────────────────────

/** Fetches one page of children for a given node. Server-paged, server-sorted. */
export function useIndexChildren(
  nodeId: number | null,
  sort: ChildrenSort = 'allocated_desc',
  offset = 0,
  limit = 50,
  enabled = true,
) {
  return useQuery({
    queryKey: indexKeys.children(nodeId ?? -1, sort, offset, limit),
    queryFn: () =>
      ipc(
        CMD.MACLEAN_INDEX_CHILDREN,
        { nodeId: nodeId!, sort, offset, limit },
        indexChildrenPageSchema,
      ),
    enabled: enabled && nodeId != null,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}
