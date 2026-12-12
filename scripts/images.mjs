#!/usr/bin/env node
/**
 * Responsive image build.
 *
 *   npm run images
 *
 * Reads the full-size JPEG masters in public/assets/img and writes AVIF and
 * WebP derivatives at the widths the layout actually asks for. Masters are
 * never upscaled: a width larger than the source is skipped, so a soft image
 * is never invented. The JPEG master stays as the <picture> fallback.
 *
 * Replace a photo by dropping a new JPEG in public/assets/img with the same
 * name, then run this script.
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const DIR = path.join(process.cwd(), 'public/assets/img');

const JOBS = [
  // The hero is full-bleed and the LCP element, so it gets a little more
  // quality headroom than the card photography.
  { name: 'hero', widths: [720, 1100, 1392], quality: 60 },
  {
    name: 'about-detail',
    source: 'about.jpg',
    extract: { left: 0, top: 0, width: 500, height: 666 },
    widths: [440, 500],
    quality: 56,
    writeMaster: true,
  },
  { name: 'corporate', widths: [600, 900, 1184], quality: 54 },
  { name: 'wedding', widths: [600, 900, 1184], quality: 54 },
  { name: 'production', widths: [600, 900, 1184], quality: 54 },
];

const kb = (bytes) => `${Math.round(bytes / 1024)} kB`;

let total = 0;

for (const job of JOBS) {
  const master = path.join(DIR, job.source ?? `${job.name}.jpg`);
  const meta = await sharp(master).metadata();
  const sourceWidth = meta.width ?? 0;
  const sourceHeight = meta.height ?? 0;
  const extract = job.extract;

  if (
    extract &&
    (extract.left + extract.width > sourceWidth || extract.top + extract.height > sourceHeight)
  ) {
    throw new Error(
      `${job.source} is too small for the ${extract.width}×${extract.height} crop used by ${job.name}.`,
    );
  }

  const createImage = () => {
    const pipeline = sharp(master);
    return extract ? pipeline.extract(extract) : pipeline;
  };

  if (job.writeMaster) {
    const output = path.join(DIR, `${job.name}.jpg`);
    await createImage().jpeg({ quality: 88, mozjpeg: true }).toFile(output);
  }

  for (const width of job.widths.filter((entry) => entry <= sourceWidth)) {
    const avif = path.join(DIR, `${job.name}-${width}.avif`);
    const webp = path.join(DIR, `${job.name}-${width}.webp`);

    await createImage()
      .resize({ width, withoutEnlargement: true })
      .modulate({ saturation: 0.94 })
      .avif({ quality: job.quality, effort: 6 })
      .toFile(avif);
    await createImage()
      .resize({ width, withoutEnlargement: true })
      .modulate({ saturation: 0.94 })
      .webp({ quality: 78, effort: 5 })
      .toFile(webp);

    const [avifSize, webpSize] = await Promise.all([stat(avif), stat(webp)]);
    total += avifSize.size + webpSize.size;
    console.log(
      `${job.name}-${width}`.padEnd(20),
      `avif ${kb(avifSize.size).padStart(6)}`,
      `webp ${kb(webpSize.size).padStart(6)}`,
    );
  }
}

console.log(`\n${JOBS.length} masters processed, ${kb(total)} of derivatives written.`);
