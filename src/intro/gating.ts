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

export function detectTier(): Tier {
  if (typeof window === 'undefined') return 'A';

  const narrow = window.matchMedia('(max-width: 880px)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const connection = (navigator as Navigator & { connection?: ConnectionLike }).connection;

  if (prefersReducedData()) return 'A';
  if (connection?.saveData) return 'A';
  if (connection?.effectiveType && ['slow-2g', '2g', '3g'].includes(connection.effectiveType)) {
    return 'A';
  }

  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof memory === 'number' && memory <= 4) return 'A';

  const cores = navigator.hardwareConcurrency;
  if (typeof cores === 'number' && cores > 0 && cores <= 4) return 'A';

  if (!hasWebGL2()) return 'A';

  if (narrow && coarse) return 'A';
  if (narrow || window.innerWidth < 1200) return 'B';

  return 'C';
}
