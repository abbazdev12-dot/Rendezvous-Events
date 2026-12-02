/**
 * One motion vocabulary for the whole site.
 *
 * Every GSAP tween and CSS transition should read its easing and roughly its
 * duration from here, so nothing bounces, nothing speeds up arbitrarily, and a
 * future change of feel is a one-line edit. CSS mirrors these in site.css
 * (`--ease`, `--dur`, `--dur-slow`).
 */
export const EASE = {
  /** The house ease: settles quickly, then eases out. */
  out: 'power3.out',
  /** A longer settle, for headline-sized movement. */
  outStrong: 'power4.out',
  /** Symmetric, for cross-fades. */
  inOut: 'power2.inOut',
  /** Leaving the frame. */
  in: 'power2.in',
  /** Scroll-scrubbed motion must never ease on top of the scroll. */
  none: 'none',
} as const;

export const DUR = {
  fast: 0.35,
  base: 0.7,
  slow: 1.05,
  hero: 1.2,
  /** Long enough to feel editorial, short enough not to lag the pointer. */
  pointer: 0.9,
} as const;
