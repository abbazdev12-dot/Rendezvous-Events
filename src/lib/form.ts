/**
 * Shared form plumbing: validation, reference codes, draft recovery, the
 * honeypot check and the analytics hook.
 *
 * The sites are static, so a submission still ends in WhatsApp (the channel the
 * studio actually answers on). Everything here exists to make that hand-off
 * trustworthy: no silent dead ends, no half-filled forms lost to a reload, and
 * a reference code the guest and the studio can both quote.
 */

export type FieldErrors = Record<string, string>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED = /^\+?[\d\s()-]+$/;

export function validateName(value: string): string {
  const name = value.trim();
  if (!name) return 'Please add your name.';
  if (name.length < 2) return 'That looks short — please use the name we should reply to.';
  return '';
}

export function validatePhone(value: string): string {
  const phone = value.trim();
  if (!phone) return 'Please add a number we can reach you on.';
  if (!PHONE_ALLOWED.test(phone)) return 'Use digits only, with an optional + country code.';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return 'That number looks too short.';
  if (digits.length > 15) return 'That number looks too long.';
  return '';
}

export function validateEmail(value: string): string {
  const email = value.trim();
  if (!email) return '';
  return EMAIL_PATTERN.test(email) ? '' : 'Please check the email address.';
}

export function validateEventDate(value: string): string {
  if (!value) return '';
  const selected = new Date(`${value}T00:00:00`);
  if (Number.isNaN(selected.getTime())) return 'Please choose a valid event date.';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return selected < today ? 'Please choose today or a future date.' : '';
}

/** `RV-2612-4F2A`: month-scoped, short enough to read down a phone line. */
export function createReference(now = new Date()): string {
  const year = String(now.getFullYear()).slice(2);
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const random = Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()
    .padEnd(4, '0');
  return `RV-${year}${month}-${random}`;
}

/**
 * One event, three places it can be read: a `dataLayer` push for tag managers,
 * a DOM event for anything already listening, and nothing that leaves the page
 * on its own. No personal data goes in the payload.
 */
export function track(event: string, detail: Record<string, string | number | boolean> = {}) {
  const payload = { event, ...detail };
  const target = window as Window & { dataLayer?: unknown[] };
  target.dataLayer = target.dataLayer || [];
  target.dataLayer.push(payload);
  window.dispatchEvent(new CustomEvent('rendezvous:analytics', { detail: payload }));
}

export function saveDraft(key: string, form: HTMLFormElement) {
  const data = new FormData(form);
  const out: Record<string, string[]> = {};
  for (const [name, value] of data.entries()) {
    if (name === 'website' || typeof value !== 'string') continue;
    (out[name] ||= []).push(value);
  }
  try {
    sessionStorage.setItem(key, JSON.stringify(out));
  } catch {
    /* Private mode or a full quota: a draft is a convenience, not a promise. */
  }
}

export function loadDraft(key: string): Record<string, string[]> | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const out: Record<string, string[]> = {};
    for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value)) out[name] = value.filter((entry): entry is string => typeof entry === 'string');
    }
    return out;
  } catch {
    return null;
  }
}

export function clearDraft(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Nothing to clean up. */
  }
}

/**
 * A form filled faster than a person could read it, or with the hidden field
 * touched, is a bot. Both conditions are cheap and catch the common case.
 */
export function looksAutomated(honeypot: string, startedAt: number, minimumMs = 1200): boolean {
  return honeypot.trim().length > 0 || Date.now() - startedAt < minimumMs;
}
