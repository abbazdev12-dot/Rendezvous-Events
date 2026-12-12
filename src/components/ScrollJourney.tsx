import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  IMAGES,
  JOURNEY_IMAGES,
  JOURNEY_SEQUENCE_MANIFEST,
  type ImageAsset,
  type SequenceFrame,
} from '../content/images';
import { prefersDataSaver, prefersReducedMotion } from '../intro/gating';
import { EASE } from '../lib/motion';
import { useCinematicScroll } from '../hooks/useCinematicScroll';
import EditorialImage from './EditorialImage';

function validFrame(value: unknown): value is SequenceFrame {
  if (typeof value !== 'object' || value === null) return false;
  const frame = value as Partial<SequenceFrame>;
  const validSources = (sources: unknown) =>
    Array.isArray(sources) &&
    sources.every(
      (source) =>
        typeof source === 'object' &&
        source !== null &&
        typeof (source as { src?: unknown }).src === 'string' &&
        typeof (source as { width?: unknown }).width === 'number',
    );

  return (
    typeof frame.src === 'string' &&
    typeof frame.width === 'number' &&
    typeof frame.height === 'number' &&
    validSources(frame.avif) &&
    validSources(frame.webp)
  );
}

function frameFromImage(asset: ImageAsset): SequenceFrame {
  return {
    src: asset.src,
    width: asset.width,
    height: asset.height,
    avif: asset.avif,
    webp: asset.webp,
  };
}

function bestSources(sources: SequenceFrame['avif'], targetWidth: number): string[] {
  return [...sources]
    .sort((left, right) => left.width - right.width)
    .slice()
    .sort((left, right) => {
      const leftDistance = left.width >= targetWidth ? left.width - targetWidth : 10000 + targetWidth - left.width;
      const rightDistance = right.width >= targetWidth ? right.width - targetWidth : 10000 + targetWidth - right.width;
      return leftDistance - rightDistance;
    })
    .map(({ src }) => src);
}

function loadFrame(frame: SequenceFrame, targetWidth: number): Promise<HTMLImageElement> {
  const candidates = [
    ...bestSources(frame.avif, targetWidth),
    ...bestSources(frame.webp, targetWidth),
    frame.src,
  ];

  return new Promise((resolve, reject) => {
    const image = new Image();
    let index = 0;
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.onload = () => resolve(image);
    image.onerror = () => {
      const next = candidates[index++];
      if (!next) {
        reject(new Error(`Unable to load scroll-sequence frame: ${frame.src}`));
        return;
      }
      image.src = next;
    };
    image.src = candidates[index++];
  });
}

export default function ScrollJourney() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useCinematicScroll(true);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;

    if (prefersReducedMotion() || prefersDataSaver()) {
      section.classList.add('is-static');
      return () => section.classList.remove('is-static');
    }

    const renderCanvas: HTMLCanvasElement = canvas;
    const context = renderCanvas.getContext('2d', { alpha: false });
    if (!context) {
      if (import.meta.env.DEV) console.error('[Rendezvous] 2D scroll-sequence canvas is unavailable.');
      return;
    }
    const renderContext: CanvasRenderingContext2D = context;

    gsap.registerPlugin(ScrollTrigger);

    let frames: readonly SequenceFrame[] = JOURNEY_IMAGES.map(frameFromImage);
    const cache = new Map<number, Promise<HTMLImageElement>>();
    const controller = new AbortController();
    let lastProgress = 0;
    let drawGeneration = 0;

    const targetWidth = () =>
      Math.min(1280, Math.ceil(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.25)));

    const resizeCanvas = () => {
      const rect = renderCanvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
      renderCanvas.width = Math.max(1, Math.round(rect.width * ratio));
      renderCanvas.height = Math.max(1, Math.round(rect.height * ratio));
      renderContext.imageSmoothingEnabled = true;
      renderContext.imageSmoothingQuality = 'high';
      drawAt(lastProgress);
    };

    const getFrame = (index: number) => {
      let promise = cache.get(index);
      if (!promise) {
        promise = loadFrame(frames[index], targetWidth());
        cache.set(index, promise);
        while (cache.size > 4) {
          const oldest = cache.keys().next().value;
          if (oldest === undefined || oldest === index) break;
          cache.delete(oldest);
        }
      }
      return promise;
    };

    const paint = (image: HTMLImageElement, alpha = 1) => {
      const scale = Math.max(
        renderCanvas.width / image.naturalWidth,
        renderCanvas.height / image.naturalHeight,
      );
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      renderContext.globalAlpha = alpha;
      renderContext.drawImage(
        image,
        (renderCanvas.width - width) / 2,
        (renderCanvas.height - height) / 2,
        width,
        height,
      );
    };

    function drawAt(progress: number) {
      lastProgress = progress;
      if (!frames.length) return;
      const generation = ++drawGeneration;
      const position = Math.max(0, Math.min(1, progress)) * (frames.length - 1);
      const fromIndex = Math.floor(position);
      const toIndex = Math.min(frames.length - 1, fromIndex + 1);
      const blend = position - fromIndex;

      Promise.all([getFrame(fromIndex), getFrame(toIndex)])
        .then(([from, to]) => {
          if (generation !== drawGeneration) return;
          renderContext.globalAlpha = 1;
          renderContext.fillStyle = '#1B040C';
          renderContext.fillRect(0, 0, renderCanvas.width, renderCanvas.height);
          paint(from);
          if (toIndex !== fromIndex && blend > 0) paint(to, blend);
          if (progress > 0.94) {
            renderContext.globalAlpha = Math.min(1, (progress - 0.94) / 0.06);
            renderContext.fillStyle = '#FBF6EC';
            renderContext.fillRect(0, 0, renderCanvas.width, renderCanvas.height);
          }
          renderContext.globalAlpha = 1;
          renderCanvas.classList.add('is-ready');
        })
        .catch((error: unknown) => {
          if (import.meta.env.DEV) {
            console.error('[Rendezvous] Scroll-sequence frame failed to load.', error);
          }
        });
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        fetch(JOURNEY_SEQUENCE_MANIFEST, { signal: controller.signal })
          .then((response) => {
            if (!response.ok) throw new Error(`Sequence manifest request failed (${response.status}).`);
            return response.json() as Promise<unknown>;
          })
          .then((value) => {
            if (
              typeof value !== 'object' ||
              value === null ||
              !('frames' in value) ||
              !Array.isArray(value.frames) ||
              !value.frames.every(validFrame)
            ) {
              throw new Error('Sequence manifest has an invalid frame list.');
            }
            if (value.frames.length >= 2) {
              frames = value.frames;
              cache.clear();
              drawAt(lastProgress);
            }
          })
          .catch((error: unknown) => {
            if (!controller.signal.aborted && import.meta.env.DEV) {
              console.error('[Rendezvous] Using the built-in scroll-sequence placeholder.', error);
            }
          });
      },
      { rootMargin: '900px 0px' },
    );
    observer.observe(section);

    const playhead = { progress: 0 };
    const tween = gsap.to(playhead, {
      progress: 1,
      ease: EASE.none,
      onUpdate: () => drawAt(playhead.progress),
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 1.1,
        invalidateOnRefresh: true,
      },
    });

    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh, { once: true });
    window.addEventListener('resize', resizeCanvas, { passive: true });
    document.fonts?.ready.then(refresh);
    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);
    resizeCanvas();
    drawAt(0);

    return () => {
      window.removeEventListener('load', refresh);
      window.removeEventListener('resize', resizeCanvas);
      resizeObserver.disconnect();
      observer.disconnect();
      controller.abort();
      tween.scrollTrigger?.kill();
      tween.kill();
      drawGeneration += 1;
      cache.clear();
    };
  }, []);

  const staticSequence = prefersReducedMotion() || prefersDataSaver();

  return (
    <section
      className={staticSequence ? 'scroll-journey is-static' : 'scroll-journey'}
      ref={sectionRef}
      aria-hidden="true"
    >
      <div className="scroll-journey-pin">
        <div className="scroll-journey-poster">
          <EditorialImage asset={IMAGES.hero} loading="eager" />
        </div>
        <canvas className="scroll-journey-canvas" ref={canvasRef} />
        <span className="scroll-journey-grain" />
      </div>
    </section>
  );
}
