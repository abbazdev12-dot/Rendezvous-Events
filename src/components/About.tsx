import Stats from './Stats';

const REASONS = [
  {
    num: '01',
    title: 'Tailored to you',
    body: 'We never use cookie-cutter templates. Every event is built from the ground up around your goals, aesthetic and budget.',
    icon: (
      <>
        <path d="M12 2.9 21.1 12 12 21.1 2.9 12z" />
        <path d="M12 7.4 16.6 12 12 16.6 7.4 12z" />
      </>
    ),
  },
  {
    num: '02',
    title: 'Calm, precision logistics',
    body: 'Behind every effortless event is a master schedule. We anticipate challenges before they happen, so your day runs like clockwork.',
    icon: (
      <>
        <circle cx="12" cy="12" r="8.6" />
        <path d="M12 7.1V12l3.3 2" />
        <path d="M4.4 4.6 2.8 6.2" />
        <path d="M19.6 4.6l1.6 1.6" />
      </>
    ),
  },
  {
    num: '03',
    title: 'Curated vendor network',
    body: 'Access trusted venues, caterers, entertainers and production teams, vetted for quality and reliability.',
    icon: (
      <>
        <circle cx="6" cy="6.4" r="2.3" />
        <circle cx="18" cy="8.2" r="2.3" />
        <circle cx="10.8" cy="18" r="2.3" />
        <path d="M8.2 7.2 15.7 7.8" />
        <path d="M7 8.6l2.9 7.2" />
        <path d="M16.7 10.3 12.4 16.2" />
      </>
    ),
  },
];

export default function About() {
  return (
    <section className="section about" id="about">
      <div className="wrap">
        <div className="about-grid">
          <figure className="about-media reveal" data-parallax>
            <picture>
              <source
                type="image/avif"
                srcSet="/assets/img/about-440.avif 440w, /assets/img/about-660.avif 660w, /assets/img/about-880.avif 880w"
                sizes="(min-width: 1001px) 500px, (min-width: 601px) 460px, 92vw"
              />
              <source
                type="image/webp"
                srcSet="/assets/img/about-440.webp 440w, /assets/img/about-660.webp 660w, /assets/img/about-880.webp 880w"
                sizes="(min-width: 1001px) 500px, (min-width: 601px) 460px, 92vw"
              />
              <img
                src="/assets/img/about.jpg"
                alt="Place cards and gold cutlery being arranged on an elegantly set banquet table"
                width={880}
                height={1184}
                loading="lazy"
                decoding="async"
              />
            </picture>
            <figcaption>The details that make it feel effortless</figcaption>
          </figure>

          <div className="about-copy">
            <p className="eyebrow reveal">01 — Our Story</p>
            <h2 className="reveal" data-split>
              Every gathering is an opportunity to create lasting connections.
            </h2>
            <p className="reveal">
              At Rendezvous Events, we believe that every gathering — whether a high-stakes
              corporate summit, an intimate celebration, or a grand milestone — is a chance to
              bring people closer. Founded on a passion for seamless logistics and inspired design,
              we bridge the gap between big-picture creativity and precision execution.
            </p>
            <p className="reveal">
              We know that planning an event can feel overwhelming. That is why we step in as your
              dedicated creative and operational partner — managing everything from venue scouting
              and vendor curation to production design and on-site management — so you can stay
              present and enjoy the moment alongside your guests.
            </p>
            <p className="signature reveal">
              Rendezvous Events <span>·</span> Crafting Moments with Love
            </p>
          </div>
        </div>

        <div className="why">
          {REASONS.map((reason) => (
            <article className="why-item reveal" key={reason.num}>
              <div className="why-head">
                <svg
                  className="why-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.15"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {reason.icon}
                </svg>
                <span className="num">{reason.num}</span>
              </div>
              <h3>{reason.title}</h3>
              <p>{reason.body}</p>
            </article>
          ))}
        </div>

        <Stats />
      </div>
    </section>
  );
}
