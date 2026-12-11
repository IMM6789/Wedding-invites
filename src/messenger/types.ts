// Messenger: send a template message to a phone number; status updates come back by webhook.
import type { MessageStatus } from '@/core/types';

export interface OutgoingTemplate {
  /** E.164 */
  to: string;
  template: string;
  params: string[];
}

export type SendResult =
  | { ok: true; providerId: string }
  | { ok: false; error: string; /** true when retrying won't help (e.g. not on WhatsApp) */ permanent: boolean };

export interface Messenger {
  send(msg: OutgoingTemplate): Promise<SendResult>;
}

export interface StatusUpdate {
  providerId: string;
  status: Exclude<MessageStatus, 'queued'>;
  error?: string;
  at: Date;
}
