import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { DUR, EASE } from '../lib/motion';

/**
 * A soft champagne light that trails the pointer on desktop only.
 * It is decoration: never focusable, never intercepts a click, and gone under
 * reduced-motion or a coarse pointer.
 */
export default function LightCursor() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const xTo = gsap.quickTo(element, 'x', { duration: DUR.pointer, ease: EASE.out });
    const yTo = gsap.quickTo(element, 'y', { duration: DUR.pointer, ease: EASE.out });
    let shown = false;

    const onMove = (event: PointerEvent) => {
      if (!shown) {
        shown = true;
        gsap.to(element, { opacity: 1, duration: DUR.pointer, ease: EASE.out });
      }
      xTo(event.clientX);
      yTo(event.clientY);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      gsap.killTweensOf(element);
    };
  }, []);

  return <div className="light-follow" ref={ref} aria-hidden="true" />;
}
