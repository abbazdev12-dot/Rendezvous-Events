import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  clearDraft,
  createReference,
  loadDraft,
  looksAutomated,
  saveDraft,
  track,
  validateEmail,
  validateName,
  validatePhone,
  type FieldErrors,
} from '../lib/form';

const WHATSAPP = '917356834138';
const EMAIL = 'rendezvousbyoltera@gmail.com';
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

const STEPS = ['About you', 'The event', 'Fine print'];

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

export default function EnquiryForm() {
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reference, setReference] = useState('');
  const [copied, setCopied] = useState(false);
  const parts = useRef<(HTMLDivElement | null)[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(Date.now());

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

  function fieldError(name: string, value: string) {
    switch (name) {
      case 'name':
        return validateName(value);
      case 'phone':
        return validatePhone(value);
      case 'email':
        return validateEmail(value);
      case 'eventType':
        return value.trim() ? '' : 'Please choose the type of event.';
      default:
        return '';
    }
  }

  /** Validate only the fields of one step, returning the messages found. */
  function validateStep(index: number) {
    const part = parts.current[index];
    const found: FieldErrors = {};
    if (!part) return found;

    part
      .querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input, select, textarea',
      )
      .forEach((field) => {
        if (!field.name || field.type === 'radio' || field.type === 'checkbox') return;
        const message = fieldError(field.name, field.value);
        if (message) found[field.name] = message;
      });

    return found;
  }

  function focusField(name: string) {
    const form = formRef.current;
    if (!form) return;
    form.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  }

  function goNext() {
    const found = validateStep(step);
    setErrors((previous) => ({ ...previous, ...found }));

    const first = Object.keys(found)[0];
    if (first) {
      setStatus('A couple of details on this step still need a look.');
      focusField(first);
      return;
    }

    setStatus('');
    setStep((value) => {
      const next = Math.min(value + 1, STEPS.length - 1);
      track('enquiry_step', { step: next + 1, label: STEPS[next] });
      return next;
    });
  }

  function goBack() {
    setStatus('');
    setStep((value) => Math.max(value - 1, 0));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (step < STEPS.length - 1) {
      goNext();
      return;
    }

    const form = event.currentTarget;
    const found = { ...validateStep(0), ...validateStep(1) };

    if (Object.keys(found).length > 0) {
      setErrors(found);
      const first = Object.keys(found)[0];
      const firstStep = parts.current[0]?.querySelector(`[name="${first}"]`) ? 0 : 1;
      setStep(firstStep);
      setStatus(
        `${FIELD_LABELS[first] ?? 'A required field'} on step ${firstStep + 1} needs your attention.`,
      );
      requestAnimationFrame(() => focusField(first));
      return;
    }

    setErrors({});

    // Honeypot or an implausibly fast fill: accept the shape of the form, but
    // never open a WhatsApp tab for it.
    if (looksAutomated(honeypotRef.current?.value ?? '', startedAt.current)) {
      setStatus('Thank you — your enquiry has been recorded.');
      return;
    }

    const data = new FormData(form);
    const get = (key: string) => {
      const value = data.get(key);
      return value && String(value).trim() ? String(value).trim() : '—';
    };

    const services = data.getAll('services').map(String);
    const dateValue = get('eventDate');
    const date = dateValue === '—' ? '' : prettyDate(dateValue);
    const nextReference = createReference();

    const message = [
      'New event enquiry — Rendezvous Events',
      `Reference: ${nextReference}`,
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

    const opened = window.open(
      `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`,
      '_blank',
      'noopener',
    );

    setReference(nextReference);
    setCopied(false);
    clearDraft(DRAFT_KEY);
    track('enquiry_submit', {
      reference: nextReference,
      eventType: get('eventType'),
      guests: get('guests'),
      budget: get('budget'),
      services: services.length,
      whatsappOpened: Boolean(opened),
    });

    setStatus(
      opened
        ? 'Opening WhatsApp with your enquiry. Please press send there to reach us.'
        : `WhatsApp could not open in this browser. Please email ${EMAIL} with reference ${nextReference} and we will reply right away.`,
    );
  }

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }

  function persist() {
    if (formRef.current) saveDraft(DRAFT_KEY, formRef.current);
  }

  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="enquiry reveal">
      <div className="enquiry-head">
        <h3>Let’s plan your event</h3>
        <p className="sub">
          Three short steps — weddings, engagements, birthdays, house functions and corporate
          experiences across Kerala.
        </p>
      </div>

      <div className="steps">
        <div
          className="steps-track"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-label={`Step ${step + 1} of ${STEPS.length}`}
        >
          <span className="steps-fill" style={{ width: `${progress}%` }} />
        </div>
        <ol className="steps-list">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={index === step ? 'is-current' : index < step ? 'is-done' : ''}
              aria-current={index === step ? 'step' : undefined}
            >
              <span className="steps-num">{String(index + 1).padStart(2, '0')}</span>
              {label}
            </li>
          ))}
        </ol>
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

        <div
          className="form-part"
          hidden={step !== 0}
          ref={(node) => {
            parts.current[0] = node;
          }}
        >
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

        <div
          className="form-part"
          hidden={step !== 1}
          ref={(node) => {
            parts.current[1] = node;
          }}
        >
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
              <input type="date" id="eventDate" name="eventDate" />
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

        <div
          className="form-part"
          hidden={step !== 2}
          ref={(node) => {
            parts.current[2] = node;
          }}
        >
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

        <div className="form-nav">
          {step > 0 && (
            <button className="btn btn-outline" type="button" onClick={goBack}>
              Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button className="btn btn-gold" type="button" onClick={goNext}>
              Continue
            </button>
          ) : (
            <button className="btn btn-gold" type="submit">
              Send enquiry via WhatsApp
            </button>
          )}
        </div>

        <p className="form-note">
          Prefer email? Write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
        </p>
        {reference && (
          <div className="form-reference">
            <span>
              Reference <strong>{reference}</strong>
            </span>
            <button type="button" className="form-reference-copy" onClick={copyReference}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
        <p className="form-status" role="status" aria-live="polite">
          {status}
        </p>
      </form>
    </div>
  );
}
