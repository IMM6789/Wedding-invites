import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { FakeMessenger } from './fake';
import { MemoryQueueStore, nextStatus, processQueue, WINDOW_MS } from './queue';
import { parseStatusWebhook, verifySignature, WhatsAppMessenger } from './whatsapp';

const now = new Date('2027-01-10T08:00:00Z');

function queueOf(phones: string[]) {
  const store = new MemoryQueueStore();
  phones.forEach((to, i) => store.add({ id: `m${i}`, to, template: 'invite_warm', params: ['x'] }));
  return store;
}

describe('send queue', () => {
  it('sends everything under the limit', async () => {
    const store = queueOf(['+1', '+2', '+3']);
    const messenger = new FakeMessenger();
    const run = await processQueue({ store, messenger, now, limit: 250 });
    expect(run).toEqual({ sent: 3, failed: 0, retrying: 0, deferred: 0 });
    expect(messenger.sent.map((m) => m.to)).toEqual(['+1', '+2', '+3']);
    expect(store.rows.every((r) => r.status === 'sent' && r.providerId)).toBe(true);
  });

  it('holds back sends past the daily limit and sends them in the next window', async () => {
    const store = queueOf(['+1', '+2', '+3', '+4', '+5']);
    const messenger = new FakeMessenger();
    expect(await processQueue({ store, messenger, now, limit: 3 })).toMatchObject({ sent: 3, deferred: 2 });
    expect(store.rows.filter((r) => r.status === 'queued').map((r) => r.to)).toEqual(['+4', '+5']);

    // Same window: still held.
    const later = new Date(now.getTime() + WINDOW_MS - 1000);
    expect(await processQueue({ store, messenger, now: later, limit: 3 })).toMatchObject({ sent: 0, deferred: 2 });

    // Next window.
    const nextDay = new Date(now.getTime() + WINDOW_MS + 1000);
    expect(await processQueue({ store, messenger, now: nextDay, limit: 3 })).toMatchObject({ sent: 2, deferred: 0 });
    expect(messenger.sent).toHaveLength(5);
  });

  it('counts unique recipients: a second message to someone already reached is not held back', async () => {
    const store = queueOf(['+1', '+2', '+1']);
    const run = await processQueue({ store, messenger: new FakeMessenger(), now, limit: 2 });
    expect(run).toMatchObject({ sent: 3, deferred: 0 });
  });

  it('fails permanently for numbers not on WhatsApp, with the reason', async () => {
    const store = queueOf(['+1', '+2']);
    const messenger = new FakeMessenger();
    messenger.notOnWhatsApp.add('+2');
    expect(await processQueue({ store, messenger, now, limit: 250 })).toMatchObject({ sent: 1, failed: 1 });
    expect(store.rows[1]).toMatchObject({ status: 'failed', error: 'This number is not on WhatsApp' });
  });

  it('retries temporary errors, then gives up', async () => {
    const store = queueOf(['+1']);
    const messenger = new FakeMessenger();
    messenger.transientFailures = 1;
    expect(await processQueue({ store, messenger, now, limit: 250 })).toMatchObject({ retrying: 1 });
    expect(store.rows[0]).toMatchObject({ status: 'queued', attempts: 1 });
    expect(await processQueue({ store, messenger, now, limit: 250 })).toMatchObject({ sent: 1 });

    const store2 = queueOf(['+9']);
    messenger.transientFailures = 3;
    await processQueue({ store: store2, messenger, now, limit: 250, maxAttempts: 3 });
    await processQueue({ store: store2, messenger, now, limit: 250, maxAttempts: 3 });
    expect(await processQueue({ store: store2, messenger, now, limit: 250, maxAttempts: 3 })).toMatchObject({ failed: 1 });
    expect(store2.rows[0].status).toBe('failed');
  });
});

describe('status updates', () => {
  it('moves forward only', () => {
    expect(nextStatus('sent', 'delivered')).toBe('delivered');
    expect(nextStatus('read', 'delivered')).toBe('read');
    expect(nextStatus('queued', 'read')).toBe('read');
    expect(nextStatus('sent', 'failed')).toBe('failed');
    expect(nextStatus('delivered', 'failed')).toBe('delivered');
    expect(nextStatus('failed', 'sent')).toBe('failed');
  });

  it('parses Meta webhook payloads', () => {
    const updates = parseStatusWebhook({
      entry: [{ changes: [{ value: { statuses: [
        { id: 'wamid.1', status: 'delivered', timestamp: '1800000000' },
        { id: 'wamid.2', status: 'failed', timestamp: '1800000001', errors: [{ code: 131026, title: 'Message undeliverable' }] },
        { id: 'wamid.3', status: 'deleted' },
      ] } }] }],
    });
    expect(updates).toEqual([
      { providerId: 'wamid.1', status: 'delivered', error: undefined, at: new Date(1800000000 * 1000) },
      { providerId: 'wamid.2', status: 'failed', error: 'Not on WhatsApp, or they need to update WhatsApp', at: new Date(1800000001 * 1000) },
    ]);
  });

  it('checks webhook signatures', () => {
    const body = '{"a":1}';
    const sig = 'sha256=' + createHmac('sha256', 'secret').update(body).digest('hex');
    expect(verifySignature(body, sig, 'secret')).toBe(true);
    expect(verifySignature(body, sig, 'other')).toBe(false);
    expect(verifySignature(body, null, 'secret')).toBe(false);
  });
});

describe('WhatsApp Cloud API messenger', () => {
  it('sends a template with body parameters and reads the message id', async () => {
    let sent: { url: string; body: any } | null = null;
    const fetchStub = (async (url: string, init: RequestInit) => {
      sent = { url, body: JSON.parse(String(init.body)) };
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.X' }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const m = new WhatsAppMessenger({ token: 't', phoneNumberId: '123', language: 'en', fetch: fetchStub });
    expect(await m.send({ to: '+27825550101', template: 'invite_warm', params: ['A', 'B'] })).toEqual({ ok: true, providerId: 'wamid.X' });
    expect(sent!.url).toContain('/123/messages');
    expect(sent!.body).toMatchObject({
      to: '27825550101',
      template: { name: 'invite_warm', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }] }] },
    });
  });

  it('classifies errors', async () => {
    const reply = (status: number, code: number) =>
      (async () => new Response(JSON.stringify({ error: { code, message: 'x' } }), { status })) as unknown as typeof fetch;
    const send = (f: typeof fetch) => new WhatsAppMessenger({ token: 't', phoneNumberId: '1', language: 'en', fetch: f }).send({ to: '+1', template: 't', params: [] });
    expect(await send(reply(400, 131026))).toMatchObject({ ok: false, permanent: true });
    expect(await send(reply(429, 130429))).toMatchObject({ ok: false, permanent: false });
    expect(await send(reply(500, 131000))).toMatchObject({ ok: false, permanent: false });
  });
});
