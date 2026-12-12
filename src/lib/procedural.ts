import {
  CanvasTexture,
  EquirectangularReflectionMapping,
  PMREMGenerator,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';

/** Soft radial falloff, used for glows, dust and light pools. */
export function glowTexture(rgb: string, size = 256): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, `rgba(${rgb},1)`);
    gradient.addColorStop(0.15, `rgba(${rgb},0.82)`);
    gradient.addColorStop(0.45, `rgba(${rgb},0.22)`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Vertical falloff for standing light shafts. */
export function shaftTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, 'rgba(255,236,200,0.5)');
    gradient.addColorStop(0.5, 'rgba(255,236,200,0.14)');
    gradient.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 256);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * A 64×128 gradient equirect that PMREM turns into a scene environment.
 * Cheap enough to build inline: it costs a few milliseconds instead of the
 * hundreds a full procedural room takes, and it keeps metals on-brand.
 */
export function gradientEnvironment(renderer: WebGLRenderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, '#ffe9c8');
    gradient.addColorStop(0.3, '#8f5a48');
    gradient.addColorStop(0.62, '#3d1120');
    gradient.addColorStop(1, '#12020a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 128);

    const highlight = ctx.createRadialGradient(20, 32, 0, 20, 32, 18);
    highlight.addColorStop(0, 'rgba(255,238,210,1)');
    highlight.addColorStop(1, 'rgba(255,238,210,0)');
    ctx.fillStyle = highlight;
    ctx.fillRect(0, 0, 64, 128);
  }

  const texture = new CanvasTexture(canvas);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = SRGBColorSpace;

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(texture);
  pmrem.dispose();
  texture.dispose();

  return target;
}
