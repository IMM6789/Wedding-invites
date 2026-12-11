// RSVP rules: answers only for invited, non-announcement functions; 1..seats when attending;
// guests until the deadline, hosts any time.
import { isBeforeDeadline } from './dates';
import type { Rsvp, UpdatedBy, WeddingState } from './types';

export interface RsvpAnswer {
  functionId: string;
  attending: boolean;
  count: number;
}

export type RsvpResult = { ok: true; rsvps: Rsvp[] } | { ok: false; error: string };

export function guestCanEdit(state: Pick<WeddingState, 'wedding'>, now: Date): boolean {
  return isBeforeDeadline(state.wedding.rsvpDeadline, now);
}

export function applyRsvp(
  state: WeddingState,
  householdId: string,
  answers: RsvpAnswer[],
  by: UpdatedBy,
  now: Date,
): RsvpResult {
  if (!state.households.some((h) => h.id === householdId)) return { ok: false, error: 'Household not found' };
  if (by === 'guest' && !guestCanEdit(state, now))
    return { ok: false, error: 'The RSVP deadline has passed. Please contact the family to change your answer.' };

  const out: Rsvp[] = [];
  const seen = new Set<string>();
  for (const a of answers) {
    const f = state.functions.find((x) => x.id === a.functionId);
    if (!f) return { ok: false, error: 'Unknown function' };
    if (f.kind === 'announcement') return { ok: false, error: `The ${f.name} is an announcement: no reply is needed` };
    const inv = state.invitations.find((i) => i.householdId === householdId && i.functionId === f.id);
    if (!inv) return { ok: false, error: `This household isn't invited to the ${f.name}` };
    if (seen.has(f.id)) return { ok: false, error: `The ${f.name} was answered twice` };
    seen.add(f.id);
    if (a.attending) {
      if (!Number.isInteger(a.count) || a.count < 1)
        return { ok: false, error: `Choose how many people are coming to the ${f.name}` };
      if (a.count > inv.seats)
        return { ok: false, error: `The ${f.name} has ${inv.seats} seat${inv.seats === 1 ? '' : 's'} reserved for you` };
    }
    out.push({
      householdId,
      functionId: f.id,
      attending: a.attending,
      count: a.attending ? a.count : 0,
      updatedAt: now.toISOString(),
      updatedBy: by,
    });
  }
  return { ok: true, rsvps: out };
}
