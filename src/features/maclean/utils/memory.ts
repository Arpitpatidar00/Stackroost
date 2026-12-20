import type { MemoryReport } from '@/features/maclean/api/maclean.schema';

export interface MemSample {
  at: number;
  usedPct: number;
  swapPct: number;
}

/** ~5 minutes at the 3 s poll. In memory only. */
export const MEM_HISTORY_CAP = 100;

export function memSample(m: MemoryReport): MemSample {
  const c = m.composition;
  return {
    at: m.sampledAtMs,
    usedPct: c.totalBytes > 0 ? (c.usedBytes * 100) / c.totalBytes : 0,
    swapPct: m.swapTotalBytes > 0 ? (m.swapUsedBytes * 100) / m.swapTotalBytes : 0,
  };
}

export function appendMem(list: MemSample[], s: MemSample, cap = MEM_HISTORY_CAP): MemSample[] {
  const last = list.at(-1);
  if (last && s.at <= last.at) return list;
  const out = [...list, s];
  return out.length > cap ? out.slice(out.length - cap) : out;
}

export type SwapState = 'none' | 'leftover' | 'active';

/** Active = pages are being written to swap right now (that's what makes a
 * Mac feel slow). Leftover = swap holds data from earlier: harmless. */
export function swapState(m: MemoryReport): SwapState {
  // At least a page a second (16 KB on Apple Silicon) counts as swapping.
  if ((m.swapoutBytesPerSec ?? 0) >= 16_384) return 'active';
  return m.swapUsedBytes > 0 ? 'leftover' : 'none';
}

/** The one-line answer at the top of Memory, in plain words. */
export function memoryHeadline(m: MemoryReport): {
  title: string;
  detail: string;
  tone: 'ok' | 'warn' | 'danger' | 'neutral';
} {
  const top = [...m.topApps].sort((a, b) => b.bytes - a.bytes)[0];
  const hint = top ? `${top.name} is using the most. Quitting apps you don't need helps.` : '';
  switch (m.pressure) {
    case 'critical':
      return {
        title: 'Your Mac is out of memory',
        detail: hint || 'Quit an app you are not using.',
        tone: 'danger',
      };
    case 'warning':
      return {
        title: 'Your Mac is short on memory',
        detail: hint || 'Quit an app you are not using.',
        tone: 'warn',
      };
    case 'unknown':
      return {
        title: 'Memory use right now',
        detail: "macOS didn't say how much pressure it is under.",
        tone: 'neutral',
      };
    default:
      return swapState(m) === 'active'
        ? {
            title: 'Your Mac is borrowing disk space as extra memory',
            detail: `That can feel slow. ${hint}`.trim(),
            tone: 'warn',
          }
        : {
            title: 'Your Mac has enough memory',
            detail: 'Apps have what they need right now.',
            tone: 'ok',
          };
  }
}
