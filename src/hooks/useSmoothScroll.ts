import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { prefersReducedMotion } from '../intro/gating';

let active: Lenis | null = null;
let lockPending = false;

/** One sample per scroll frame, shared by everything that follows the page. */
export type ScrollSample = { scroll: number; progress: number; velocity: number };

const scrollListeners = new Set<(sample: ScrollSample) => void>();

export function getLenis() {
  return active;
}

/**
 * Subscribe to page scroll progress without owning Lenis.
 * A late subscriber is handed the current position immediately, so a canvas
 * that mounts after a refresh mid-page starts from the right place.
 */
export function onSmoothScroll(listener: (sample: ScrollSample) => void) {
  scrollListeners.add(listener);
  if (active) {
    listener({ scroll: active.scroll, progress: active.progress, velocity: 0 });
  }
  return () => {
    scrollListeners.delete(listener);
  };
}

/**
 * Lock/unlock page scrolling (used while the intro or mobile nav owns the screen).
 * Requests made before Lenis exists are remembered and applied on creation, so
 * a lock can never be silently lost.
 */
export function lockScroll(locked: boolean) {
  lockPending = locked;
  if (!active) return;
  if (locked) active.stop();
  else active.start();
}

/**
 * Lenis smooth scrolling, wired to every in-page anchor.
 * Lenis's default touch handling is native, so phones keep their momentum scrolling.
 * Under reduced motion there is no Lenis at all: anchors use native scrolling,
 * which still honours `scroll-padding-top`.
 */
export function useSmoothScroll() {
  useEffect(() => {
    const reduced = prefersReducedMotion();

    const lenis = reduced
      ? null
      : new Lenis({
          // Lenis 1.3 leaves RAF to the caller unless this is set. Without it the
          // wheel event is prevented and nothing ever scrolls.
          autoRaf: true,
          duration: 1.05,
          easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
          smoothWheel: true,
          syncTouch: false,
          anchors: false,
          // Anything that owns its own gesture (the 3D canvas, a modal) opts out.
          prevent: (node) => node.closest('[data-lenis-prevent]') !== null,
        });

    let onScroll: ((event: ScrollSample) => void) | null = null;

    if (lenis) {
      active = lenis;
      if (lockPending) lenis.stop();

      onScroll = (event: ScrollSample) => {
        scrollListeners.forEach((listener) => listener(event));
      };
      lenis.on('scroll', onScroll);
    }

    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.('a[href^="#"]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const hash = anchor.getAttribute('href');
      if (!hash || hash.length < 2) return;

      let target: HTMLElement | null = null;
      try {
        target = document.querySelector<HTMLElement>(hash);
      } catch {
        // A malformed hash is not our business; let the browser decide.
        return;
      }
      if (!target) return;

      event.preventDefault();

      if (lenis) {
        // The mobile drawer closes in the same click; let that render first, and
        // release the drawer's lock if its cleanup has not run yet.
        requestAnimationFrame(() => {
          if (lenis.isStopped && document.body.classList.contains('nav-open')) {
            lenis.start();
          }
          // Lenis subtracts `scroll-padding-top` from the target itself, which the
          // stylesheet sets to match the fixed header — no offset needed here.
          lenis.scrollTo(target as HTMLElement, { duration: 1.25 });
        });
      } else {
        target.scrollIntoView();
      }

      history.replaceState(null, '', hash);
    };

    document.addEventListener('click', onClick);

    return () => {
      document.removeEventListener('click', onClick);
      if (lenis && onScroll) {
        lenis.off('scroll', onScroll);
        lenis.destroy();
        if (active === lenis) active = null;
      }
    };
  }, []);
}
