// Meta WhatsApp Cloud API: template messages and status webhooks.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Messenger, OutgoingTemplate, SendResult, StatusUpdate } from './types';

const GRAPH = 'https://graph.facebook.com/v21.0';

/** Error codes where retrying won't help. https://developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes */
const PERMANENT = new Set([131026, 131030, 131051, 131052, 132000, 132001, 132005, 132007, 132012, 132015, 132016, 133010, 100, 190, 10]);

export function describeError(code: number | undefined, fallback: string): string {
  switch (code) {
    case 131026:
      return 'Not on WhatsApp, or they need to update WhatsApp';
    case 131030:
      return 'Number not in the allowed test list';
    case 131049:
      return 'WhatsApp held this message back to protect the recipient; try again later';
    case 131047:
      return 'More than 24 hours since they last messaged';
    case 130429:
    case 131056:
      return 'Sending too fast; will retry';
    case 132001:
      return 'Template not approved yet';
    default:
      return fallback;
  }
}

export class WhatsAppMessenger implements Messenger {
  constructor(
    private opts: { token: string; phoneNumberId: string; language: string; fetch?: typeof fetch },
  ) {}

  async send(msg: OutgoingTemplate): Promise<SendResult> {
    const components: unknown[] = [{ type: 'body', parameters: msg.params.map((text) => ({ type: 'text', text })) }];
    if (msg.template === 'login_code') {
      // Authentication templates carry the code in the copy-code button too.
      components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: msg.params[0] }] });
    }
    const body = {
      messaging_product: 'whatsapp',
      to: msg.to.replace(/^\+/, ''),
      type: 'template',
      template: { name: msg.template, language: { code: this.opts.language }, components },
    };
    let res: Response;
    try {
      res = await (this.opts.fetch ?? fetch)(`${GRAPH}/${this.opts.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.opts.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      return { ok: false, error: `Network error: ${(e as Error).message}`, permanent: false };
    }
    const json = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { code?: number; message?: string; error_data?: { details?: string } };
    };
    if (res.ok && json.messages?.[0]?.id) return { ok: true, providerId: json.messages[0].id };
    const code = json.error?.code;
    const error = describeError(code, json.error?.error_data?.details || json.error?.message || `HTTP ${res.status}`);
    const permanent = code !== undefined ? PERMANENT.has(code) : res.status >= 400 && res.status < 500 && res.status !== 429;
    return { ok: false, error, permanent };
  }
}

/** Check X-Hub-Signature-256 against the app secret. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(header.slice(7), 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Pull message status updates out of a webhook payload. */
export function parseStatusWebhook(payload: unknown): StatusUpdate[] {
  const out: StatusUpdate[] = [];
  const p = payload as { entry?: { changes?: { value?: { statuses?: unknown[] } }[] }[] };
  for (const entry of p?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const raw of change.value?.statuses ?? []) {
        const s = raw as { id?: string; status?: string; timestamp?: string; errors?: { code?: number; title?: string; message?: string }[] };
        if (!s.id || !['sent', 'delivered', 'read', 'failed'].includes(s.status ?? '')) continue;
        const err = s.errors?.[0];
        out.push({
          providerId: s.id,
          status: s.status as StatusUpdate['status'],
          error: err ? describeError(err.code, err.title || err.message || 'Failed') : undefined,
          at: s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date(),
        });
      }
    }
  }
  return out;
}
