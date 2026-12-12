type BrandProps = {
  href?: string;
  label?: string;
};

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
      <circle cx="22" cy="30" r="15.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="34" cy="30" r="15.5" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".55" />
      <path d="M28 5.5l3.4 5.6L28 16.7l-3.4-5.6z" fill="currentColor" />
    </svg>
  );
}

export default function Brand({ href = '#top', label = 'Rendezvous Events — home' }: BrandProps) {
  return (
    <a className="brand" href={href} aria-label={label}>
      <BrandMark />
      <span className="brand-type">
        <strong>Rendezvous</strong>
        <em>Events</em>
      </span>
    </a>
  );
}
