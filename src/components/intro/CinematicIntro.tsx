import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { EASE } from '../../lib/motion';
import CssIntro from './CssIntro';
import {
  detectTier,
  prefersDataSaver,
  prefersReducedMotion,
  type Tier,
} from '../../intro/gating';
import { INTRO_SEEN_KEY, type IntroMode } from '../../intro/constants';
import type { IntroSceneHandle } from '../../intro/introScene';

export { INTRO_SEEN_KEY };
export type { IntroMode };

/** Decided once, before the overlay mounts. */
export function resolveIntroMode(): IntroMode {
  try {
    if (sessionStorage.getItem(INTRO_SEEN_KEY)) return 'none';
  } catch {
    /* storage blocked — fall through and play the intro */
  }
  if (prefersReducedMotion()) return 'none';
  if (prefersDataSaver()) return 'css';
  return detectTier() === 'A' ? 'css' : 'webgl';
}

type Props = { mode: IntroMode; onDone: () => void };

export default function CinematicIntro({ mode, onDone }: Props) {
  const [tier] = useState<Tier>(() => detectTier());
  const [sceneFailed, setSceneFailed] = useState(false);

  if (mode === 'css' || sceneFailed) {
    return <CssIntro onDone={onDone} />;
  }

  return (
    <WebglIntro
      tier={tier === 'C' ? 'C' : 'B'}
      onDone={onDone}
      onFail={() => setSceneFailed(true)}
    />
  );
}

type WebglProps = {
  tier: 'B' | 'C';
  onDone: () => void;
  onFail: () => void;
};

/**
 * The 3D cinematic. The DOM timeline is the single clock: it drives the overlay
 * copy, the champagne wash and the exit fade, and it is what reports completion.
 * The scene's own GSAP timeline runs on the same clock offsets but never finishes
 * the intro by itself.
 */
function WebglIntro({ tier, onDone, onFail }: WebglProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const washRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<() => void>(() => {});

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const veil = veilRef.current;
    const wash = washRef.current;
    if (!root || !canvas || !veil || !wash) return;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDoneRef.current();
    };

    // The intro is a fixed 5.5s beat: if a frame stalls, drop frames rather than
    // stretching the sequence past its cues.
    gsap.ticker.lagSmoothing(0);

    const word = root.querySelector('[data-word]');
    const tag = root.querySelector('[data-tag]');

    const timeline = gsap.timeline({ onComplete: finish });

    // Failsafe: whatever a stalled frame, a killed tween or a scene error does,
    // the overlay must hand the page back and release the scroll lock.
    const failsafe = window.setTimeout(finish, 9000);

    timeline.to(veil, { opacity: 0, duration: 0.9, ease: EASE.out }, 0);
    timeline.fromTo(
      word,
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.8, ease: EASE.out },
      3.9,
    );
    timeline.fromTo(tag, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: EASE.out }, 4.3);
    timeline.to(wash, { opacity: 0.5, duration: 0.16, ease: EASE.in }, 4.6);
    timeline.to(wash, { opacity: 0, duration: 0.42, ease: EASE.out }, 4.78);
    timeline.to(root, { opacity: 0, duration: 0.5, ease: EASE.inOut }, 5.0);
    timeline.set(root, { opacity: 0 }, 5.5);

    let handle: IntroSceneHandle | null = null;
    let cancelled = false;
    const fail = (error: unknown) => {
      if (import.meta.env.DEV) console.error('[Rendezvous] Intro WebGL scene failed.', error);
      onFailRef.current();
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      fail(new Error('The intro WebGL context was lost.'));
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const load = () => {
      import('../../intro/introScene')
        .then(({ createIntroScene }) => {
          if (cancelled || !canvasRef.current) return;
          try {
            handle = createIntroScene(canvasRef.current, { tier });
          } catch (error) {
            fail(error);
          }
        })
        .catch(fail);
    };

    // Mount the scene only after the hero has painted, so the canvas can never
    // become the LCP element or delay first paint.
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const idle = (
          window as Window & {
            requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
          }
        ).requestIdleCallback;
        if (idle) idle(load, { timeout: 900 });
        else window.setTimeout(load, 260);
      });
    });

    skipRef.current = () => {
      timeline.kill();
      handle?.skip();
      finish();
    };

    return () => {
      cancelled = true;
      window.clearTimeout(failsafe);
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      timeline.kill();
      handle?.dispose();
      handle = null;
    };
  }, [tier]);

  return (
    <div className="intro intro--webgl" ref={rootRef} role="presentation">
      <canvas className="intro-canvas" ref={canvasRef} aria-hidden="true" />
      <div className="intro-veil" ref={veilRef} aria-hidden="true" />
      <div className="intro-wash" ref={washRef} aria-hidden="true" />
      <div className="intro-vignette" aria-hidden="true" />

      <div className="intro-copy">
        <p className="intro-word" data-word>
          Rendezvous
        </p>
        <p className="intro-tag" data-tag>
          Crafting moments with love
        </p>
      </div>

      <button className="intro-skip" type="button" onClick={() => skipRef.current()}>
        Skip intro
      </button>
    </div>
  );
}
