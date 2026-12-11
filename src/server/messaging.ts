// Sending: queue composed messages, drain the queue within the messaging limit, apply status webhooks.
import type { Composed } from '@/core/compose';
import type { Household } from '@/core/types';
import { FakeMessenger } from '@/messenger/fake';
import { nextStatus, processQueue, WINDOW_MS, type QueueRun, type QueueStore } from '@/messenger/queue';
import type { Messenger, StatusUpdate } from '@/messenger/types';
import { WhatsAppMessenger } from '@/messenger/whatsapp';
import { config } from './config';
import { withDb, type Tx } from './db';

const g = globalThis as unknown as { __messenger?: Messenger };

export function messenger(): Messenger {
  if (!g.__messenger) {
    if (config.messenger() === 'whatsapp') {
      const token = process.env.WHATSAPP_TOKEN;
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      if (!token || !phoneNumberId) throw new Error('WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID must be set when MESSENGER=whatsapp');
      g.__messenger = new WhatsAppMessenger({ token, phoneNumberId, language: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' });
    } else {
      g.__messenger = new FakeMessenger();
    }
  }
  return g.__messenger;
}

/** Queue a composed message for a household. Runs in the caller's (host) transaction, under RLS. */
export async function enqueue(tx: Tx, weddingId: string, h: Pick<Household, 'id' | 'phone'>, m: Composed) {
  await tx.query(
    `insert into messages (id, wedding_id, household_id, phone, kind, template, params, covers)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
    [crypto.randomUUID(), weddingId, h.id, h.phone, m.kind, m.template, JSON.stringify(m.params), m.covers ? JSON.stringify(m.covers) : null],
  );
}

function dbStore(tx: Tx): QueueStore {
  return {
    async queued() {
      const rows = await tx.query(
        `select id, phone, template, params, attempts from messages where status = 'queued' order by created_at, id limit 200`,
      );
      return rows.map((r) => ({ id: r.id, to: r.phone, template: r.template, params: typeof r.params === 'string' ? JSON.parse(r.params) : r.params, attempts: r.attempts }));
    },
    async recipientsSince(since) {
      const rows = await tx.query(`select distinct phone from messages where sent_at >= $1`, [since]);
      return new Set(rows.map((r) => r.phone));
    },
    async markSent(id, providerId, at) {
      await tx.query(`update messages set status = 'sent', provider_id = $2, sent_at = $3, error = null where id = $1`, [id, providerId, at]);
    },
    async markRetry(id, attempts, error) {
      await tx.query(`update messages set attempts = $2, error = $3 where id = $1`, [id, attempts, error]);
    },
    async markFailed(id, error, at) {
      await tx.query(`update messages set status = 'failed', error = $2, failed_at = $3 where id = $1`, [id, error, at]);
    },
  };
}

/**
 * Send whatever the messaging limit allows. One run at a time (advisory lock); anything over
 * the limit stays queued for the next run (the cron job, or the next send).
 */
export async function drainQueue(now = new Date()): Promise<QueueRun | null> {
  return withDb({ kind: 'system' }, async (tx) => {
    const [lock] = await tx.query<{ ok: boolean }>('select pg_try_advisory_xact_lock(918273) as ok');
    if (!lock.ok) return null;
    return processQueue({ store: dbStore(tx), messenger: messenger(), now, limit: config.messagingLimit() });
  });
}

export async function applyStatusUpdates(updates: StatusUpdate[]) {
  if (!updates.length) return;
  await withDb({ kind: 'system' }, async (tx) => {
    for (const u of updates) {
      const [m] = await tx.query(`select id, status from messages where provider_id = $1`, [u.providerId]);
      if (!m) continue;
      const status = nextStatus(m.status, u.status);
      if (status === m.status) continue;
      const col = ({ sent: 'sent_at', delivered: 'delivered_at', read: 'read_at', failed: 'failed_at' } as const)[status as 'sent'];
      await tx.query(`update messages set status = $2, ${col} = coalesce(${col}, $3), error = coalesce($4, error) where id = $1`, [
        m.id,
        status,
        u.at,
        status === 'failed' ? u.error ?? 'Failed' : null,
      ]);
    }
  });
}

export interface QueueSummary {
  limit: number;
  usedToday: number;
  queued: number;
}

export async function queueSummary(weddingId: string): Promise<QueueSummary> {
  return withDb({ kind: 'system' }, async (tx) => {
    const since = new Date(Date.now() - WINDOW_MS);
    const [used] = await tx.query(`select count(distinct phone)::int as n from messages where sent_at >= $1`, [since]);
    const [q] = await tx.query(`select count(*)::int as n from messages where status = 'queued' and wedding_id = $1`, [weddingId]);
    return { limit: config.messagingLimit(), usedToday: used.n, queued: q.n };
  });
}

/** Messages the fake messenger has "sent" (local development only). */
export function fakeOutbox() {
  const m = messenger();
  return m instanceof FakeMessenger ? m.sent : null;
}
