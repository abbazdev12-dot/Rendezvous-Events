import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { DUR, EASE } from '../lib/motion';
import { getLenis, onSmoothScroll } from './useSmoothScroll';
import { prefersReducedMotion } from '../intro/gating';

type Split = { element: HTMLElement; original: string };

/** Wraps every word so each one can slide up out of its own mask. */
function splitWords(element: HTMLElement): HTMLElement[] {
  const text = element.textContent ?? '';
  if (!text.trim()) return [];

  element.textContent = '';
  const inners: HTMLElement[] = [];

  text.split(/(\s+)/).forEach((chunk) => {
    if (!chunk.trim()) {
      element.appendChild(document.createTextNode(' '));
      return;
    }
    const outer = document.createElement('span');
    outer.className = 'split-word';
    const inner = document.createElement('span');
    inner.className = 'split-inner';
    inner.textContent = chunk;
    outer.appendChild(inner);
    element.appendChild(outer);
    inners.push(inner);
  });

  return inners;
}

/**
 * The cinematic layer.
 *
 * Scroll drives motion only: copy, palette and fonts are untouched. Everything
 * here is created once; reduced-motion users keep the same opaque page surfaces
 * without scroll-linked animation.
 *
 * This is a layout effect, not a passive one: the split headings are created
 * before the browser paints the committed DOM, so a headline can never appear
 * unmasked for a frame and then jump into its reveal.
 */
export function useCinematicScroll(enabled: boolean) {
  useLayoutEffect(() => {
    if (!enabled) return;

    const root = document.documentElement;
    root.classList.add('cinematic');
    if (prefersReducedMotion()) {
      return () => root.classList.remove('cinematic');
    }

    gsap.registerPlugin(ScrollTrigger);

    const lenis = getLenis();
    lenis?.on('scroll', ScrollTrigger.update);
    const onRefresh = () => lenis?.resize();
    ScrollTrigger.addEventListener('refresh', onRefresh);

    const triggers: ScrollTrigger[] = [];
    const splits: Split[] = [];
    const keep = (tween: gsap.core.Tween) => {
      if (tween.scrollTrigger) triggers.push(tween.scrollTrigger);
      return tween;
    };

    /* ------------------------------------------------- headlines, word masks */
    // An observer, not ScrollTrigger: a heading inside a pinned section never
    // changes scroll position, so its trigger would never fire.
    const splitObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const words = entry.target.querySelectorAll<HTMLElement>('.split-inner');
          // fromTo, so the explicit start beats the CSS mask in every browser.
          gsap.fromTo(
            words,
            { yPercent: 112 },
            {
              yPercent: 0,
              duration: DUR.slow,
              ease: EASE.out,
              stagger: 0.05,
              overwrite: true,
            },
          );
          splitObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -6% 0px' },
    );

    document.querySelectorAll<HTMLElement>('[data-split]').forEach((element) => {
      if (element.dataset.splitReady === 'true') return;
      const original = element.textContent ?? '';
      const words = splitWords(element);
      element.dataset.splitReady = 'true';
      splits.push({ element, original });
      if (!words.length) return;
      // The masked rest state lives in CSS (`.split-inner`), so the words are
      // already hidden the moment they exist — no flash, no gsap.set needed.
      splitObserver.observe(element);
    });

    /* --------------------------------------------------------- image parallax */
    document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((element) => {
      const image = element.querySelector('img');
      if (!image) return;
      keep(
        gsap.fromTo(
          image,
          { yPercent: -6, scale: 1.1 },
          {
            yPercent: 6,
            scale: 1.1,
            ease: EASE.none,
            scrollTrigger: {
              trigger: element,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.6,
            },
          },
        ),
      );
    });

    /* ----------------------------------------------- story image mask reveal */
    const storyImage = document.querySelector<HTMLElement>('.about-media img');
    const storyFigure = document.querySelector<HTMLElement>('.about-media');
    if (storyImage && storyFigure) {
      keep(
        gsap.fromTo(
          storyImage,
          { clipPath: 'inset(0 100% 0 0)' },
          {
            clipPath: 'inset(0 0% 0 0)',
            ease: EASE.none,
            scrollTrigger: {
              trigger: storyFigure,
              start: 'top 76%',
              end: 'top 24%',
              scrub: 0.8,
            },
          },
        ),
      );
    }

    /* -------------------------------------------------------- hero hand-off */
    const heroMedia = document.querySelector<HTMLElement>('.hero-media');
    if (heroMedia) {
      keep(
        gsap.to(heroMedia, {
          opacity: 0.08,
          ease: EASE.none,
          scrollTrigger: {
            trigger: '.hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 0.5,
          },
        }),
      );
    }

    /* --------------------------------------- pinned, horizontal service rail */
    const pinSection = document.querySelector<HTMLElement>('.services-pin');
    const track = pinSection?.querySelector<HTMLElement>('.cards');
    let pinTween: gsap.core.Tween | null = null;
    let pinTrigger: ScrollTrigger | null = null;
    let pinned = false;
    // ScrollTrigger writes inline height/max-height/width/padding while pinned.
    // Keeping the frame's own style lets a teardown put it back exactly.
    let savedStyle: string | null = null;

    const teardownPin = () => {
      pinTrigger?.kill(true);
      pinTween?.kill();
      pinTrigger = null;
      pinTween = null;
      pinned = false;
      pinSection?.classList.remove('is-pinned');
      if (pinSection && savedStyle !== null) {
        pinSection.style.cssText = savedStyle;
        savedStyle = null;
      }
      if (track) gsap.set(track, { clearProps: 'transform' });
    };

    /**
     * A pinned frame is only safe when its content genuinely fits one screen.
     * The measurement has to happen in the pinned layout — a horizontal rail is
     * shorter than the same three cards stacked in a grid — so the class is
     * applied for one read and rolled back unless it fits.
     */
    const contentHeightWhenPinned = () => {
      if (!pinSection) return Infinity;
      const wasPinned = pinSection.classList.contains('is-pinned');
      if (!wasPinned) pinSection.classList.add('is-pinned');
      // The frame itself is 100svh tall (and ScrollTrigger pins it with an
      // explicit height), so scrollHeight would report the frame, not the
      // content. Sum the real children instead, plus the frame's padding.
      const box = getComputedStyle(pinSection);
      const padding = parseFloat(box.paddingTop) + parseFloat(box.paddingBottom);
      const needed =
        Array.from(pinSection.children).reduce(
          (sum, child) => sum + child.getBoundingClientRect().height,
          0,
        ) + padding;
      if (!wasPinned) pinSection.classList.remove('is-pinned');
      return needed;
    };

    const pinFits = () => {
      if (!pinSection) return false;
      if (!window.matchMedia('(min-width: 881px)').matches) return false;
      return contentHeightWhenPinned() <= window.innerHeight - 8;
    };

    const buildPin = () => {
      if (!pinSection || !track) return;

      if (pinned) {
        if (pinFits()) return;
        // The window got shorter (or the copy taller): fall back to the plain
        // grid rather than leaving the bottom of the frame unreachable.
        teardownPin();
        ScrollTrigger.refresh();
        return;
      }

      if (!pinFits()) return;

      savedStyle = pinSection.style.cssText;
      pinSection.classList.add('is-pinned');
      pinned = true;

      const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 40);

      pinTween = gsap.to(track, {
        x: () => -distance(),
        ease: EASE.none,
        scrollTrigger: {
          trigger: pinSection,
          start: 'top top',
          // A fixed hold keeps the pin spacer stable while images settle, so
          // the page never jumps under the visitor mid-scroll.
          end: () => `+=${Math.round(window.innerHeight * 1.05)}`,
          pin: true,
          scrub: 0.7,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
      pinTrigger = pinTween.scrollTrigger ?? null;
      ScrollTrigger.refresh();
    };

    buildPin();

    /* -------------------------------------------------- scroll velocity skew */
    const velocityTargets = Array.from(
      document.querySelectorAll<HTMLElement>('[data-velocity]'),
    );
    const setters = velocityTargets.map((element) =>
      gsap.quickTo(element, 'skewY', { duration: 0.55, ease: EASE.out }),
    );

    const stopScroll = onSmoothScroll(({ velocity }) => {
      const skew = gsap.utils.clamp(-2.2, 2.2, velocity * 0.045);
      setters.forEach((set) => set(skew));
      ScrollTrigger.update();
    });

    /* ---------------------------------------------------------- late refresh */
    let cancelled = false;
    const refresh = () => {
      if (!cancelled) ScrollTrigger.refresh();
    };

    // Fonts and late images change heights; the pin decision and its distances
    // must be made again once the real type is on screen. `load` alone is not
    // enough: it may already have fired before this effect ran.
    const afterAssets = () => {
      if (cancelled) return;
      buildPin();
      refresh();
    };
    document.fonts?.ready.then(afterAssets).catch((error: unknown) => {
      if (import.meta.env.DEV) console.error('[Rendezvous] Font-ready refresh failed.', error);
    });
    if (document.readyState === 'complete') requestAnimationFrame(afterAssets);
    window.addEventListener('load', afterAssets, { once: true });
    const images = Array.from(document.images).filter((image) => !image.complete);
    const onImageError = (event: Event) => {
      const image = event.currentTarget;
      if (image instanceof HTMLImageElement && import.meta.env.DEV) {
        console.error(`[Rendezvous] Image failed to load: ${image.currentSrc || image.src}`);
      }
    };
    images.forEach((image) => {
      image.addEventListener('load', afterAssets, { once: true });
      image.addEventListener('error', onImageError, { once: true });
    });

    // A breakpoint crossing is not a debounced resize: react to it immediately,
    // so the pinned frame and its spacer never linger on a phone-sized window.
    const wide = window.matchMedia('(min-width: 881px)');
    const onBreakpoint = () => {
      if (cancelled) return;
      buildPin();
      refresh();
    };
    wide.addEventListener('change', onBreakpoint);

    /* ------------------------------------- rebuild after resize / rotation */
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (cancelled) return;
        buildPin();
        refresh();
      }, 220);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    const refreshFrame = requestAnimationFrame(refresh);

    return () => {
      cancelled = true;
      cancelAnimationFrame(refreshFrame);
      window.clearTimeout(resizeTimer);
      stopScroll();
      window.removeEventListener('load', afterAssets);
      images.forEach((image) => {
        image.removeEventListener('load', afterAssets);
        image.removeEventListener('error', onImageError);
      });
      wide.removeEventListener('change', onBreakpoint);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      teardownPin();
      triggers.forEach((trigger) => trigger.kill());
      splitObserver.disconnect();
      lenis?.off('scroll', ScrollTrigger.update);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      setters.forEach((set) => set(0));
      cleanupRoot(root, splits);
    };
  }, [enabled]);
}

/** Removes the cinematic class, the split markup and any leftover transforms. */
function cleanupRoot(root: HTMLElement, splits: Split[]) {
  root.classList.remove('cinematic');
  splits.forEach(({ element, original }) => {
    element.textContent = original;
    delete element.dataset.splitReady;
  });
}
