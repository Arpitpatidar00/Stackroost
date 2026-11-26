import { flushSync } from 'react-dom';
import { buildTide } from './waveGeometry';

export type ResolvedTheme = 'light' | 'dark';
export interface Origin {
  x: number;
  y: number;
}

const DURATION_MS = 760;
const CROSSFADE_MS = 450;

type ViewTransitionDoc = Document & {
  startViewTransition?: (update: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

export const resolveTheme = (mode: ResolvedTheme | 'system'): ResolvedTheme =>
  mode !== 'system'
    ? mode
    : window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';

/** Where the header toggle sits — the tide's default source. */
const defaultOrigin = (): Origin => ({ x: window.innerWidth - 44, y: 36 });

export const originOf = (el: Element): Origin => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/**
 * Switch to `next` with a liquid circular reveal from `origin`: one clean,
 * continuous motion on Apple's sheet curve, the rim shimmering faintly as it
 * leaves the button. `apply` stores the choice (Redux); it runs inside the
 * transition so the "after" snapshot is exact.
 *
 * Smoothness: all 60 frames are precomputed and animated with WAAPI on the
 * view-transition snapshots — no layout and no React renders mid-flight.
 * Without view transitions the colors crossfade; with reduced motion they swap.
 */
export function transitionTheme(next: ResolvedTheme, apply: () => void, origin?: Origin): void {
  const root = document.documentElement;
  const commit = () => {
    root.dataset.theme = next;
    try {
      localStorage.setItem('stackroost-theme', next);
    } catch {
      /* storage unavailable — flash-guard only */
    }
    apply();
  };

  const unchanged = root.dataset.theme === next;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as ViewTransitionDoc;
  if (unchanged || reduced) {
    commit();
    return;
  }
  if (typeof doc.startViewTransition !== 'function') {
    root.classList.add('theme-crossfade');
    commit();
    setTimeout(() => root.classList.remove('theme-crossfade'), CROSSFADE_MS + 50);
    return;
  }

  const { x, y } = origin ?? defaultOrigin();
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  // First-frame guard (index.css): the new theme stays hidden at the origin
  // until the animation takes over — never a one-frame flash of it.
  root.style.setProperty('--theme-reveal-x', `${x}px`);
  root.style.setProperty('--theme-reveal-y', `${y}px`);

  // Commit React synchronously so the "after" snapshot already has the theme.
  const transition = doc.startViewTransition(() => flushSync(commit));

  transition.ready
    .then(() => {
      root.animate(
        buildTide({ x, y, maxRadius }).map((clipPath) => ({ clipPath })),
        {
          duration: DURATION_MS,
          // The curve is baked into the frames; between them, constant speed.
          easing: 'linear',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {
      /* skipped (e.g. a second toggle mid-flight): the theme is applied anyway */
    });
}
