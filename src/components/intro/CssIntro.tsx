import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { EASE } from '../../lib/motion';

/**
 * Tier A intro: the same brand moment in 2.5 seconds with no WebGL, no three.js
 * download, and no scene. Used on phones, low-memory devices, Save-Data and
 * slow connections.
 */
export default function CssIntro({ onDone }: { onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const finishRef = useRef<() => void>(() => {});
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDoneRef.current();
    };
    finishRef.current = finish;

    gsap.ticker.lagSmoothing(0);

    const rings = Array.from(root.querySelectorAll<SVGCircleElement>('[data-ring]'));
    const gem = root.querySelector('[data-gem]');
    const word = root.querySelector('[data-word]');
    const tag = root.querySelector('[data-tag]');

    rings.forEach((ring) => {
      const length = ring.getTotalLength();
      gsap.set(ring, { strokeDasharray: length, strokeDashoffset: length });
    });
    gsap.set([word, tag], { opacity: 0, y: 12 });
    gsap.set(gem, { opacity: 0, scale: 0.4, transformOrigin: '50% 50%' });

    const timeline = gsap.timeline({ onComplete: finish });

    const failsafe = window.setTimeout(finish, 4000);

    timeline.to(rings, { strokeDashoffset: 0, duration: 1.1, stagger: 0.14, ease: EASE.inOut }, 0.1);
    // No bounce: the mark settles with the same ease as everything else.
    timeline.to(gem, { opacity: 1, scale: 1, duration: 0.5, ease: EASE.outStrong }, 0.95);
    timeline.to(word, { opacity: 1, y: 0, duration: 0.6, ease: EASE.out }, 1.0);
    timeline.to(tag, { opacity: 1, y: 0, duration: 0.5, ease: EASE.out }, 1.35);
    timeline.to(root, { opacity: 0, duration: 0.4, ease: EASE.inOut }, 2.1);
    timeline.set(root, { opacity: 0 }, 2.5);

    return () => {
      window.clearTimeout(failsafe);
      timeline.kill();
    };
  }, []);

  return (
    <div className="intro intro--css" ref={rootRef} role="presentation">
      <div className="intro-wash" aria-hidden="true" />

      <svg className="intro-svg" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
        <circle
          data-ring
          cx="40"
          cy="56"
          r="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <circle
          data-ring
          cx="56"
          cy="56"
          r="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          opacity="0.6"
        />
        <path data-gem className="gem" d="M48 16l5.4 9L48 34l-5.4-9z" fill="currentColor" />
      </svg>

      <div className="intro-copy">
        <p className="intro-word" data-word>
          Rendezvous
        </p>
        <p className="intro-tag" data-tag>
          Crafting moments with love
        </p>
      </div>

      <button className="intro-skip" type="button" onClick={() => finishRef.current()}>
        Skip intro
      </button>
    </div>
  );
}
