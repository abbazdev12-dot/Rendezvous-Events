/**
 * Device tiering for the 3D intro.
 *
 * The decision is made once per page load and is never revised upward, so a
 * device cannot be promoted into a scene it has already failed to sustain.
 */
export type Tier = 'A' | 'B' | 'C';

type ConnectionLike = {
  saveData?: boolean;
  effectiveType?: string;
};

let webgl2Available: boolean | null = null;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function prefersReducedData(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-data: reduce)').matches
  );
}

export function prefersDataSaver(): boolean {
  if (typeof window === 'undefined') return false;
  const connection = (navigator as Navigator & { connection?: ConnectionLike }).connection;
  return (
    prefersReducedData() ||
    Boolean(connection?.saveData) ||
    Boolean(connection?.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType))
  );
}

export function hasWebGL2(): boolean {
  if (webgl2Available !== null) return webgl2Available;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    if (!context) {
      webgl2Available = false;
      return webgl2Available;
    }
    context.getExtension('WEBGL_lose_context')?.loseContext();
    webgl2Available = true;
    return webgl2Available;
  } catch {
    webgl2Available = false;
    return webgl2Available;
  }
}

export function detectTier(): Tier {
  if (typeof window === 'undefined' || !hasWebGL2()) return 'A';

  const narrow = window.matchMedia('(max-width: 880px)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const connection = (navigator as Navigator & { connection?: ConnectionLike }).connection;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency;
  const constrained =
    (typeof memory === 'number' && memory <= 4) ||
    (typeof cores === 'number' && cores > 0 && cores <= 4) ||
    narrow ||
    coarse ||
    Boolean(connection?.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType));

  if (constrained || window.innerWidth < 1200) return 'B';

  return 'C';
}
