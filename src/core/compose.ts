// Message composition: a wedding, a household and a message kind in; a template name and its values out.
import { longDate, shortDate } from './dates';
import { announcements, inviteFunctions } from './seats';
import { coveredFunctions, unanswered } from './sending';
import { cleanParam, inviteTemplate, renderTemplate, type TemplateName } from './templates';
import type { MessageKind, Style, WeddingFunction, WeddingState } from './types';

export interface Composed {
  kind: MessageKind;
  template: TemplateName;
  params: string[];
  /** The message exactly as the guest will see it. */
  text: string;
  covers: Record<string, number> | null;
}

export type ComposeResult = { ok: true; message: Composed } | { ok: false; error: string };

const TITLES = /^(uncle|aunty|auntie|aunt|mr|mrs|ms|miss|dr|prof|moulana|maulana|mufti|hajee|haji|hajji|sheikh|bibi|nana|nani|dada|dadi)\.?$/i;

/** The name used to greet a household: "Fatima Patel" → "Fatima", "Uncle Ebrahim" → "Uncle Ebrahim". */
export function greetingName(name: string): string {
  const words = name.trim().replace(/^the\s+/i, '').split(/\s+/);
  if (!words[0]) return 'there';
  if (TITLES.test(words[0]) && words[1]) return `${words[0]} ${words[1]}`;
  if (/family$/i.test(name.trim())) return words.join(' ');
  return words[0].replace(/[,&]+$/, '');
}

const seatsText = (n: number) => `${n} seat${n === 1 ? '' : 's'}`;
const when = (f: WeddingFunction) => `${shortDate(f.date)}${f.time ? ` at ${f.time}` : ''}`;
const where = (f: WeddingFunction) => (f.venue ? `, ${f.venue}` : '');
const dress = (f: WeddingFunction) => (f.dressCode ? ` Dress: ${f.dressCode}.` : '');

/** One line per invited function, in that function's own tone. */
export function functionLine(f: WeddingFunction, seats: number): string {
  switch (f.tone) {
    case 'islamic':
      return `• ${f.name} (${seatsText(seats)}): Insha'Allah on ${when(f)}${where(f)}.${dress(f)}`;
    case 'formal':
      return `• The ${f.name} (${seatsText(seats)}) will be held on ${when(f)}${where(f)}.${dress(f)}`;
    case 'warm':
      return `• ${f.name} (${seatsText(seats)}): come celebrate with us on ${when(f)}${where(f)}!${dress(f)}`;
  }
}

export function announcementLine(f: WeddingFunction): string {
  switch (f.tone) {
    case 'islamic':
      return `Insha'Allah, the ${f.name} will take place on ${when(f)}${where(f)}.`;
    case 'formal':
      return `We are pleased to announce that the ${f.name} will take place on ${when(f)}${where(f)}.`;
    case 'warm':
      return `And you're welcome to know the ${f.name} is on ${when(f)}${where(f)}.`;
  }
}

const NO_ANNOUNCEMENT: Record<Style, string> = {
  islamic: 'Your duas and presence mean a great deal to us.',
  formal: 'We look forward to celebrating with you.',
  warm: "We can't wait to celebrate with you!",
};

export function announcementsText(state: WeddingState): string {
  const a = announcements(state);
  return a.length ? a.map(announcementLine).join(' ') : NO_ANNOUNCEMENT[state.wedding.greetingStyle];
}

const listNames = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export function rsvpLink(linkBase: string, token: string): string {
  return `${linkBase.replace(/\/+$/, '')}/r/${token}`;
}

export function compose(
  state: WeddingState,
  householdId: string,
  kind: MessageKind,
  opts: { linkBase: string; functionId?: string },
): ComposeResult {
  const h = state.households.find((x) => x.id === householdId);
  if (!h) return { ok: false, error: 'Household not found' };
  const w = state.wedding;
  const name = greetingName(h.name);
  const link = rsvpLink(opts.linkBase, h.token);
  const deadline = longDate(w.rsvpDeadline);
  const seatsFor = new Map(state.invitations.filter((i) => i.householdId === h.id).map((i) => [i.functionId, i.seats]));
  const invited = inviteFunctions(state).filter((f) => seatsFor.has(f.id));

  let template: TemplateName;
  let params: string[];
  let covers: Record<string, number> | null = null;

  if (kind === 'invite') {
    if (!invited.length) return { ok: false, error: `${h.name} isn't invited to any functions yet` };
    template = inviteTemplate(w.greetingStyle);
    params = [name, w.couple, invited.map((f) => functionLine(f, seatsFor.get(f.id)!)).join(' '), announcementsText(state), deadline, link];
    covers = Object.fromEntries(invited.map((f) => [f.id, seatsFor.get(f.id)!]));
  } else if (kind === 'invite_update') {
    const covered = coveredFunctions(state, h.id);
    const added = invited.filter((f) => !covered.has(f.id));
    if (!added.length) return { ok: false, error: `${h.name} has no new functions to tell them about` };
    template = 'invite_update';
    params = [name, w.couple, added.map((f) => functionLine(f, seatsFor.get(f.id)!)).join(' '), deadline, link];
    covers = Object.fromEntries(added.map((f) => [f.id, seatsFor.get(f.id)!]));
  } else if (kind === 'reminder') {
    const pending = unanswered(state, h.id, opts.functionId);
    if (!pending.length) return { ok: false, error: `${h.name} has already replied` };
    const names = invited.filter((f) => pending.includes(f.id)).map((f) => f.name);
    template = 'rsvp_reminder';
    params = [name, w.couple, listNames(names), deadline, link];
  } else {
    const f = state.functions.find((x) => x.id === opts.functionId);
    if (!f) return { ok: false, error: 'Function not found' };
    template = 'function_change';
    params = [name, w.couple, f.name, `${when(f)}${where(f)}`, link];
  }

  params = params.map(cleanParam);
  return { ok: true, message: { kind, template, params, text: renderTemplate(template, params), covers } };
}
