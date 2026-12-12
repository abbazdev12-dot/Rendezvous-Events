import type { ImageAsset } from '../content/images';
import { imageSrcSet } from '../content/images';

type Props = {
  asset: ImageAsset;
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
};

export default function EditorialImage({
  asset,
  className,
  loading = 'lazy',
  fetchPriority = 'auto',
}: Props) {
  const classes = ['editorial-image', className].filter(Boolean).join(' ');

  return (
    <picture className={classes}>
      <source type="image/avif" srcSet={imageSrcSet(asset.avif)} sizes={asset.sizes} />
      <source type="image/webp" srcSet={imageSrcSet(asset.webp)} sizes={asset.sizes} />
      <img
        src={asset.src}
        alt={asset.alt}
        width={asset.width}
        height={asset.height}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
        style={{ objectPosition: asset.position }}
      />
    </picture>
  );
}
