// What each household has been told, and what still needs to go out.
import type { MessageStatus, WeddingState } from './types';

const isInviteKind = (k: string) => k === 'invite' || k === 'invite_update';

/** Functions a household has been told about by invites/updates that haven't failed. */
export function coveredFunctions(state: WeddingState, householdId: string): Map<string, number> {
  const covered = new Map<string, number>();
  for (const m of state.messages) {
    if (m.householdId !== householdId || !isInviteKind(m.kind) || m.status === 'failed' || !m.covers) continue;
    for (const [fid, seats] of Object.entries(m.covers)) covered.set(fid, seats);
  }
  return covered;
}

export function hasInvite(state: WeddingState, householdId: string): boolean {
  return state.messages.some((m) => m.householdId === householdId && m.kind === 'invite' && m.status !== 'failed');
}

/** 'invite' if they've never had one, 'invite_update' if they've since been invited to more, else null. */
export function sendNeeded(state: WeddingState, householdId: string): 'invite' | 'invite_update' | null {
  const inv = state.invitations.filter((i) => i.householdId === householdId);
  if (!inv.length) return null;
  if (!hasInvite(state, householdId)) return 'invite';
  const covered = coveredFunctions(state, householdId);
  return inv.some((i) => !covered.has(i.functionId)) ? 'invite_update' : null;
}

export interface InviteStatus {
  status: MessageStatus;
  error: string | null;
  at: string;
}

/** Status of the latest invite or invite update. */
export function inviteStatus(state: WeddingState, householdId: string): InviteStatus | null {
  const ms = state.messages
    .filter((m) => m.householdId === householdId && isInviteKind(m.kind))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const m = ms[ms.length - 1];
  return m ? { status: m.status, error: m.error, at: m.createdAt } : null;
}

/** Invite functions a household was told about but hasn't answered. */
export function unanswered(state: WeddingState, householdId: string, functionId?: string): string[] {
  const covered = coveredFunctions(state, householdId);
  return state.invitations
    .filter((i) => i.householdId === householdId && covered.has(i.functionId) && (!functionId || i.functionId === functionId))
    .filter((i) => !state.rsvps.some((r) => r.householdId === householdId && r.functionId === i.functionId))
    .map((i) => i.functionId);
}

/** Households (from those given) that have an invite and haven't replied, overall or for one function. */
export function reminderTargets(state: WeddingState, householdIds: string[], functionId?: string): string[] {
  return householdIds.filter((id) => hasInvite(state, id) && unanswered(state, id, functionId).length > 0);
}
