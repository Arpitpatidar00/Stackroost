import { test, expect } from 'vitest';
import { daysRan, describeDays } from './daysRan';

const H = 60 * 60 * 1000;
const now = new Date(2026, 11, 3, 15, 0).getTime();
const day = (back: number, hour = 10) => new Date(2026, 11, 3 - back, hour).getTime();

test('no runs → no days', () => {
  expect(daysRan([], now, 3)).toEqual([false, false, false]);
  expect(describeDays([false, false])).toBe('Did not run');
});

test('a run marks each day it overlaps, oldest first', () => {
  const flags = daysRan([{ startMs: day(2, 22), endMs: day(1, 2) }], now, 4);
  expect(flags).toEqual([false, true, true, false]);
  expect(describeDays(flags)).toBe('Ran 2 days');
});

test('a run still going counts through today', () => {
  expect(daysRan([{ startMs: day(1), endMs: null }], now, 3)).toEqual([false, true, true]);
});

test('runs older than the window are ignored', () => {
  expect(daysRan([{ startMs: day(30), endMs: day(30) + H }], now, 14).some(Boolean)).toBe(false);
});

test('every day → "Ran every day"', () => {
  expect(describeDays([true, true])).toBe('Ran every day');
});
