/* ==========================================================================
   3D event designer — every editable option lives in this one object.
   Change a label, the WhatsApp number or the guest range here and the whole
   section (scene, controls, WhatsApp message) follows.
   ========================================================================== */
import { CONTACT } from './contact';

export type EventTypeId = 'wedding' | 'corporate' | 'concert';
export type LayoutId = 'banquet' | 'round' | 'theatre';
export type MoodId = 'gold' | 'blush' | 'midnight' | 'emerald';
export type LightingId = 'arrival' | 'dinner' | 'show';

export type DesignerState = {
  event: EventTypeId;
  layout: LayoutId;
  guests: number;
  mood: MoodId;
  lighting: LightingId;
};

type Choice<T extends string> = { id: T; label: string; note: string };

export type MoodChoice = Choice<MoodId> & { swatch: string };

type DesignerConfig = {
  whatsapp: string;
  whatsappDisplay: string;
  guests: { min: number; max: number; step: number; default: number };
  events: Choice<EventTypeId>[];
  layouts: Choice<LayoutId>[];
  moods: MoodChoice[];
  lighting: Choice<LightingId>[];
  copy: {
    eyebrow: string;
    title: string;
    lede: string;
    hint: string;
    walkIn: string;
    send: string;
    loading: string;
    fallbackTitle: string;
    fallbackBody: string;
    fallbackCta: string;
  };
  form: {
    title: string;
    intro: string;
    name: string;
    phone: string;
    date: string;
    location: string;
    submit: string;
    cancel: string;
    note: string;
    summaryTitle: string;
    summaryBody: string;
    again: string;
    close: string;
    missing: string;
  };
};

export const DESIGNER: DesignerConfig = {
  whatsapp: CONTACT.whatsapp,
  whatsappDisplay: CONTACT.whatsappDisplay,

  guests: { min: 20, max: 500, step: 5, default: 160 },

  events: [
    { id: 'wedding', label: 'Wedding', note: 'Arch, aisle and ivory drapes' },
    { id: 'corporate', label: 'Corporate gala', note: 'Hard-set stage and brand panel' },
    { id: 'concert', label: 'Concert launch', note: 'LED wall, truss and haze' },
  ],

  layouts: [
    { id: 'banquet', label: 'Banquet', note: 'Long tables of twelve' },
    { id: 'round', label: 'Round tables', note: 'Eight to a table' },
    { id: 'theatre', label: 'Theatre', note: 'Rows facing the stage' },
  ],

  moods: [
    { id: 'gold', label: 'Gold', note: 'Champagne and oxblood', swatch: '#D9B171' },
    { id: 'blush', label: 'Blush', note: 'Rose, ivory and warm wax', swatch: '#E8B3A8' },
    { id: 'midnight', label: 'Midnight', note: 'Ink blue and silver', swatch: '#9FB6E0' },
    { id: 'emerald', label: 'Emerald', note: 'Deep green and brass', swatch: '#C9B878' },
  ],

  lighting: [
    { id: 'arrival', label: 'Arrival', note: 'House lights, soft and even' },
    { id: 'dinner', label: 'Dinner', note: 'Low warm pools over the tables' },
    { id: 'show', label: 'Show', note: 'Tight beams, deep room' },
  ],

  copy: {
    eyebrow: '03 — Inside the Hall',
    title: 'Design the room before we build it.',
    lede: 'Set the occasion, the seating and the light, and watch the hall answer. When a version feels right, send it to us with your date and we will price it properly.',
    hint: 'Drag the room to look around. The page still scrolls as normal.',
    walkIn: 'Walk in',
    send: 'Send my design',
    loading: 'Preparing the hall…',
    fallbackTitle: 'The 3D hall needs WebGL.',
    fallbackBody:
      'This browser has 3D switched off, so we are showing you the short version instead: tell us the occasion, the guest count and the colours you like, and we will sketch the room for you.',
    fallbackCta: 'Use the enquiry form',
  },

  form: {
    title: 'Send us this design',
    intro: 'Four details and we will check availability for your date.',
    name: 'Your name',
    phone: 'Phone / WhatsApp',
    date: 'Preferred date',
    location: 'Venue or city',
    submit: 'Send on WhatsApp',
    cancel: 'Cancel',
    note: 'Opens WhatsApp with this design already written out.',
    summaryTitle: 'Your design is ready',
    summaryBody: 'We opened WhatsApp with the details. If nothing happened, use the button below.',
    again: 'Open WhatsApp again',
    close: 'Close',
    missing: 'Please add your name and phone number so we can reply.',
  },
};

export const DEFAULT_DESIGN: DesignerState = {
  event: 'wedding',
  layout: 'round',
  guests: DESIGNER.guests.default,
  mood: 'gold',
  lighting: 'dinner',
};
