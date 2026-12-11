// Seat accounting and headcounts. Quotas warn, they never block.
import { whenKey } from './dates';
import type { WeddingFunction, WeddingState } from './types';

export function sortedFunctions<T extends Pick<WeddingFunction, 'date' | 'time'>>(fns: T[]): T[] {
  return fns.slice().sort((a, b) => whenKey(a).localeCompare(whenKey(b)));
}
export const inviteFunctions = (s: Pick<WeddingState, 'functions'>) =>
  sortedFunctions(s.functions.filter((f) => f.kind === 'invite'));
export const announcements = (s: Pick<WeddingState, 'functions'>) =>
  sortedFunctions(s.functions.filter((f) => f.kind === 'announcement'));

export interface SeatUsage {
  functionId: string;
  used: number;
  /** null when the owner hasn't set a quota for this side and function. */
  quota: number | null;
  over: boolean;
  remaining: number | null;
}

/** Seats a side has handed out per invite function, against its quota. Seats count against the owning side only. */
export function seatUsage(state: WeddingState, sideId: string): SeatUsage[] {
  const owned = new Set(state.households.filter((h) => h.sideId === sideId).map((h) => h.id));
  return inviteFunctions(state).map((f) => {
    const used = state.invitations
      .filter((i) => i.functionId === f.id && owned.has(i.householdId))
      .reduce((a, i) => a + i.seats, 0);
    const q = state.quotas.find((x) => x.sideId === sideId && x.functionId === f.id);
    const quota = q ? q.seats : null;
    return { functionId: f.id, used, quota, over: quota !== null && used > quota, remaining: quota === null ? null : quota - used };
  });
}

export interface QuotaWarning {
  functionId: string;
  functionName: string;
  used: number;
  quota: number;
  text: string;
}

export function quotaWarnings(state: WeddingState, sideId: string): QuotaWarning[] {
  const side = state.sides.find((s) => s.id === sideId);
  return seatUsage(state, sideId)
    .filter((u) => u.over)
    .map((u) => {
      const f = state.functions.find((x) => x.id === u.functionId)!;
      return {
        functionId: u.functionId,
        functionName: f.name,
        used: u.used,
        quota: u.quota!,
        text: `${side?.name ?? 'This side'} has invited ${u.used} seats to the ${f.name}, ${u.used - u.quota!} over the quota of ${u.quota}.`,
      };
    });
}

export interface Headcount {
  households: number;
  seats: number;
  /** People confirmed as attending. */
  confirmed: number;
  /** Seats whose household said they can't make it. */
  declined: number;
  /** Seats with no answer yet. */
  pending: number;
}

const zero = (): Headcount => ({ households: 0, seats: 0, confirmed: 0, declined: 0, pending: 0 });

export interface Headcounts {
  total: Record<string, Headcount>;
  bySide: Record<string, Record<string, Headcount>>;
}

/** Per function, per owning side and in total. */
export function headcounts(state: WeddingState): Headcounts {
  const total: Record<string, Headcount> = {};
  const bySide: Record<string, Record<string, Headcount>> = {};
  const fns = inviteFunctions(state);
  for (const f of fns) total[f.id] = zero();
  for (const s of state.sides) {
    bySide[s.id] = {};
    for (const f of fns) bySide[s.id][f.id] = zero();
  }
  const side = new Map(state.households.map((h) => [h.id, h.sideId]));
  for (const inv of state.invitations) {
    const t = total[inv.functionId];
    const sid = side.get(inv.householdId);
    if (!t || !sid) continue;
    const targets = [t, bySide[sid]?.[inv.functionId]].filter(Boolean) as Headcount[];
    const r = state.rsvps.find((x) => x.householdId === inv.householdId && x.functionId === inv.functionId);
    for (const h of targets) {
      h.households++;
      h.seats += inv.seats;
      if (r?.attending) h.confirmed += r.count;
      else if (r) h.declined += inv.seats;
      else h.pending += inv.seats;
    }
  }
  return { total, bySide };
}
