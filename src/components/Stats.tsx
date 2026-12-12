import { useEffect, useRef, useState } from 'react';
import { STATS } from '../content/site';
import { prefersReducedMotion } from '../intro/gating';

/** Count-up strip. Numbers come from `STATS` in src/content/site.ts. */
export default function Stats() {
  const root = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<number[]>(() => STATS.map(() => 0));

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      setCounts(STATS.map((stat) => stat.value));
      return;
    }

    let frame = 0;
    let started = false;
    let observer: IntersectionObserver | null = null;

    const run = () => {
      const start = performance.now();
      const duration = 1500;

      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCounts(STATS.map((stat) => Math.round(stat.value * eased)));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };

      frame = requestAnimationFrame(tick);
    };

    observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || started) return;
        started = true;
        observer?.disconnect();
        run();
      },
      { threshold: 0.45 },
    );

    observer.observe(el);

    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="stats reveal" ref={root}>
      {STATS.map((stat, index) => (
        <div className="stat" key={stat.label}>
          <span className="stat-value">
            {counts[index].toLocaleString('en-IN')}
            {stat.suffix ?? ''}
          </span>
          <span className="stat-label">{stat.label}</span>
        </div>
      ))}
    </div>
  );
}
