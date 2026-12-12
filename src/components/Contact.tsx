import EnquiryForm from './EnquiryForm';
import { CONTACT } from '../content/contact';

export default function Contact() {
  return (
    <section className="section contact" id="contact">
      <div className="wrap contact-grid">
        <div className="contact-copy">
          <p className="eyebrow reveal">04 — Get in Touch</p>
          <h2 className="reveal" data-split>
            Let’s plan something worth remembering.
          </h2>
          <p className="contact-lead reveal">
            Tell us a little about your event. Share your details and we will reply with ideas,
            availability and a clear next step — usually within one working day.
          </p>

          <ul className="details reveal">
            <li>
              <svg
                className="ico"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6.6 3.5 9 8.1 6.9 9.9a11.5 11.5 0 0 0 7.2 7.2l1.8-2.1 4.6 2.4-.7 3a2 2 0 0 1-2 1.6C9.4 21.3 2.7 14.6 2 6.2a2 2 0 0 1 1.6-2z" />
              </svg>
              <div>
                <span className="k">Phone</span>
                <a href={`tel:${CONTACT.phoneHref}`}>{CONTACT.phoneDisplay}</a>
              </div>
            </li>
            <li>
              <svg
                className="ico"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5l1.6-5.1a8.4 8.4 0 1 1 15.9-3.8z" />
                <path d="M9.1 8.4c.2-.4.5-.4.8-.4.4 0 .5.1.7.6l.5 1.2c.1.2 0 .4-.1.6l-.5.5c.5 1 1.4 1.8 2.4 2.2l.5-.6c.2-.2.3-.2.6-.1l1.3.6c.3.2.5.3.4.7-.1.7-.8 1.2-1.5 1.3-1.4.1-3.6-1-4.8-2.3-1-1.1-1.7-2.8-1.5-3.8z" />
              </svg>
              <div>
                <span className="k">WhatsApp</span>
                <a href={`https://wa.me/${CONTACT.whatsapp}`} target="_blank" rel="noopener noreferrer">
                {CONTACT.whatsappDisplay}
                </a>
              </div>
            </li>
            <li>
              <svg
                className="ico"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2.5" y="5" width="19" height="14" rx="1.5" />
                <path d="m3 6.6 9 6.4 9-6.4" />
              </svg>
              <div>
                <span className="k">Email</span>
                <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
              </div>
            </li>
            <li>
              <svg
                className="ico"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <div>
                <span className="k">Service area</span>
                <span className="v">Ernakulam · All Kerala</span>
              </div>
            </li>
          </ul>
        </div>

        <EnquiryForm />
      </div>
    </section>
  );
}
