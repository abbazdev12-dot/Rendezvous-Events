export type ImageAsset = {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  position: string;
  avif: readonly { src: string; width: number }[];
  webp: readonly { src: string; width: number }[];
};

export type SequenceFrame = Pick<ImageAsset, 'src' | 'width' | 'height' | 'avif' | 'webp'>;
export const JOURNEY_SEQUENCE_MANIFEST = '/assets/sequence/manifest.json';

function image(
  name: string,
  alt: string,
  width: number,
  height: number,
  sizes: string,
  widths: readonly number[],
  position = '50% 50%',
): ImageAsset {
  const base = `/assets/img/${name}`;
  return {
    src: `${base}.jpg`,
    alt,
    width,
    height,
    sizes,
    position,
    avif: widths.map((size) => ({ src: `${base}-${size}.avif`, width: size })),
    webp: widths.map((size) => ({ src: `${base}-${size}.webp`, width: size })),
  };
}

export const IMAGES = {
  hero: image(
    'hero',
    'A candlelit banquet table dressed in ivory linen, burgundy florals and champagne gold',
    1392,
    752,
    '100vw',
    [720, 1100, 1392],
    '50% 55%',
  ),
  about: image(
    'about-detail',
    'Ivory flowers and candlelight arranged for an elegant event',
    500,
    666,
    '(min-width: 1001px) 500px, (min-width: 601px) 460px, 92vw',
    [440, 500],
    '50% 50%',
  ),
  services: {
    corporate: image(
      'corporate',
      'Corporate conference stage with warm lighting and a seated audience',
      1184,
      880,
      '(min-width: 1200px) 36rem, (min-width: 881px) 40vw, 88vw',
      [600, 900, 1184],
      '50% 50%',
    ),
    wedding: image(
      'wedding',
      'Outdoor wedding reception with a draped canopy, fairy lights and warm golden hour light',
      1184,
      880,
      '(min-width: 1200px) 36rem, (min-width: 881px) 40vw, 88vw',
      [600, 900, 1184],
      '50% 52%',
    ),
    production: image(
      'production',
      'Stage lighting rig casting warm amber beams through atmospheric haze',
      1184,
      880,
      '(min-width: 1200px) 36rem, (min-width: 881px) 40vw, 88vw',
      [600, 900, 1184],
      '50% 42%',
    ),
  },
} as const;

export const JOURNEY_IMAGES = [
  IMAGES.hero,
  IMAGES.services.wedding,
  IMAGES.services.corporate,
  IMAGES.services.production,
] as const;

export function imageSrcSet(sources: ImageAsset['avif']): string {
  return sources.map(({ src, width }) => `${src} ${width}w`).join(', ');
}
