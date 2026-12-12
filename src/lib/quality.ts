/**
 * Device quality tiers for the 3D work.
 *
 * The decision is made once per load and never revised upward, so a device can
 * never be promoted into a scene it has already failed to sustain. The runtime
 * FPS probe inside each scene may still downgrade below this.
 */
export type Quality = 'high' | 'medium' | 'low';

type NavigatorLike = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

export type QualitySignals = {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  saveData?: boolean;
  effectiveType?: string;
  coarsePointer: boolean;
  width: number;
  pixelRatio: number;
};

export function readQualitySignals(): QualitySignals {
  const nav = navigator as NavigatorLike;
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    saveData: nav.connection?.saveData,
    effectiveType: nav.connection?.effectiveType,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    width: window.innerWidth,
    pixelRatio: window.devicePixelRatio || 1,
  };
}

export function resolveQuality(signals: QualitySignals): Quality {
  const { deviceMemory, hardwareConcurrency, coarsePointer, width } = signals;

  if (
    signals.saveData ||
    (signals.effectiveType && ['slow-2g', '2g', '3g'].includes(signals.effectiveType))
  ) {
    return 'low';
  }

  // A phone, a small window or a touch-first device is always the light tier.
  if (coarsePointer || width <= 880) return 'low';
  if (typeof deviceMemory === 'number' && deviceMemory <= 4) return 'low';
  if (typeof hardwareConcurrency === 'number' && hardwareConcurrency > 0 && hardwareConcurrency <= 4) {
    return 'low';
  }

  if (width < 1440 || signals.pixelRatio > 2) return 'medium';
  if (typeof deviceMemory === 'number' && deviceMemory < 8) return 'medium';

  return 'high';
}
