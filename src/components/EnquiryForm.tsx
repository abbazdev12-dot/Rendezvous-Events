import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  clearDraft,
  createReference,
  loadDraft,
  looksAutomated,
  saveDraft,
  track,
  validateEmail,
  validateEventDate,
  validateName,
  validatePhone,
  type FieldErrors,
} from '../lib/form';
import { CONTACT } from '../content/contact';

const WHATSAPP = CONTACT.whatsapp;
const EMAIL = CONTACT.email;
const DRAFT_KEY = 'rendezvous:enquiry:draft';

const EVENT_TYPES = [
  'Wedding',
  'Engagement',
  'Birthday',
  'Anniversary',
  'House function',
  'Reunion',
  'Corporate or brand experience',
  'Product launch',
  'Private party',
  'Something else',
];

const GUEST_RANGES = ['Below 50', '50–100', '100–300', '300–500', 'Above 500'];

const BUDGETS = [
  'Below ₹25,000',
  '₹25,000 – ₹50,000',
  '₹50,000 – ₹1,00,000',
  '₹1,00,000 – ₹3,00,000',
  'Above ₹3,00,000',
  'Flexible / Need suggestions',
];

const SERVICES = [
  'Complete event management',
  'Venue arrangement',
  'Decoration and stage setup',
  'Catering and food',
  'Photography and videography',
  'Sound and lighting',
  'Entertainment and artists',
  'Guest transportation',
  'Spa and couple services',
  'Wedding coordination',
  'Other requirements',
];

const FIELD_LABELS: Record<string, string> = {
  name: 'Full name',
  phone: 'Contact number',
  email: 'Email address',
  eventType: 'Type of event',
};

function prettyDate(value: string) {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

function toLocalDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildEnquiryMessage(form: HTMLFormElement, reference: string) {
  const data = new FormData(form);
  const get = (key: string) => {
    const value = data.get(key);
    return value && String(value).trim() ? String(value).trim() : '—';
  };
  const services = data.getAll('services').map(String);
  const dateValue = get('eventDate');
  const date = dateValue === '—' ? '' : prettyDate(dateValue);

  return [
    'New event enquiry — Rendezvous Events',
    `Reference: ${reference}`,
    '',
    'Personal details',
    `Name: ${get('name')}`,
    `Phone: ${get('phone')}`,
    `Email: ${get('email')}`,
    '',
    'Event details',
    `Type of event: ${get('eventType')}`,
    `Preferred date: ${date || 'To be confirmed'}`,
    `Location / venue: ${get('location')}`,
    `Expected guests: ${get('guests')}`,
    '',
    'Budget & requirements',
    `Estimated budget: ${get('budget')}`,
    ...(services.length
      ? ['Services required:', ...services.map((service) => `• ${service}`)]
      : ['Services required: —']),
    '',
    'Additional requirements:',
    get('requirements'),
  ].join('\n');
}

export default function EnquiryForm() {
  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reference, setReference] = useState('');
  const [copied, setCopied] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(Date.now());
  const copyResetTimer = useRef<number | null>(null);

  // A half-finished enquiry survives a reload, a call or a lost tab.
  useEffect(() => {
    const form = formRef.current;
    const draft = loadDraft(DRAFT_KEY);
    if (!form || !draft) return;

    let restored = false;
    for (const [name, values] of Object.entries(draft)) {
      const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        `[name="${name}"]`,
      );
      fields.forEach((field) => {
        if (field instanceof HTMLInputElement && (field.type === 'radio' || field.type === 'checkbox')) {
          field.checked = values.includes(field.value);
          restored = restored || field.checked;
          return;
        }
        field.value = values[0] ?? '';
        restored = restored || Boolean(values[0]);
      });
    }

    if (restored) setStatus('We kept what you had already written — carry on where you left off.');
  }, []);

  useEffect(() => {
    return () => {
      if (copyResetTimer.current !== null) {
        window.clearTimeout(copyResetTimer.current);
      }
    };
  }, []);

  function fieldError(name: string, value: string) {
    switch (name) {
      case 'name':
        return validateName(value);
      case 'phone':
        return validatePhone(value);
      case 'email':
        return validateEmail(value);
      case 'eventDate':
        return validateEventDate(value);
      case 'eventType':
        return value.trim() ? '' : 'Please choose the type of event.';
      default:
        return '';
    }
  }

  function validateForm() {
    const found: FieldErrors = {};
    const form = formRef.current;
    if (!form) return found;

    form
      .querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')
      .forEach((field) => {
        if (!field.name || field.type === 'radio' || field.type === 'checkbox') return;
        const message = fieldError(field.name, field.value);
        if (message) found[field.name] = message;
      });

    return found;
  }

  function showValidationErrors(found: FieldErrors) {
    setErrors(found);
    const first = Object.keys(found)[0];
    if (!first) return false;
    setStatus(`${FIELD_LABELS[first] ?? 'A required field'} needs your attention.`);
    requestAnimationFrame(() => focusField(first));
    return true;
  }

  function focusField(name: string) {
    const form = formRef.current;
    if (!form) return;
    form.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (showValidationErrors(validateForm())) return;
    setErrors({});

    // Honeypot or an implausibly fast fill: accept the shape of the form, but
    // never open a WhatsApp tab for it.
    if (looksAutomated(honeypotRef.current?.value ?? '', startedAt.current)) {
      setStatus('Thank you — your enquiry has been recorded.');
      return;
    }

    const nextReference = reference || createReference();
    const message = buildEnquiryMessage(form, nextReference);

    window.open(
      `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`,
      '_blank',
      'noopener,noreferrer',
    );

    setReference(nextReference);
    setCopied(false);
    clearDraft(DRAFT_KEY);
    const data = new FormData(form);
    track('enquiry_submit', {
      reference: nextReference,
      eventType: String(data.get('eventType') ?? ''),
      guests: String(data.get('guests') ?? ''),
      budget: String(data.get('budget') ?? ''),
      services: data.getAll('services').length,
      whatsappRequested: true,
    });

    setStatus(
      `WhatsApp launch requested. Please press send there to reach us. Reference: ${nextReference}`,
    );
  }

  async function copyEnquiryDetails() {
    const form = formRef.current;
    if (!form || showValidationErrors(validateForm())) return;

    const nextReference = reference || createReference();
    try {
      await navigator.clipboard.writeText(buildEnquiryMessage(form, nextReference));
      setReference(nextReference);
      setCopied(true);
      setStatus('Enquiry details copied. They have not been sent to Rendezvous.');
      track('enquiry_copy', { reference: nextReference });
      if (copyResetTimer.current !== null) {
        window.clearTimeout(copyResetTimer.current);
      }
      copyResetTimer.current = window.setTimeout(() => {
        setCopied(false);
        copyResetTimer.current = null;
      }, 2400);
    } catch (error) {
      setCopied(false);
      setStatus('Could not copy the enquiry. Please use the WhatsApp button or email us instead.');
      if (import.meta.env.DEV) console.error('[Rendezvous] Enquiry copy failed.', error);
    }
  }

  function persist() {
    if (formRef.current) saveDraft(DRAFT_KEY, formRef.current);
  }

  return (
    <div className="enquiry reveal">
      <div className="enquiry-head">
        <h3>Let’s plan your event</h3>
        <p className="sub">
          Weddings, engagements, birthdays, house functions and corporate experiences across Kerala.
        </p>
      </div>

      <form
        id="enquiry-form"
        className="form"
        noValidate
        onSubmit={handleSubmit}
        onInput={persist}
        onChange={persist}
        ref={formRef}
      >
        {/* Bot bait: off-screen, unfocusable, never announced. */}
        <div className="hp" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            ref={honeypotRef}
          />
        </div>

        <div className="form-part">
          <h4 className="form-part-title">01 · Personal information</h4>
          <div className="form-grid">
            <div className={errors.name ? 'field has-error' : 'field'}>
              <label htmlFor="name">Full name *</label>
              <input
                type="text"
                id="name"
                name="name"
                autoComplete="name"
                maxLength={80}
                required
                placeholder="Enter your name"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? 'name-error' : undefined}
              />
              {errors.name && (
                <p className="field-error" id="name-error">
                  {errors.name}
                </p>
              )}
            </div>
            <div className={errors.phone ? 'field has-error' : 'field'}>
              <label htmlFor="phone">Contact number *</label>
              <input
                type="tel"
                id="phone"
                name="phone"
                autoComplete="tel"
                inputMode="tel"
                maxLength={20}
                required
                placeholder="+91"
                aria-invalid={errors.phone ? true : undefined}
                aria-describedby={errors.phone ? 'phone-error' : undefined}
              />
              {errors.phone && (
                <p className="field-error" id="phone-error">
                  {errors.phone}
                </p>
              )}
            </div>
            <div className={errors.email ? 'field full has-error' : 'field full'}>
              <label htmlFor="email">Email address</label>
              <input
                type="email"
                id="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                maxLength={120}
                placeholder="Your email address"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? 'email-error' : undefined}
              />
              {errors.email && (
                <p className="field-error" id="email-error">
                  {errors.email}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="form-part">
          <h4 className="form-part-title">02 · The event</h4>
          <div className="form-grid">
            <div className={errors.eventType ? 'field has-error' : 'field'}>
              <label htmlFor="eventType">Type of event *</label>
              <select
                id="eventType"
                name="eventType"
                required
                defaultValue=""
                aria-invalid={errors.eventType ? true : undefined}
                aria-describedby={errors.eventType ? 'eventType-error' : undefined}
              >
                <option value="" disabled>
                  Please choose
                </option>
                {EVENT_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
              {errors.eventType && (
                <p className="field-error" id="eventType-error">
                  {errors.eventType}
                </p>
              )}
            </div>
            <div className="field">
              <label htmlFor="eventDate">Preferred event date</label>
              <input type="date" id="eventDate" name="eventDate" min={toLocalDateInputValue()} />
            </div>
            <div className="field full">
              <label htmlFor="location">Event location / venue</label>
              <input type="text" id="location" name="location" placeholder="City, area or venue" />
            </div>
          </div>

          <fieldset className="choice-group">
            <legend>Expected number of guests</legend>
            <div className="choices">
              {GUEST_RANGES.map((range) => (
                <label className="choice" key={range}>
                  <input type="radio" name="guests" value={range} />
                  <span>{range}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="form-part">
          <h4 className="form-part-title">03 · Budget &amp; requirements</h4>

          <fieldset className="choice-group">
            <legend>Estimated budget (optional)</legend>
            <div className="choices">
              {BUDGETS.map((budget) => (
                <label className="choice" key={budget}>
                  <input type="radio" name="budget" value={budget} />
                  <span>{budget}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="choice-group">
            <legend>Services required (select all that apply)</legend>
            <div className="choices">
              {SERVICES.map((service) => (
                <label className="choice" key={service}>
                  <input type="checkbox" name="services" value={service} />
                  <span>{service}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label htmlFor="requirements">Additional requirements</label>
            <textarea
              id="requirements"
              name="requirements"
              maxLength={1200}
              placeholder="Tell us about your theme, preferences or special requirements…"
            />
          </div>
        </div>

        <div className="form-actions">
          <button className="btn btn-gold" type="submit">
            Send enquiry via WhatsApp
          </button>
          <button className="btn btn-outline" type="button" onClick={copyEnquiryDetails}>
            {copied ? 'Copied enquiry details' : 'Copy enquiry details'}
          </button>
        </div>

        <p className="form-copy-note">Copying details does not send your enquiry.</p>
        <p className="form-note">
          Prefer email? Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
        </p>
        {reference && (
          <div className="form-reference">
            <span>
              Reference <strong>{reference}</strong>
            </span>
          </div>
        )}
        <p className="form-status" role="status" aria-live="polite">
          {status}
        </p>
      </form>
    </div>
  );
}
