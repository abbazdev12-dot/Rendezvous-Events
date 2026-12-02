const SERVICES = [
  {
    base: '/assets/img/corporate',
    alt: 'Corporate conference stage with warm lighting and a seated audience',
    title: 'Corporate & Brand Experiences',
    body: 'Conferences, product launches, annual galas and executive retreats built to elevate your brand and engage your audience.',
    tags: ['Conferences', 'Product launches', 'Annual galas', 'Retreats'],
  },
  {
    base: '/assets/img/wedding',
    alt: 'Outdoor wedding reception with a draped canopy, fairy lights and warm golden hour light',
    title: 'Weddings & Milestone Celebrations',
    body: 'Bespoke weddings, anniversaries and private parties tailored to reflect your personal story and style.',
    tags: ['Weddings', 'Anniversaries', 'Private parties'],
  },
  {
    base: '/assets/img/production',
    alt: 'Stage lighting rig casting warm amber beams through atmospheric haze',
    title: 'End-to-End Event Production',
    body: 'Stage and lighting design, audiovisual management, decor styling and seamless day-of coordination.',
    tags: ['Stage & lighting', 'Audiovisual', 'Decor styling', 'Day-of coordination'],
  },
];

export default function Services() {
  return (
    <section className="section services" id="services">
      <div className="services-pin">
        <div className="wrap">
          <div className="services-head">
            <div className="section-head">
              <p className="eyebrow reveal">02 — What We Do</p>
              <h2 className="reveal" data-split>
                Three ways we bring your event to life.
              </h2>
            </div>
            <p className="section-note reveal">
              From the first concept conversation to the final guest leaving, one team holds every
              detail together.
            </p>
          </div>
        </div>

        <div className="services-rail">
          <div className="cards">
            {SERVICES.map((service) => (
              <article className="card reveal" key={service.title}>
                <div className="card-media">
                  <picture>
                    <source
                      type="image/avif"
                      srcSet={`${service.base}-600.avif 600w, ${service.base}-900.avif 900w, ${service.base}-1184.avif 1184w`}
                      sizes="(min-width: 1200px) 36rem, (min-width: 881px) 40vw, 88vw"
                    />
                    <source
                      type="image/webp"
                      srcSet={`${service.base}-600.webp 600w, ${service.base}-900.webp 900w, ${service.base}-1184.webp 1184w`}
                      sizes="(min-width: 1200px) 36rem, (min-width: 881px) 40vw, 88vw"
                    />
                    <img
                      src={`${service.base}.jpg`}
                      alt={service.alt}
                      width={1184}
                      height={880}
                      loading="lazy"
                      decoding="async"
                    />
                  </picture>
                </div>
                <div className="card-body">
                  <h3>{service.title}</h3>
                  <p>{service.body}</p>
                  <ul className="tags">
                    {service.tags.map((tag) => (
                      <li key={tag}>{tag}</li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
