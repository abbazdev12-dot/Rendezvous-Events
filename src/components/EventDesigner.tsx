import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  DEFAULT_DESIGN,
  DESIGNER,
  type DesignerState,
  type EventTypeId,
  type LayoutId,
  type LightingId,
  type MoodId,
} from '../content/designer';
import type { DesignerHandle } from '../venue/designerScene';
import { detectTier, prefersReducedMotion } from '../intro/gating';
import { readQualitySignals, resolveQuality } from '../lib/quality';
import {
  createReference,
  looksAutomated,
  track,
  validateEventDate,
  validateName,
  validatePhone,
} from '../lib/form';
import { lockScroll } from '../hooks/useSmoothScroll';
import './designer.css';

type Mode = 'loading' | 'live' | 'fallback' | 'error';

type Summary = {
  image: string | null;
  text: string;
  url: string;
  name: string;
  reference: string;
};

function formatDate(value: string) {
  if (!value) return 'To be confirmed';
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

function buildMessage(
  state: DesignerState,
  details: { name: string; phone: string; date: string; location: string },
  reference: string,
) {
  const event = DESIGNER.events.find((entry) => entry.id === state.event)?.label ?? state.event;
  const layout = DESIGNER.layouts.find((entry) => entry.id === state.layout)?.label ?? state.layout;
  const mood = DESIGNER.moods.find((entry) => entry.id === state.mood)?.label ?? state.mood;
  const lighting =
    DESIGNER.lighting.find((entry) => entry.id === state.lighting)?.label ?? state.lighting;

  return [
    'Event design — Rendezvous Events',
    `Reference: ${reference}`,
    '',
    'The room I designed',
    `Occasion: ${event}`,
    `Seating: ${layout}`,
    `Guests: ${state.guests}`,
    `Palette: ${mood}`,
    `Lighting: ${lighting}`,
    '',
    'Contact',
    `Name: ${details.name}`,
    `Phone: ${details.phone}`,
    `Preferred date: ${formatDate(details.date)}`,
    `Location: ${details.location || 'To be confirmed'}`,
    '',
    'Built in the 3D hall designer on your website.',
  ].join('\n');
}

export default function EventDesigner() {
  const tier = useRef(detectTier()).current;
  const quality = useRef(resolveQuality(readQualitySignals())).current;
  const reduced = useRef(prefersReducedMotion()).current;

  const [state, setState] = useState<DesignerState>(DEFAULT_DESIGN);
  const [mode, setMode] = useState<Mode>(tier === 'A' ? 'fallback' : 'loading');
  const [armed, setArmed] = useState(tier === 'A');
  const [formOpen, setFormOpen] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const startedAt = useRef(Date.now());
  const honeypotRef = useRef<HTMLInputElement>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<DesignerHandle | null>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  const plan = useCallback(
    <K extends keyof DesignerState>(key: K, value: DesignerState[K]) =>
      setState((previous) => ({ ...previous, [key]: value })),
    [],
  );

  // Only fetch three.js once the hall is close to the viewport.
  useEffect(() => {
    if (armed || tier === 'A') return;
    const element = stageRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        setArmed(true);
        observer.disconnect();
      },
      { rootMargin: '300px 0px' },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [armed, tier]);

  // Build once per arm; updates flow through `update` so the renderer lives on.
  useEffect(() => {
    if (!armed || tier === 'A' || !canvasRef.current) return;

    let cancelled = false;
    let handle: DesignerHandle | null = null;
    let frame = 0;

    import('../venue/designerScene')
      .then(({ createDesignerScene }) => {
        if (cancelled || !canvasRef.current) return;
        try {
          handle = createDesignerScene(canvasRef.current, {
            tier: quality,
            state: stateRef.current,
            reduced,
          });
          handleRef.current = handle;

          frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
              if (!cancelled) setMode('live');
            });
          });
        } catch (error) {
          if (import.meta.env.DEV) {
            console.error('[Rendezvous] Designer WebGL initialization failed.', error);
          }
          if (!cancelled) setMode('error');
        }
      })
      .catch((error: unknown) => {
        if (import.meta.env.DEV) {
          console.error('[Rendezvous] Designer scene could not be loaded.', error);
        }
        if (!cancelled) setMode('error');
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      handle?.dispose();
      handleRef.current = null;
    };
  }, [armed, quality, tier, reduced]);

  useEffect(() => {
    handleRef.current?.update(state);
  }, [state]);

  useEffect(() => {
    if (!formOpen) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFormOpen(false);
    };
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector<HTMLElement>('.designer-form');
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href]',
        ),
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previous = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    document.body.style.overflow = 'hidden';
    lockScroll(true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('keydown', trapFocus);
    const focusFrame = requestAnimationFrame(() => firstFieldRef.current?.focus());

    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('keydown', trapFocus);
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previous;
      lockScroll(false);
      previouslyFocused?.focus();
    };
  }, [formOpen]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    const details = {
      name: String(data.get('name') ?? '').trim(),
      phone: String(data.get('phone') ?? '').trim(),
      date: String(data.get('date') ?? '').trim(),
      location: String(data.get('location') ?? '').trim(),
    };

    const nameError = validateName(details.name);
    const phoneError = validatePhone(details.phone);
    const dateError = validateEventDate(details.date);

    if (nameError || phoneError || dateError) {
      setErrors({ name: nameError || undefined, phone: phoneError || undefined });
      setStatus(dateError || DESIGNER.form.missing);
      const firstInvalid = nameError ? 'name' : phoneError ? 'phone' : 'date';
      requestAnimationFrame(() => {
        form.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
      });
      return;
    }

    setErrors({});

    // Silent accept for bots: no tab is opened and nothing is sent.
    if (looksAutomated(honeypotRef.current?.value ?? '', startedAt.current)) {
      setFormOpen(false);
      return;
    }

    const reference = createReference();
    const text = buildMessage(state, details, reference);
    const url = `https://wa.me/${DESIGNER.whatsapp}?text=${encodeURIComponent(text)}`;

    window.open(url, '_blank', 'noopener');
    setSummary({
      image: handleRef.current?.snapshot() ?? null,
      text,
      url,
      name: details.name,
      reference,
    });
    setFormOpen(false);
    setStatus('');
    track('designer_submit', {
      reference,
      event: state.event,
      layout: state.layout,
      guests: state.guests,
      mood: state.mood,
      lighting: state.lighting,
    });
  }

  const eventLabel = DESIGNER.events.find((entry) => entry.id === state.event)?.label ?? '';
  const layoutLabel = DESIGNER.layouts.find((entry) => entry.id === state.layout)?.label ?? '';
  const moodLabel = DESIGNER.moods.find((entry) => entry.id === state.mood)?.label ?? '';
  const lightingLabel = DESIGNER.lighting.find((entry) => entry.id === state.lighting)?.label ?? '';

  return (
    <section className="section designer" id="venue" aria-labelledby="designer-title">
      <div className="designer-head">
        <p className="eyebrow reveal">{DESIGNER.copy.eyebrow}</p>
        <h2 id="designer-title" className="reveal">
          {DESIGNER.copy.title}
        </h2>
        <p className="designer-lede reveal">{DESIGNER.copy.lede}</p>
      </div>

      <div className="designer-body">
        <div className="designer-stage-wrap">
          <div className="designer-stage" ref={stageRef}>
            {mode !== 'fallback' && mode !== 'error' && (
              <canvas
                className={mode === 'live' ? 'designer-canvas is-live' : 'designer-canvas'}
                ref={canvasRef}
                aria-label={`3D hall preview: ${eventLabel}, ${layoutLabel}, ${state.guests} guests, ${moodLabel} palette, ${lightingLabel} lighting. Drag to look around.`}
              />
            )}

            {mode === 'loading' && (
              <div className="designer-loading">
                <div className="designer-progress" role="progressbar" aria-label={DESIGNER.copy.loading}>
                  <span />
                </div>
                <p>{DESIGNER.copy.loading}</p>
              </div>
            )}

            {mode === 'fallback' && (
              <div className="designer-fallback">
                <h3>{DESIGNER.copy.fallbackTitle}</h3>
                <p>{DESIGNER.copy.fallbackBody}</p>
                <a className="btn btn-gold" href="#contact">
                  {DESIGNER.copy.fallbackCta}
                </a>
              </div>
            )}

            {mode === 'error' && (
              <div className="designer-fallback designer-error" role="alert">
                <h3>3D preview could not be initialized.</h3>
                <a className="btn btn-gold" href="#contact">
                  {DESIGNER.copy.fallbackCta}
                </a>
              </div>
            )}

            {summary && mode !== 'fallback' && (
              <aside className="designer-summary" aria-live="polite">
                {summary.image ? (
                  <img src={summary.image} alt={`Your ${eventLabel.toLowerCase()} hall design`} />
                ) : null}
                <div className="designer-summary-body">
                  <p className="designer-summary-title">{DESIGNER.form.summaryTitle}</p>
                  <ul>
                    <li>{eventLabel}</li>
                    <li>{layoutLabel}</li>
                    <li>{state.guests} guests</li>
                    <li>{moodLabel} palette</li>
                    <li>{lightingLabel} lighting</li>
                  </ul>
                  <p className="designer-summary-copy">{DESIGNER.form.summaryBody}</p>
                  <p className="designer-summary-ref">
                    Reference <strong>{summary.reference}</strong>
                  </p>
                  <div className="designer-summary-actions">
                    <a className="btn btn-gold btn-sm" href={summary.url} target="_blank" rel="noopener">
                      {DESIGNER.form.again}
                    </a>
                    <button
                      type="button"
                      className="designer-link"
                      onClick={() => setSummary(null)}
                    >
                      {DESIGNER.form.close}
                    </button>
                  </div>
                </div>
              </aside>
            )}
          </div>

          <div className="designer-stage-foot">
            <p className="designer-hint">{DESIGNER.copy.hint}</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm designer-walk"
              onClick={() => handleRef.current?.walkIn()}
              disabled={mode !== 'live'}
            >
              {DESIGNER.copy.walkIn}
            </button>
          </div>
        </div>

        <aside className="designer-panel" aria-label="Design controls">
          <fieldset className="designer-group">
            <legend>Occasion</legend>
            <div className="designer-seg">
              {DESIGNER.events.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={entry.id === state.event ? 'is-on' : ''}
                  aria-pressed={entry.id === state.event}
                  onClick={() => plan('event', entry.id as EventTypeId)}
                >
                  {entry.label}
                  <span>{entry.note}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="designer-group">
            <legend>Seating</legend>
            <div className="designer-seg designer-seg-rows">
              {DESIGNER.layouts.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={entry.id === state.layout ? 'is-on' : ''}
                  aria-pressed={entry.id === state.layout}
                  onClick={() => plan('layout', entry.id as LayoutId)}
                >
                  {entry.label}
                  <span>{entry.note}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="designer-group">
            <div className="designer-range-head">
              <label htmlFor="designer-guests">Guests</label>
              <output htmlFor="designer-guests">{state.guests}</output>
            </div>
            <input
              id="designer-guests"
              type="range"
              min={DESIGNER.guests.min}
              max={DESIGNER.guests.max}
              step={DESIGNER.guests.step}
              value={state.guests}
              aria-valuetext={`${state.guests} guests`}
              onChange={(event) => plan('guests', Number(event.target.value))}
            />
            <div className="designer-range-scale" aria-hidden="true">
              <span>{DESIGNER.guests.min}</span>
              <span>{DESIGNER.guests.max}</span>
            </div>
          </div>

          <fieldset className="designer-group">
            <legend>Palette</legend>
            <div className="designer-swatches">
              {DESIGNER.moods.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={entry.id === state.mood ? 'designer-swatch is-on' : 'designer-swatch'}
                  aria-pressed={entry.id === state.mood}
                  title={entry.note}
                  onClick={() => plan('mood', entry.id as MoodId)}
                >
                  <span className="dot" style={{ background: entry.swatch }} />
                  {entry.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="designer-group">
            <legend>Lighting</legend>
            <div className="designer-seg designer-seg-3">
              {DESIGNER.lighting.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={entry.id === state.lighting ? 'is-on' : ''}
                  aria-pressed={entry.id === state.lighting}
                  title={entry.note}
                  onClick={() => plan('lighting', entry.id as LightingId)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            className="btn btn-gold designer-send"
            onClick={() => {
              setErrors({});
              setStatus('');
              startedAt.current = Date.now();
              setFormOpen(true);
            }}
            disabled={mode === 'fallback'}
          >
            {DESIGNER.copy.send}
          </button>
        </aside>
      </div>

      {formOpen && (
        <div
          className="designer-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="designer-form-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFormOpen(false);
          }}
        >
          <form className="designer-form" onSubmit={submit} noValidate>
            <h3 id="designer-form-title">{DESIGNER.form.title}</h3>
            <p>{DESIGNER.form.intro}</p>

            <div className="hp" aria-hidden="true">
              <label htmlFor="designer-website">Website</label>
              <input
                id="designer-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                ref={honeypotRef}
              />
            </div>

            <div className="designer-fields">
              <label>
                <span>{DESIGNER.form.name} *</span>
                <input
                  ref={firstFieldRef}
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  required
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'designer-name-error' : undefined}
                />
                {errors.name && (
                  <em className="designer-field-error" id="designer-name-error">
                    {errors.name}
                  </em>
                )}
              </label>
              <label>
                <span>{DESIGNER.form.phone} *</span>
                <input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={20}
                  required
                  aria-invalid={errors.phone ? true : undefined}
                  aria-describedby={errors.phone ? 'designer-phone-error' : undefined}
                />
                {errors.phone && (
                  <em className="designer-field-error" id="designer-phone-error">
                    {errors.phone}
                  </em>
                )}
              </label>
              <label>
                <span>{DESIGNER.form.date}</span>
                <input name="date" type="date" min={toLocalDateInputValue()} />
              </label>
              <label>
                <span>{DESIGNER.form.location}</span>
                <input name="location" type="text" placeholder="Ernakulam" />
              </label>
            </div>

            <p className="designer-form-note">
              {DESIGNER.form.note} ({DESIGNER.whatsappDisplay})
            </p>
            <p className="designer-form-status" role="status" aria-live="polite">
              {status}
            </p>

            <div className="designer-form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)}>
                {DESIGNER.form.cancel}
              </button>
              <button type="submit" className="btn btn-gold">
                {DESIGNER.form.submit}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
