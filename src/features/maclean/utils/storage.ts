import type { CleanItem, StorageReport } from '@/features/maclean/api/maclean.schema';

export type Tone = 'ok' | 'warn' | 'danger';

/** The script's disk colours: warn from 75 % used, danger from 90 %. */
export function diskTone(usedPct: number): Tone {
  if (usedPct >= 90) return 'danger';
  if (usedPct >= 75) return 'warn';
  return 'ok';
}

export const pct = (part: number, whole: number) => (whole > 0 ? (part * 100) / whole : 0);

/** What a fresh plan ticks: the item's own default, if it can run and has
 * something in it. */
export function defaultSelection(items: CleanItem[]): Set<string> {
  return new Set(items.filter((i) => i.defaultSelected && !i.skip && i.bytes > 0).map((i) => i.id));
}

export const isCleanable = (i: CleanItem) => !i.skip && i.bytes > 0;

export function selectedTotal(items: CleanItem[], selected: Set<string>): number {
  return items.filter((i) => selected.has(i.id) && isCleanable(i)).reduce((n, i) => n + i.bytes, 0);
}

/** Map rows with a share of used space, for the bars. */
export function mapShares(r: StorageReport) {
  return r.map.map((m) => ({ ...m, share: pct(m.bytes, r.disk.usedBytes) }));
}

/** The three lanes cleanup is sorted into, by how safe removal is. */
export type CleanLane = 'safe' | 'rebuild' | 'yours';

export function cleanLane(item: CleanItem): CleanLane {
  const sc = item.safetyClass;
  if (sc === 'safe_cache') return 'safe';
  if (sc === 'personal' || sc === 'ai_model') return 'yours';
  return 'rebuild';
}

/** Reclaimable bytes and the cleanable ids in each lane. */
export function laneTotals(
  items: CleanItem[],
): Record<CleanLane, { bytes: number; ids: string[] }> {
  const out: Record<CleanLane, { bytes: number; ids: string[] }> = {
    safe: { bytes: 0, ids: [] },
    rebuild: { bytes: 0, ids: [] },
    yours: { bytes: 0, ids: [] },
  };
  for (const i of items) {
    if (!isCleanable(i)) continue;
    const lane = out[cleanLane(i)];
    lane.bytes += i.bytes;
    lane.ids.push(i.id);
  }
  return out;
}
