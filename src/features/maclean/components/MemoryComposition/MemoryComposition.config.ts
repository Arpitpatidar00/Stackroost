import type { MemoryReport } from '@/features/maclean/api/maclean.schema';

export const PRESSURE: Record<
  MemoryReport['pressure'],
  { dot: string; label: string; text: string }
> = {
  normal: { dot: 'bg-running-dot', label: 'Normal', text: 'Apps have the memory they need.' },
  warning: {
    dot: 'bg-warn-dot',
    label: 'Warning',
    text: 'macOS is squeezing memory and using the disk to keep up. Quitting an app you aren’t using helps.',
  },
  critical: {
    dot: 'bg-danger-dot',
    label: 'Critical',
    text: 'Memory has run out, so expect spinning cursors. Quit the biggest app below.',
  },
  unknown: {
    dot: 'bg-stopped-dot',
    label: 'Unknown',
    text: 'macOS didn’t report memory pressure.',
  },
};

// Shades of the one accent (plus neutral for cache): composition, not status.
export const SEGMENTS = [
  { key: 'appBytes', label: 'Apps', cls: 'bg-ember', hint: 'What your open apps use.' },
  {
    key: 'wiredBytes',
    label: 'macOS',
    cls: 'bg-ember/70',
    hint: 'The system itself; always needed.',
  },
  {
    key: 'compressedBytes',
    label: 'Packed',
    cls: 'bg-ember/40',
    hint: 'Squeezed smaller to save room.',
  },
  {
    key: 'cachedBytes',
    label: 'Ready to reuse',
    cls: 'bg-fg-subtle/40',
    hint: 'Handed back the moment an app needs it.',
  },
  { key: 'freeBytes', label: 'Free', cls: 'bg-list', hint: 'Not in use.' },
] as const;
