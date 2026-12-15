/** Geometry for the theme reveal (themeTransition.ts): a circle that grows from
 * the toggle until it covers the window, its rim carrying a faint liquid
 * shimmer that calms as it spreads. Pure — every frame is a `polygon()` with
 * the same vertex count, so WAAPI interpolates between them. */

export interface TideOptions {
  x: number;
  y: number;
  /** Distance from (x, y) to the farthest window corner. */
  maxRadius: number;
  /** Keyframes: ~one per 60 Hz frame keeps the motion exact. */
  frames?: number;
  /** Rim vertices: enough that a big circle never looks faceted. */
  points?: number;
}

const TAU = Math.PI * 2;
/** Emerges from the button's edge (a 36 px control). */
const START_RADIUS = 18;
/** Ends just past the corner so the settled edge leaves no sliver. */
const END_OVERSHOOT = 2;

/** CSS `cubic-bezier(x1, y1, x2, y2)` solved for y at time x (Newton + bisection). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const ax = 3 * x1 - 3 * x2 + 1;
  const bx = 3 * x2 - 6 * x1;
  const cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1;
  const by = 3 * y2 - 6 * y1;
  const cy = 3 * y1;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) return sampleY(t);
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    while (hi - lo > 1e-6) {
      if (sampleX(t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}

/** Apple's sheet curve: a quick, confident start that glides to rest. */
const ease = cubicBezier(0.32, 0.72, 0, 1);

/** Two slow travelling ripples: a calm, liquid rim rather than a wobble. */
const ripple = (theta: number, t: number) =>
  0.6 * Math.sin(3 * theta + TAU * 0.5 * t) + 0.4 * Math.sin(5 * theta - TAU * 0.8 * t + 1.1);

const fmt = (n: number) => `${Math.round(n * 10) / 10}px`;

export function buildTide({ x, y, maxRadius, frames = 60, points = 120 }: TideOptions): string[] {
  const reveal: string[] = [];
  const end = maxRadius + END_OVERSHOOT;
  for (let i = 0; i <= frames; i++) {
    const t = i / frames;
    const e = ease(t);
    const r = START_RADIUS + (end - START_RADIUS) * e;
    // A few px of shimmer at most, gone well before the window is covered.
    const amp = Math.min(r * 0.03, 10) * Math.max(0, 1 - e * 1.6) ** 1.4;
    const rim: string[] = [];
    for (let p = 0; p < points; p++) {
      const theta = (p / points) * TAU;
      const edge = Math.max(0, r + amp * ripple(theta, t));
      rim.push(`${fmt(x + edge * Math.cos(theta))} ${fmt(y + edge * Math.sin(theta))}`);
    }
    reveal.push(`polygon(${rim.join(', ')})`);
  }
  return reveal;
}
