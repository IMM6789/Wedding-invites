// Local development only: what the fake messenger "sent", so you can follow RSVP links.
import { notFound } from 'next/navigation';
import { renderTemplate, TEMPLATES, type TemplateName } from '@/core/templates';
import { displayPhone } from '@/core/phone';
import { config } from '@/server/config';
import { withDb } from '@/server/db';

export const metadata = { title: 'Dev outbox', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Outbox() {
  if (process.env.NODE_ENV === 'production' || config.messenger() !== 'fake') notFound();
  const rows = await withDb({ kind: 'system' }, (tx) =>
    tx.query(`select id, phone, kind, template, params, status, error, created_at from messages where kind <> 'login_code' order by created_at desc limit 100`),
  );
  return (
    <main className="wrap">
      <h1 style={{ fontSize: 40 }}>Dev outbox</h1>
      <p className="small">Messages recorded by the fake messenger (newest first). Set MESSENGER=whatsapp to send for real.</p>
      {rows.map((r) => {
        const params = typeof r.params === 'string' ? JSON.parse(r.params) : r.params;
        const text = r.template in TEMPLATES ? renderTemplate(r.template as TemplateName, params) : JSON.stringify(params);
        const link = /https?:\/\/\S+\/r\/[\w-]+/.exec(text)?.[0];
        return (
          <div className="card" key={r.id}>
            <div className="g-head">
              <b>
                {displayPhone(r.phone)} · {r.kind}
              </b>
              <span className="tag">{r.status}</span>
            </div>
            <div className="msg">{text}</div>
            {link && (
              <a className="btn alt sm" href={link.replace(/^https?:\/\/[^/]+/, '')}>
                Open RSVP link
              </a>
            )}
          </div>
        );
      })}
      {!rows.length && <p className="empty">Nothing sent yet.</p>}
    </main>
  );
}
