import { useRef, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { DataTableProps } from './DataTable.types';

/** Generic virtualized table: react-table (sort) + react-virtual (rows).
 * Smoked Glass styled with hairline dividers and frosted header.
 * The divs carry ARIA table semantics (table/row/columnheader/cell, with
 * aria-rowcount/aria-rowindex because only the visible rows are mounted), so
 * assistive tech reads it as a table. Only sortable columns get a button. */
export function DataTable<T>({
  data,
  columns,
  getRowId,
  estimateRowHeight = 48,
  emptyMessage = 'Nothing to show.',
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  // TanStack Table's API can't be memoized; React Compiler skips this component
  // by design. Nothing memoized receives `table`, so the warning is expected.
  // oxlint-disable-next-line react/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimateRowHeight,
    overscan: 12,
  });

  return (
    <div
      ref={parentRef}
      role="table"
      aria-rowcount={rows.length + 1}
      className="h-full min-h-0 flex-1 overflow-auto"
    >
      <div
        role="row"
        aria-rowindex={1}
        className="sticky top-0 z-[1] flex border-b border-hairline bg-popover/80 backdrop-blur-md"
      >
        {table.getFlatHeaders().map((h) => {
          const sorted = h.column.getIsSorted();
          const alignRight = h.column.columnDef.meta?.align === 'right';
          const label = flexRender(h.column.columnDef.header, h.getContext());
          const cellClass = cn(
            'flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-muted-foreground select-none',
            alignRight ? 'justify-end text-right' : 'text-left',
          );
          return (
            <div
              key={h.id}
              role="columnheader"
              aria-sort={
                sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
              }
              style={{ width: h.getSize(), flexGrow: h.column.columnDef.meta?.grow ? 1 : 0 }}
              className="flex"
            >
              {h.column.getCanSort() ? (
                <button
                  type="button"
                  onClick={h.column.getToggleSortingHandler()}
                  className={cn(cellClass, 'w-full transition-colors hover:text-fg')}
                >
                  {label}
                  {sorted === 'asc' && <ChevronUp className="size-3.5 text-ember" />}
                  {sorted === 'desc' && <ChevronDown className="size-3.5 text-ember" />}
                </button>
              ) : (
                <span className={cn(cellClass, 'w-full')}>{label}</span>
              )}
            </div>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div role="row">
          <p role="cell" className="px-4 py-8 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        </div>
      ) : (
        <div role="rowgroup" style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
          {virtualizer.getVirtualItems().map((vi) => {
            const row = rows[vi.index];
            return (
              <div
                key={row.id}
                role="row"
                aria-rowindex={vi.index + 2}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: vi.size,
                  transform: `translateY(${vi.start}px)`,
                }}
                className="flex items-center border-b border-hairline transition-colors hover:bg-glass-strong"
              >
                {row.getVisibleCells().map((cell) => (
                  <div
                    key={cell.id}
                    role="cell"
                    style={{
                      width: cell.column.getSize(),
                      flexGrow: cell.column.columnDef.meta?.grow ? 1 : 0,
                    }}
                    className={cn(
                      'min-w-0 px-4 py-2 font-mono text-xs',
                      cell.column.columnDef.meta?.align === 'right' && 'text-right',
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
