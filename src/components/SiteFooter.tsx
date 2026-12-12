import Brand from './Brand';
import { SOCIALS } from '../content/site';
import { CONTACT } from '../content/contact';

const LINKS = [
  { href: '#about', label: 'About' },
  { href: '#services', label: 'Services' },
  { href: '#venue', label: 'The Hall' },
  { href: '#contact', label: 'Contact' },
];

const ICONS: Record<string, string> = {
  instagram:
    'M7.6 3h8.8A4.6 4.6 0 0 1 21 7.6v8.8A4.6 4.6 0 0 1 16.4 21H7.6A4.6 4.6 0 0 1 3 16.4V7.6A4.6 4.6 0 0 1 7.6 3Z M12 8.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6Z M17.1 6.9h.01',
  facebook: 'M14.6 21v-7.4h2.5l.4-3h-2.9V8.7c0-.9.2-1.4 1.5-1.4h1.5V4.6a20 20 0 0 0-2.2-.1c-2.2 0-3.7 1.3-3.7 3.8v2.3H9.2v3h2.5V21',
  whatsapp:
    'M21 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5l1.6-5.1a8.4 8.4 0 1 1 15.9-3.8z M9.1 8.4c.2-.4.5-.4.8-.4.4 0 .5.1.7.6l.5 1.2c.1.2 0 .4-.1.6l-.5.5c.5 1 1.4 1.8 2.4 2.2l.5-.6c.2-.2.3-.2.6-.1l1.3.6c.3.2.5.3.4.7-.1.7-.8 1.2-1.5 1.3-1.4.1-3.6-1-4.8-2.3-1-1.1-1.7-2.8-1.5-3.8z',
};

export default function SiteFooter() {
  const socials = SOCIALS.filter((social) => social.href);

  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-top">
          <div className="footer-brand">
            <Brand href="#top" label="Rendezvous Events — back to top" />
            <p className="footer-tag">Crafting moments with love, across Kerala.</p>

            {socials.length > 0 && (
              <ul className="socials" aria-label="Rendezvous Events on social media">
                {socials.map((social) => (
                  <li key={social.label}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d={ICONS[social.icon]} />
                      </svg>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <nav className="footer-nav" aria-label="Footer">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>

          <div className="footer-contact">
            <a href={`tel:${CONTACT.phoneHref}`}>{CONTACT.phoneDisplay}</a>
            <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
            <span>Ernakulam · All Kerala</span>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} Rendezvous Events. All rights reserved.</p>
          <p>Ernakulam · All Kerala</p>
        </div>
      </div>
    </footer>
  );
}
