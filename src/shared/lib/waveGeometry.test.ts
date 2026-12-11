import { expect, test } from 'vitest';
import { buildTide, cubicBezier } from './waveGeometry';

const vertices = (poly: string) =>
  poly
    .slice('polygon('.length, -1)
    .split(', ')
    .map((pt) => pt.split(' ').map((v) => Number.parseFloat(v)));

const radii = (poly: string, x: number, y: number) =>
  vertices(poly).map(([px, py]) => Math.hypot(px - x, py - y));

test('every frame has the same vertex count (WAAPI can interpolate)', () => {
  const frames = buildTide({ x: 1200, y: 36, maxRadius: 1400, frames: 20, points: 40 });
  expect(frames).toHaveLength(21);
  expect(new Set(frames.map((p) => vertices(p).length))).toEqual(new Set([40]));
});

test('starts at the button and ends covering the farthest corner', () => {
  const x = 1200;
  const y = 36;
  const maxRadius = Math.hypot(1200, 800 - 36);
  const frames = buildTide({ x, y, maxRadius });
  expect(Math.max(...radii(frames[0], x, y))).toBeLessThan(20);
  // Settled: a calm circle past the corner — no uncovered sliver.
  expect(Math.min(...radii(frames.at(-1)!, x, y))).toBeGreaterThanOrEqual(maxRadius);
});

test('the rim shimmers early but stays subtle, then is a clean circle', () => {
  const frames = buildTide({ x: 0, y: 0, maxRadius: 1500, frames: 60 });
  const spread = (i: number) => {
    const r = radii(frames[i], 0, 0);
    return Math.max(...r) - Math.min(...r);
  };
  expect(spread(6)).toBeGreaterThan(2); // liquid, not a plain circle
  expect(Math.max(...frames.map((_, i) => spread(i)))).toBeLessThanOrEqual(20.5); // never blobby
  expect(spread(45)).toBeLessThan(0.5); // calm long before the end
});

test('the radius only ever grows (no stutter or backtrack)', () => {
  const frames = buildTide({ x: 0, y: 0, maxRadius: 1500 });
  const mean = frames.map((f) => {
    const r = radii(f, 0, 0);
    return r.reduce((a, b) => a + b, 0) / r.length;
  });
  for (let i = 1; i < mean.length; i++) expect(mean[i]).toBeGreaterThanOrEqual(mean[i - 1]);
});

test('cubicBezier matches CSS endpoints and the linear identity', () => {
  const linear = cubicBezier(0, 0, 1, 1);
  for (const x of [0, 0.25, 0.5, 0.9, 1]) expect(linear(x)).toBeCloseTo(x, 4);
  const sheet = cubicBezier(0.32, 0.72, 0, 1);
  expect(sheet(0)).toBe(0);
  expect(sheet(1)).toBe(1);
  expect(sheet(0.5)).toBeGreaterThan(0.85); // front-loaded: most travel early
});
