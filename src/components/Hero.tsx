import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { DUR, EASE } from '../lib/motion';
import { prefersReducedMotion } from '../intro/gating';

/**
 * Hero — Ken Burns backdrop plus a line-by-line headline reveal.
 * Motion only starts once the cinematic intro has handed the screen over.
 */
export default function Hero({ ready }: { ready: boolean }) {
  const root = useRef<HTMLElement>(null);
  const media = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    if (prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: EASE.out } });

      // The CSS rest state uses a percentage; pin the same value as a GSAP prop first.
      tl.set('.hero-line-inner', { yPercent: 110, y: 0 }, 0);

      tl.to('.hero-eyebrow', { opacity: 1, y: 0, duration: 0.8, ease: EASE.none }, 0)
        .to(
          '.hero-line-inner',
          { yPercent: 0, duration: DUR.hero, stagger: 0.13, ease: EASE.outStrong },
          0.1,
        )
        .to(
          '.hero-love',
          { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.4, ease: EASE.out },
          0.74,
        )
        .to('.hero-lead', { opacity: 1, y: 0, duration: 0.9 }, 1.05)
        .to('.hero-actions > *', { opacity: 1, y: 0, duration: 0.8, stagger: 0.08 }, 1.2)
        .to('.hero-foot', { opacity: 1, duration: 0.9 }, 1.45);
    }, root);

    return () => ctx.revert();
  }, [ready]);

  // A whisper of pointer parallax on top of the slow Ken Burns drift.
  useEffect(() => {
    const el = media.current;
    if (!el || prefersReducedMotion()) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const xTo = gsap.quickTo(el, 'x', { duration: 1.4, ease: EASE.out });
    const yTo = gsap.quickTo(el, 'y', { duration: 1.4, ease: EASE.out });

    const onMove = (event: PointerEvent) => {
      const x = event.clientX / window.innerWidth - 0.5;
      const y = event.clientY / window.innerHeight - 0.5;
      xTo(x * -18);
      yTo(y * -12);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  return (
    <section className="hero" id="top" ref={root}>
      <div className="hero-media" ref={media}>
        <picture>
          <source
            type="image/avif"
            srcSet="/assets/img/hero-720.avif 720w, /assets/img/hero-1100.avif 1100w, /assets/img/hero-1392.avif 1392w"
            sizes="100vw"
          />
          <source
            type="image/webp"
            srcSet="/assets/img/hero-720.webp 720w, /assets/img/hero-1100.webp 1100w, /assets/img/hero-1392.webp 1392w"
            sizes="100vw"
          />
          <img
            className="hero-shot"
            src="/assets/img/hero.jpg"
            alt="A candlelit banquet table dressed in ivory linen, burgundy florals and champagne gold"
            width={1392}
            height={752}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
      </div>

      <div className="wrap hero-inner">
        <p className="eyebrow hero-eyebrow">Event Management · Ernakulam, Kerala</p>

        <h1 className="hero-title" data-velocity>
          <span className="hero-line">
            <span className="hero-line-inner">Crafting moments</span>
          </span>
          <span className="hero-line">
            <span className="hero-line-inner">
              <span className="accent hero-love">with love.</span>
            </span>
          </span>
        </h1>

        <p className="lead hero-lead">
          Your dedicated creative and operational partner for corporate experiences, weddings and
          celebrations — designed with intention and delivered with precision.
        </p>

        <div className="hero-actions">
          <a className="btn btn-gold" href="#contact">
            Plan your event
          </a>
          <a className="btn btn-ghost" href="#services">
            Explore our services
          </a>
        </div>

        <div className="hero-foot">
          <span>Conferences · Weddings · Live Production</span>
          <span>Serving all of Kerala</span>
        </div>
      </div>
    </section>
  );
}
