// What each viewer may see and change. Mirrors the row-level security policies in supabase/migrations.
import type { Headcounts } from './seats';
import type { Household, Viewer, WeddingState } from './types';

export const isOwner = (v: Viewer) => v.kind === 'owner';

export function canManageSide(v: Viewer, sideId: string): boolean {
  return v.kind === 'owner' || (v.kind === 'admin' && v.sideIds.includes(sideId));
}

export function canManageHousehold(v: Viewer, h: Pick<Household, 'id' | 'sideId' | 'alsoListedBy'>): boolean {
  if (v.kind === 'owner') return true;
  if (v.kind === 'admin') return v.sideIds.includes(h.sideId) || h.alsoListedBy.some((s) => v.sideIds.includes(s));
  return v.householdId === h.id;
}

/** Functions, sides, quotas and admins: owner only. */
export const canEditSetup = (v: Viewer) => v.kind === 'owner';

/** The part of a wedding a viewer is allowed to see. */
export function visibleState(state: WeddingState, v: Viewer): WeddingState {
  const households = state.households.filter((h) => canManageHousehold(v, h));
  const ids = new Set(households.map((h) => h.id));
  const own = <T extends { householdId: string }>(xs: T[]) => xs.filter((x) => ids.has(x.householdId));
  const invitations = own(state.invitations);

  if (v.kind === 'guest') {
    const invited = new Set(invitations.map((i) => i.functionId));
    return {
      wedding: state.wedding,
      functions: state.functions.filter((f) => f.kind === 'announcement' || invited.has(f.id)),
      sides: [],
      quotas: [],
      admins: [],
      households: households.map((h) => ({ ...h, alsoListedBy: [] })),
      invitations,
      rsvps: own(state.rsvps),
      messages: [],
    };
  }
  return {
    wedding: state.wedding,
    functions: state.functions,
    sides: state.sides,
    quotas: state.quotas,
    admins: v.kind === 'owner' ? state.admins : state.admins.filter((a) => v.sideIds.includes(a.sideId)),
    households,
    invitations,
    rsvps: own(state.rsvps),
    messages: own(state.messages),
  };
}

/** Hosts see every side's headcounts (numbers only, no names). Guests see none. */
export function visibleHeadcounts(hc: Headcounts, v: Viewer): Headcounts | null {
  return v.kind === 'guest' ? null : hc;
}
