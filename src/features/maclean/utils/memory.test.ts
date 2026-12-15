import { test, expect } from 'vitest';
import memoryGolden from '../../../../fixtures/maclean/memory.json';
import { memorySchema } from '@/features/maclean/api/maclean.schema';
import { appendMem, memoryHeadline, memSample, swapState } from './memory';

const m = memorySchema.parse(memoryGolden);

test('swap: active only when pages are being written now', () => {
  expect(swapState(m)).toBe('active'); // golden: 200 KB/s
  expect(swapState({ ...m, swapoutBytesPerSec: 0 })).toBe('leftover');
  expect(swapState({ ...m, swapoutBytesPerSec: null })).toBe('leftover');
  expect(swapState({ ...m, swapoutBytesPerSec: 0, swapUsedBytes: 0 })).toBe('none');
});

test('samples and capped history', () => {
  const s = memSample(m);
  expect(s.usedPct).toBeGreaterThan(0);
  expect(s.swapPct).toBeGreaterThan(70);
  let h = appendMem([], s);
  h = appendMem(h, s);
  expect(h).toHaveLength(1);
  for (let i = 1; i <= 5; i++) h = appendMem(h, { ...s, at: s.at + i }, 3);
  expect(h).toHaveLength(3);
});

test('headline: swapping under normal pressure says so in plain words', () => {
  const h = memoryHeadline({ ...m, pressure: 'normal' }); // golden swaps at 200 KB/s
  expect(h.title).toBe('Your Mac is borrowing disk space as extra memory');
  expect(h.tone).toBe('warn');
});

test('headline: calm when nothing is swapped out right now', () => {
  expect(memoryHeadline({ ...m, pressure: 'normal', swapoutBytesPerSec: 0 })).toMatchObject({
    title: 'Your Mac has enough memory',
    tone: 'ok',
  });
});

test('headline: pressure decides the words and names the biggest app', () => {
  const h = memoryHeadline({
    ...m,
    pressure: 'critical',
    topApps: [
      { name: 'Small', processes: 1, bytes: 1 },
      { name: 'Big', processes: 2, bytes: 9 },
    ],
  });
  expect(h).toMatchObject({ title: 'Your Mac is out of memory', tone: 'danger' });
  expect(h.detail).toMatch(/^Big is using the most/);
});
