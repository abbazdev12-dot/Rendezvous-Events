import EditorialImage from './EditorialImage';
import { IMAGES } from '../content/images';

const SERVICES = [
  {
    image: 'corporate',
    title: 'Corporate & Brand Experiences',
    body: 'Conferences, product launches, annual galas and executive retreats built to elevate your brand and engage your audience.',
    tags: ['Conferences', 'Product launches', 'Annual galas', 'Retreats'],
  },
  {
    image: 'wedding',
    title: 'Weddings & Milestone Celebrations',
    body: 'Bespoke weddings, anniversaries and private parties tailored to reflect your personal story and style.',
    tags: ['Weddings', 'Anniversaries', 'Private parties'],
  },
  {
    image: 'production',
    title: 'End-to-End Event Production',
    body: 'Stage and lighting design, audiovisual management, decor styling and seamless day-of coordination.',
    tags: ['Stage & lighting', 'Audiovisual', 'Decor styling', 'Day-of coordination'],
  },
] as const;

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
                  <EditorialImage asset={IMAGES.services[service.image]} />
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
