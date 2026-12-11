import { inviteStatus, sendNeeded } from '@/core/sending';
import type { WeddingState } from '@/core/types';

export interface StatusLabel {
  text: string;
  tone: 'ok' | 'no' | 'sent' | '';
  detail?: string;
}

const NAMES = { queued: 'Queued', sent: 'Sent', delivered: 'Delivered', read: 'Read', failed: 'Failed' } as const;

/** The invite status a host sees on a household. */
export function statusLabel(state: WeddingState, householdId: string): StatusLabel {
  const need = sendNeeded(state, householdId);
  const st = inviteStatus(state, householdId);
  if (st?.status === 'failed' && need === 'invite') return { text: 'Failed', tone: 'no', detail: st.error ?? undefined };
  if (need === 'invite') return { text: 'Not sent', tone: '' };
  if (need === 'invite_update') return { text: 'Update to send', tone: 'sent' };
  if (!st) return { text: 'No functions', tone: '' };
  return { text: NAMES[st.status], tone: st.status === 'read' || st.status === 'delivered' ? 'ok' : st.status === 'failed' ? 'no' : 'sent', detail: st.error ?? undefined };
}
