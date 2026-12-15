import type { Run } from '@/shared/state/sessionsSlice';

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** One flag per local day, oldest first, ending today: did any run overlap it?
 * A run still going counts up to `now`. */
export function daysRan(runs: Run[], now: number, days = 14): boolean[] {
  const today = startOfDay(now);
  return Array.from({ length: days }, (_, i) => {
    const from = today - (days - 1 - i) * DAY_MS;
    const to = from + DAY_MS;
    return runs.some((r) => r.startMs < to && (r.endMs ?? now) >= from);
  });
}

/** "Ran every day", "Ran 3 days", "Did not run" — the strip in words. */
export function describeDays(flags: boolean[]): string {
  const n = flags.filter(Boolean).length;
  if (n === 0) return 'Did not run';
  if (n === flags.length) return 'Ran every day';
  return `Ran ${n} day${n === 1 ? '' : 's'}`;
}
