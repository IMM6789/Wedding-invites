// Meta WhatsApp Cloud API webhook: delivery, read and failure updates for sent messages.
import { parseStatusWebhook, verifySignature } from '@/messenger/whatsapp';
import { applyStatusUpdates } from '@/server/messaging';

/** Meta's one-time verification handshake when you register the webhook URL. */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && u.get('hub.mode') === 'subscribe' && u.get('hub.verify_token') === expected) {
    return new Response(u.get('hub.challenge') ?? '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (secret) {
    if (!verifySignature(raw, req.headers.get('x-hub-signature-256'), secret)) return new Response('Bad signature', { status: 401 });
  } else if (process.env.NODE_ENV === 'production') {
    return new Response('WHATSAPP_APP_SECRET is not set', { status: 500 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('Bad JSON', { status: 400 });
  }
  await applyStatusUpdates(parseStatusWebhook(payload));
  return new Response('OK');
}
