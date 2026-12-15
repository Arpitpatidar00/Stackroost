import { useState } from 'react';
import { Eye, FolderSearch, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { ipc, CMD } from '@/shared/tauri';
import { useReveal } from '@/features/maclean/api/macleanMutations';
import { Card } from '@/features/maclean/components/Card';
import { largeFileEntrySchema, type LargeFileEntry } from '@/features/maclean/api/maclean.schema';
import type { LargeFilesProps } from './LargeFiles.types';

const tilde = (p: string) => p.replace(/^\/Users\/[^/]+/, '~');

const MIN_SIZES = [
  { label: '100 MB', value: 100 * 1024 * 1024 },
  { label: '500 MB', value: 500 * 1024 * 1024 },
  { label: '1 GB', value: 1024 * 1024 * 1024 },
];

const TYPE_FILTERS = [
  { label: 'All Types', value: 'all' },
  { label: 'Disk Images', value: 'disk_images' },
  { label: 'Archives', value: 'archives' },
  { label: 'Media', value: 'media' },
  { label: 'ML Weights', value: 'ml_weights' },
  { label: 'Logs & DBs', value: 'logs_databases' },
];

export const LargeFiles = ({ files: fallbackFiles }: LargeFilesProps) => {
  const qc = useQueryClient();
  const reveal = useReveal();
  const [minSize, setMinSize] = useState(500 * 1024 * 1024);
  const [typeFilter, setTypeFilter] = useState('all');

  const {
    data: indexFiles,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['maclean', 'index', 'large_files', minSize, typeFilter],
    queryFn: () =>
      ipc(
        CMD.MACLEAN_INDEX_LARGE_FILES,
        {
          minBytes: minSize,
          typeFilter: typeFilter === 'all' ? undefined : typeFilter,
          limit: 100,
        },
        z.array(largeFileEntrySchema),
      ),
    staleTime: 30_000,
  });

  const trashMutation = useMutation({
    mutationFn: (nodeId: number) => ipc(CMD.MACLEAN_INDEX_TRASH_NODE, { nodeId }, z.string()),
    onSuccess: () => {
      void refetch();
      void qc.invalidateQueries({ queryKey: ['maclean', 'index'] });
    },
  });

  const handleQuickLook = (path: string) => {
    void ipc(CMD.MACLEAN_QUICK_LOOK, { path }, z.void());
  };

  // Convert index items or fallback to normalized format
  const displayItems: {
    nodeId?: number;
    name: string;
    path: string;
    bytes: number;
    category?: string;
  }[] =
    indexFiles && indexFiles.length > 0
      ? indexFiles.map((f: LargeFileEntry) => ({
          nodeId: f.nodeId,
          name: f.name,
          path: f.path,
          bytes: f.allocatedBytes,
          category: f.category,
        }))
      : fallbackFiles
          .filter((f) => f.bytes >= minSize)
          .map((f) => {
            const parts = f.path.split('/');
            return {
              name: parts[parts.length - 1] || f.path,
              path: f.path,
              bytes: f.bytes,
            };
          });

  return (
    <Card
      title="Large files"
      aside={
        <div className="flex items-center gap-2">
          {/* Min Size Filter */}
          <div className="flex items-center rounded border border-border bg-muted p-0.5 text-xs">
            {MIN_SIZES.map((sz) => (
              <button
                key={sz.value}
                type="button"
                onClick={() => setMinSize(sz.value)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  minSize === sz.value ? 'bg-card text-fg shadow-xs' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded border border-border bg-card px-2 py-0.5 text-xs text-fg focus:outline-none"
          >
            {TYPE_FILTERS.map((tf) => (
              <option key={tf.value} value={tf.value}>
                {tf.label}
              </option>
            ))}
          </select>
        </div>
      }
    >
      {isFetching ? (
        <div className="py-8 text-center text-xs text-fg-muted">Scanning for large files…</div>
      ) : displayItems.length === 0 ? (
        <div className="py-8 text-center text-xs text-fg-muted">
          No files matching selected size and type criteria.
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {displayItems.map((f) => (
            <li
              key={f.path}
              className="flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-xs font-medium text-fg" title={f.path}>
                    {f.name}
                  </span>
                  {f.category && (
                    <Badge variant="neutral" className="text-[10px] capitalize">
                      {f.category.replace(/_/g, ' ')}
                    </Badge>
                  )}
                </div>
                <p className="truncate font-mono text-[11px] text-fg-muted" title={f.path}>
                  {tilde(f.path)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-xs font-semibold text-fg tabular-nums">
                  {formatBytes(f.bytes)}
                </span>

                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Quick look ${f.name}`}
                  title="Quick Look preview"
                  onClick={() => handleQuickLook(f.path)}
                  className="h-7 w-7 p-0"
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Reveal ${tilde(f.path)} in Finder`}
                  title="Reveal in Finder"
                  onClick={() => reveal.mutate(f.path)}
                  className="h-7 w-7 p-0"
                >
                  <FolderSearch className="h-3.5 w-3.5" />
                </Button>

                {f.nodeId != null && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Move ${f.name} to Trash`}
                    title="Move to Trash"
                    disabled={trashMutation.isPending}
                    onClick={() => trashMutation.mutate(f.nodeId!)}
                    className="h-7 w-7 p-0 text-fg-muted hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
