import { useEffect, useState } from 'react';

/** Mobile-only sticky enquiry CTA; steps aside once the contact section is on screen. */
export default function StickyCta() {
  const [visible, setVisible] = useState(true);
  const [pastHero, setPastHero] = useState(false);

  useEffect(() => {
    const hero = document.getElementById('top');
    const contact = document.getElementById('contact');

    const observers: IntersectionObserver[] = [];

    if (hero) {
      const heroObserver = new IntersectionObserver(
        (entries) => setPastHero(!entries[0]?.isIntersecting),
        { rootMargin: '-30% 0px 0px 0px' },
      );
      heroObserver.observe(hero);
      observers.push(heroObserver);
    }

    if (contact) {
      const contactObserver = new IntersectionObserver(
        (entries) => setVisible(!entries[0]?.isIntersecting),
        { threshold: 0.08 },
      );
      contactObserver.observe(contact);
      observers.push(contactObserver);
    }

    return () => observers.forEach((observer) => observer.disconnect());
  }, []);

  const hidden = !pastHero || !visible;

  return (
    <div className={hidden ? 'sticky-cta is-hidden' : 'sticky-cta'} aria-hidden={hidden}>
      <a className="btn btn-gold" href="#contact" tabIndex={hidden ? -1 : undefined}>
        Plan your event
      </a>
    </div>
  );
}
