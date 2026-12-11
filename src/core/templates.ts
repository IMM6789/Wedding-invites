// Every WhatsApp template in one place, so Meta approvals are easy to track.
// Body text must match what is submitted to Meta exactly. Parameters can't contain
// new lines or tabs (a Meta rule), so lists inside a parameter are joined on one line.
import type { Style } from './types';

export interface TemplateDef {
  name: string;
  category: 'UTILITY' | 'AUTHENTICATION';
  body: string;
  params: string[];
  /** Sample values for the Meta submission form. */
  example: string[];
}

const inviteParams = ['first name', 'couple', 'functions', 'announcements', 'RSVP deadline', 'RSVP link'];
const inviteExample = [
  'Fatima',
  'Aisha & Yusuf',
  '• Mehndi (4 seats): Thu 11 Mar at 18:30, Family home, Houghton. Dress: Yellow & green.',
  "We're also pleased to announce the Nikah on Fri 12 Mar at 14:00, Mosque, Fordsburg.",
  '20 February 2027',
  'https://invites.example/r/AbC123',
];

export const TEMPLATES = {
  invite_islamic: {
    name: 'invite_islamic',
    category: 'UTILITY',
    body: 'Assalamu alaikum {{1}},\n\nWith the blessings of Allah, {{2}} request the honour of your presence during their wedding week:\n\n{{3}}\n\n{{4}}\n\nKindly RSVP by {{5}}:\n{{6}}\n\nJazakAllahu khairan.',
    params: inviteParams,
    example: inviteExample,
  },
  invite_formal: {
    name: 'invite_formal',
    category: 'UTILITY',
    body: 'Dear {{1}},\n\n{{2}} request the pleasure of your company during their wedding week:\n\n{{3}}\n\n{{4}}\n\nPlease RSVP by {{5}}:\n{{6}}',
    params: inviteParams,
    example: inviteExample,
  },
  invite_warm: {
    name: 'invite_warm',
    category: 'UTILITY',
    body: 'Hi {{1}}! {{2}} would love you to join them for their wedding week:\n\n{{3}}\n\n{{4}}\n\nPlease let us know by {{5}}:\n{{6}}',
    params: inviteParams,
    example: inviteExample,
  },
  invite_update: {
    name: 'invite_update',
    category: 'UTILITY',
    body: 'Hi {{1}}, {{2}} have added to your wedding invite:\n\n{{3}}\n\nPlease RSVP by {{4}}:\n{{5}}',
    params: ['first name', 'couple', 'new functions', 'RSVP deadline', 'RSVP link'],
    example: ['Fatima', 'Aisha & Yusuf', '• Walima (4 seats): Sun 14 Mar at 13:00, Garden venue, Lenasia.', '20 February 2027', 'https://invites.example/r/AbC123'],
  },
  rsvp_reminder: {
    name: 'rsvp_reminder',
    category: 'UTILITY',
    body: "Hi {{1}}, a gentle reminder from {{2}}: we haven't had your RSVP for the {{3}} yet. Please reply by {{4}}:\n{{5}}",
    params: ['first name', 'couple', 'functions', 'RSVP deadline', 'RSVP link'],
    example: ['Fatima', 'Aisha & Yusuf', 'Mehndi and Reception', '20 February 2027', 'https://invites.example/r/AbC123'],
  },
  function_change: {
    name: 'function_change',
    category: 'UTILITY',
    body: 'Hi {{1}}, an update from {{2}}: the {{3}} is now on {{4}}. Your invite and RSVP are here:\n{{5}}',
    params: ['first name', 'couple', 'function', 'new date, time and venue', 'RSVP link'],
    example: ['Fatima', 'Aisha & Yusuf', 'Reception', 'Sat 13 Mar at 19:30, The Glasshouse, Sandton', 'https://invites.example/r/AbC123'],
  },
  login_code: {
    name: 'login_code',
    category: 'AUTHENTICATION',
    // Meta supplies the body for authentication templates; this is what the guest sees.
    body: '{{1}} is your verification code. For your security, do not share this code.',
    params: ['code'],
    example: ['482913'],
  },
} satisfies Record<string, TemplateDef>;

export type TemplateName = keyof typeof TEMPLATES;

export const inviteTemplate = (style: Style): TemplateName => `invite_${style}`;

export function renderTemplate(name: TemplateName, params: string[]): string {
  return TEMPLATES[name].body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? '');
}

/** Meta rejects parameters that are empty, contain new lines or tabs, or have more than 4 spaces in a row. */
export function cleanParam(s: string): string {
  const t = s.replace(/[\r\n\t]+/g, ' ').replace(/ {5,}/g, '    ').trim();
  return t || '-';
}
