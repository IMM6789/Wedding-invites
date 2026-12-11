// Fake messenger for tests and local development: records messages instead of sending them.
import type { Messenger, OutgoingTemplate, SendResult } from './types';

export interface FakeSent extends OutgoingTemplate {
  providerId: string;
  at: Date;
}

export class FakeMessenger implements Messenger {
  sent: FakeSent[] = [];
  /** Numbers that behave as if they're not on WhatsApp. */
  notOnWhatsApp = new Set<string>();
  /** Fail the next N sends with a temporary error. */
  transientFailures = 0;
  private n = 0;

  async send(msg: OutgoingTemplate): Promise<SendResult> {
    if (this.transientFailures > 0) {
      this.transientFailures--;
      return { ok: false, error: 'Temporary error, will retry', permanent: false };
    }
    if (this.notOnWhatsApp.has(msg.to)) return { ok: false, error: 'This number is not on WhatsApp', permanent: true };
    const providerId = `fake.${Date.now().toString(36)}.${++this.n}`;
    this.sent.push({ ...msg, providerId, at: new Date() });
    return { ok: true, providerId };
  }
}
