import { useEffect, useRef, useState } from 'react';
import { useCinematicScroll } from '../hooks/useCinematicScroll';
import { onSmoothScroll } from '../hooks/useSmoothScroll';
import { prefersReducedMotion } from '../intro/gating';
import { readQualitySignals, resolveQuality } from '../lib/quality';
import type { JourneyHandle, JourneyTier } from '../venue/journeyScene';

type Tier = JourneyTier | 'off';

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Decides how much journey a device can afford. Unlike the intro's tiering,
 * a phone is not excluded: it gets the journey at a lower cost. Only save-data,
 * a slow connection, reduced motion or a missing WebGL context switch it off.
 */
function resolveTier(): Tier {
  if (typeof window === 'undefined') return 'off';
  if (prefersReducedMotion()) return 'off';

  const navigatorLike = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const connection = navigatorLike.connection;

  if (connection?.saveData) return 'off';
  if (connection?.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType)) {
    return 'off';
  }
  if (!hasWebGL2()) return 'off';

  if (window.matchMedia('(pointer: coarse)').matches) return 'low';
  if (window.innerWidth <= 880) return 'low';

  return resolveQuality(readQualitySignals());
}

/**
 * The fixed canvas behind the page plus everything that follows the scroll.
 * Rendering is parked (not disposed) while section 03 owns the screen, so the
 * designer's own canvas is the only thing drawing there.
 */
export default function VenueJourney() {
  const [tier] = useState<Tier>(() => resolveTier());
  const [failed, setFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<JourneyHandle | null>(null);

  const enabled = tier !== 'off' && !failed;
  const quality: JourneyTier = tier === 'off' ? 'low' : tier;
  useCinematicScroll(enabled);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let frame = 0;

    const load = () => {
      import('../venue/journeyScene')
        .then(({ createJourneyScene }) => {
          if (cancelled) return;
          try {
            handleRef.current = createJourneyScene(canvas, { tier: quality });
          } catch {
            setFailed(true);
          }
        })
        .catch(() => setFailed(true));
    };

    // Three.js is fetched only after first paint, never as part of the initial bundle.
    const idle = (
      window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      }
    ).requestIdleCallback;

    if (idle) idle(load, { timeout: 1400 });
    else frame = window.setTimeout(load, 320);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(frame);
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [enabled, quality]);

  useEffect(() => {
    if (!enabled) return;
    return onSmoothScroll(({ progress }) => {
      handleRef.current?.setProgress(progress);
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const venue = document.getElementById('venue');
    const root = document.documentElement;

    const observer = new IntersectionObserver(
      (entries) => {
        const handover = entries[0]?.isIntersecting ?? false;
        root.classList.toggle('journey-handover', handover);
        handleRef.current?.setActive(!handover);
      },
      { rootMargin: '-10% 0px -18% 0px' },
    );

    if (venue) observer.observe(venue);

    return () => {
      observer.disconnect();
      root.classList.remove('journey-handover');
    };
  }, [enabled]);

  if (tier === 'off') return null;

  return <canvas className="journey-canvas" ref={canvasRef} aria-hidden="true" />;
}
