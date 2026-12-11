// Change impact: which households to offer a notification when a function changes.
import { coveredFunctions, hasInvite } from './sending';
import type { WeddingFunction, WeddingState } from './types';

export type NotifiableField = 'date' | 'time' | 'venue';

export function changedFields(before: WeddingFunction, after: WeddingFunction): NotifiableField[] {
  return (['date', 'time', 'venue'] as const).filter((k) => (before[k] ?? '') !== (after[k] ?? ''));
}

/**
 * Households that were told about the function: for an invite function, those whose invite
 * covered it; for an announcement, everyone who has had an invite.
 */
export function toldAbout(state: WeddingState, f: Pick<WeddingFunction, 'id' | 'kind'>): string[] {
  return state.households
    .map((h) => h.id)
    .filter((id) => (f.kind === 'announcement' ? hasInvite(state, id) : coveredFunctions(state, id).has(f.id)));
}

/** Households to offer a change notice to; empty when nothing guests care about changed. */
export function changeImpact(state: WeddingState, before: WeddingFunction, after: WeddingFunction): string[] {
  if (!changedFields(before, after).length) return [];
  return toldAbout(state, before);
}

export interface RemovalImpact {
  invited: number;
  told: number;
}

export function removalImpact(state: WeddingState, functionId: string): RemovalImpact {
  const f = state.functions.find((x) => x.id === functionId);
  if (!f) return { invited: 0, told: 0 };
  const invited = new Set(state.invitations.filter((i) => i.functionId === functionId).map((i) => i.householdId)).size;
  return { invited, told: toldAbout(state, f).length };
}
