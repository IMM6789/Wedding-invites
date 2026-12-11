// Send queue: respects the WhatsApp messaging limit (unique recipients per rolling 24 hours).
// Anything over the limit stays queued and goes out when the window allows.
import type { MessageStatus } from '@/core/types';
import type { Messenger } from './types';

export interface QueuedMessage {
  id: string;
  to: string;
  template: string;
  params: string[];
  attempts: number;
}

export interface QueueStore {
  /** Queued messages, oldest first. */
  queued(): Promise<QueuedMessage[]>;
  /** Phone numbers that were sent a message at or after `since`. */
  recipientsSince(since: Date): Promise<Set<string>>;
  markSent(id: string, providerId: string, at: Date): Promise<void>;
  markRetry(id: string, attempts: number, error: string): Promise<void>;
  markFailed(id: string, error: string, at: Date): Promise<void>;
}

export interface QueueOptions {
  store: QueueStore;
  messenger: Messenger;
  now: Date;
  /** Unique recipients per rolling 24 hours. */
  limit: number;
  maxAttempts?: number;
}

export interface QueueRun {
  sent: number;
  failed: number;
  retrying: number;
  /** Still queued because the daily limit is reached. */
  deferred: number;
}

export const WINDOW_MS = 24 * 60 * 60 * 1000;

export async function processQueue({ store, messenger, now, limit, maxAttempts = 3 }: QueueOptions): Promise<QueueRun> {
  const recipients = await store.recipientsSince(new Date(now.getTime() - WINDOW_MS));
  const run: QueueRun = { sent: 0, failed: 0, retrying: 0, deferred: 0 };
  for (const m of await store.queued()) {
    // Messaging someone already reached in this window doesn't use up the limit.
    if (!recipients.has(m.to) && recipients.size >= limit) {
      run.deferred++;
      continue;
    }
    const r = await messenger.send({ to: m.to, template: m.template, params: m.params });
    if (r.ok) {
      recipients.add(m.to);
      await store.markSent(m.id, r.providerId, now);
      run.sent++;
    } else if (r.permanent || m.attempts + 1 >= maxAttempts) {
      await store.markFailed(m.id, r.error, now);
      run.failed++;
    } else {
      await store.markRetry(m.id, m.attempts + 1, r.error);
      run.retrying++;
    }
  }
  return run;
}

const RANK: Record<MessageStatus, number> = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 };

/** Webhooks can arrive out of order: never move a message backwards (read stays read). */
export function nextStatus(current: MessageStatus, incoming: MessageStatus): MessageStatus {
  if (incoming === 'failed') return current === 'read' || current === 'delivered' ? current : 'failed';
  if (current === 'failed') return current;
  return RANK[incoming] > RANK[current] ? incoming : current;
}

/** In-memory store, for tests. */
export class MemoryQueueStore implements QueueStore {
  rows: (QueuedMessage & { status: MessageStatus; providerId?: string; error?: string; sentAt?: Date })[] = [];
  history: { to: string; at: Date }[] = [];

  add(m: Omit<QueuedMessage, 'attempts'>) {
    this.rows.push({ ...m, attempts: 0, status: 'queued' });
  }
  async queued() {
    return this.rows.filter((r) => r.status === 'queued').map(({ id, to, template, params, attempts }) => ({ id, to, template, params, attempts }));
  }
  async recipientsSince(since: Date) {
    return new Set(this.history.filter((h) => h.at >= since).map((h) => h.to));
  }
  async markSent(id: string, providerId: string, at: Date) {
    const r = this.rows.find((x) => x.id === id)!;
    Object.assign(r, { status: 'sent', providerId, sentAt: at });
    this.history.push({ to: r.to, at });
  }
  async markRetry(id: string, attempts: number, error: string) {
    Object.assign(this.rows.find((x) => x.id === id)!, { attempts, error });
  }
  async markFailed(id: string, error: string) {
    Object.assign(this.rows.find((x) => x.id === id)!, { status: 'failed', error });
  }
}
