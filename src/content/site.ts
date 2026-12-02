/* ==========================================================================
   Site content the client can edit in one place.
   ========================================================================== */

/**
 * Count-up strip under "Why Rendezvous".
 * Edit the numbers here — the strip reads them on mount.
 */
export const STATS: { label: string; value: number; suffix?: string }[] = [
  { label: 'Events delivered', value: 180, suffix: '+' },
  { label: 'Years of practice', value: 8 },
  { label: 'Vendors in network', value: 60, suffix: '+' },
];

/**
 * Social links in the footer. Replace the href values with the real profiles.
 * Set `href` to an empty string to hide that icon.
 */
export const SOCIALS: { label: string; href: string; icon: 'instagram' | 'facebook' | 'whatsapp' }[] =
  [
    { label: 'Instagram', href: 'https://www.instagram.com/', icon: 'instagram' },
    { label: 'Facebook', href: 'https://www.facebook.com/', icon: 'facebook' },
    { label: 'WhatsApp', href: 'https://wa.me/917356834138', icon: 'whatsapp' },
  ];
