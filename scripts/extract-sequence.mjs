#!/usr/bin/env node
/**
 * Extract a responsive, scroll-scrubbable image sequence from a source clip.
 *
 *   npm run sequence -- path/to/venue-journey.mp4
 *
 * Requires ffmpeg on PATH. The generated manifest is consumed lazily by the
 * scroll journey; the built-in photo sequence remains the fallback.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const input = process.argv[2];
if (!input) {
  throw new Error('Provide a source clip: npm run sequence -- path/to/venue-journey.mp4');
}

const inputStat = await stat(input);
if (!inputStat.isFile()) throw new Error(`Sequence source is not a file: ${input}`);

const outputDir = path.join(process.cwd(), 'public/assets/sequence');
const temporaryDir = await mkdtemp(path.join(os.tmpdir(), 'rendezvous-sequence-'));

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const process = spawn('ffmpeg', args, { stdio: 'inherit' });
    process.once('error', reject);
    process.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}.`));
    });
  });
}

try {
  await runFfmpeg([
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    path.resolve(input),
    '-vf',
    "fps=12,scale='min(1280,iw)':-2",
    '-frames:v',
    '72',
    path.join(temporaryDir, 'frame-%03d.png'),
  ]);

  const names = (await readdir(temporaryDir))
    .filter((name) => name.endsWith('.png'))
    .sort();
  if (names.length < 2) throw new Error('The source clip did not produce at least two frames.');

  await mkdir(outputDir, { recursive: true });
  const frames = [];

  for (const [index, name] of names.entries()) {
    const source = path.join(temporaryDir, name);
    const metadata = await sharp(source).metadata();
    const frameName = `frame-${String(index + 1).padStart(3, '0')}`;
    const widths = [640, 960, 1280].filter((width) => width <= (metadata.width ?? 0));
    const frame = {
      src: `/assets/sequence/${frameName}.jpg`,
      width: metadata.width ?? 0,
      height: metadata.height ?? 0,
      avif: [],
      webp: [],
    };

    await sharp(source).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(outputDir, `${frameName}.jpg`));
    for (const width of widths) {
      const avif = `/assets/sequence/${frameName}-${width}.avif`;
      const webp = `/assets/sequence/${frameName}-${width}.webp`;
      await sharp(source)
        .resize({ width, withoutEnlargement: true })
        .avif({ quality: 48, effort: 5 })
        .toFile(path.join(outputDir, `${frameName}-${width}.avif`));
      await sharp(source)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 72, effort: 4 })
        .toFile(path.join(outputDir, `${frameName}-${width}.webp`));
      frame.avif.push({ src: avif, width });
      frame.webp.push({ src: webp, width });
    }

    frames.push(frame);
    console.log(`Encoded ${frameName} (${frame.width}×${frame.height})`);
  }

  const manifest = { version: 1, poster: frames[0].src, frames };
  await writeFile(path.join(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\nWrote ${frames.length} frames and the scroll-sequence manifest.`);
} finally {
  await rm(temporaryDir, { recursive: true, force: true });
}
