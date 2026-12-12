import { useCallback, useEffect, useState } from 'react';
import SiteHeader from './components/SiteHeader';
import LightCursor from './components/LightCursor';
import Hero from './components/Hero';
import ScrollJourney from './components/ScrollJourney';
import About from './components/About';
import Services from './components/Services';
import EventDesigner from './components/EventDesigner';
import Contact from './components/Contact';
import SiteFooter from './components/SiteFooter';
import StickyCta from './components/StickyCta';
import CinematicIntro, {
  INTRO_SEEN_KEY,
  resolveIntroMode,
  type IntroMode,
} from './components/intro/CinematicIntro';
import { useReveal } from './hooks/useReveal';
import { lockScroll, useSmoothScroll } from './hooks/useSmoothScroll';

export default function App() {
  const [mode, setMode] = useState<IntroMode>(() => resolveIntroMode());
  useReveal();
  useSmoothScroll();

  useEffect(() => {
    document.body.classList.toggle('intro-active', mode !== 'none');
    lockScroll(mode !== 'none');
    return () => document.body.classList.remove('intro-active');
  }, [mode]);

  // Coming back through the bfcache can restore a body that was locked when the
  // page was left. Never trust the snapshot: release it on every real restore.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      document.body.classList.remove('intro-active');
      document.body.classList.remove('nav-open');
      lockScroll(false);
    };

    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const finishIntro = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      /* storage unavailable — the intro simply plays again next time */
    }
    setMode('none');
  }, []);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Hero ready={mode === 'none'} />
        <ScrollJourney />
        <About />
        <Services />
        <EventDesigner />
        <Contact />
      </main>
      <SiteFooter />
      <StickyCta />
      <LightCursor />
      {mode !== 'none' && <CinematicIntro mode={mode} onDone={finishIntro} />}
    </>
  );
}
