import { notFound } from 'next/navigation';
import Link from 'next/link';
import { TEMPLATES } from '@/core/templates';
import { withDb } from '@/server/db';
import { requireAccount } from '@/server/host';

export const metadata = { title: 'Operator' };

export default async function OperatorPage() {
  const account = await requireAccount();
  if (!account.isOperator) notFound();
  const rows = await withDb({ kind: 'system' }, (tx) =>
    tx.query(
      `select w.id, w.couple, w.created_at, a.phone as owner_phone,
         (select count(*)::int from households h where h.wedding_id = w.id) as households,
         (select coalesce(sum(size), 0)::int from households h where h.wedding_id = w.id) as guests,
         (select count(*)::int from messages m where m.wedding_id = w.id and m.sent_at is not null) as sent,
         (select count(*)::int from messages m where m.wedding_id = w.id and m.status = 'queued') as queued,
         (select count(*)::int from messages m where m.wedding_id = w.id and m.status = 'failed') as failed,
         (select coalesce(json_object_agg(kind, n), '{}'::json) from (select kind, count(*) as n from messages m where m.wedding_id = w.id and m.sent_at is not null group by kind) k) as by_kind
       from weddings w join accounts a on a.id = w.owner_id order by w.created_at desc`,
    ),
  );
  const [logins] = await withDb({ kind: 'system' }, (tx) => tx.query(`select count(*)::int as n from messages where kind = 'login_code' and sent_at is not null`));
  return (
    <main className="wrap">
      <p className="small">
        <Link href="/">← Home</Link>
      </p>
      <h1 style={{ fontSize: 40 }}>Operator</h1>
      <p className="small">Pilot weddings are free. Messages sent drive WhatsApp cost; login codes sent: {logins.n}.</p>
      <div className="card scroll">
        <table className="grid">
          <thead>
            <tr>
              <th>Wedding</th>
              <th>Owner</th>
              <th>Households</th>
              <th>Guests</th>
              <th>Sent</th>
              <th>By kind</th>
              <th>Queued</th>
              <th>Failed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const kinds = typeof r.by_kind === 'string' ? JSON.parse(r.by_kind) : r.by_kind;
              return (
                <tr key={r.id}>
                  <td>{r.couple}</td>
                  <td>{r.owner_phone}</td>
                  <td>{r.households}</td>
                  <td>{r.guests}</td>
                  <td>{r.sent}</td>
                  <td className="small">
                    {Object.entries(kinds)
                      .map(([k, n]) => `${k} ${n}`)
                      .join(', ') || '-'}
                  </td>
                  <td>{r.queued}</td>
                  <td>{r.failed}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2 className="section">WhatsApp templates</h2>
      <p className="small">Submit each of these to Meta under the same name. Body text must match exactly. Language: {process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en'}.</p>
      {Object.values(TEMPLATES).map((t) => (
        <div className="card" key={t.name}>
          <div className="g-head">
            <b>{t.name}</b>
            <span className="tag">{t.category}</span>
          </div>
          <div className="msg">{t.body}</div>
          <div className="small">
            Variables: {t.params.map((p, i) => `{{${i + 1}}} ${p}`).join(' · ')}
          </div>
          <div className="small">Example: {t.example.join(' | ')}</div>
        </div>
      ))}
    </main>
  );
}
