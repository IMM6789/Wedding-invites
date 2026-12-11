import Link from 'next/link';
import { shortDate } from '@/core/dates';
import { inviteFunctions } from '@/core/seats';
import { coveredFunctions } from '@/core/sending';
import { hostPage, mySides } from '@/server/host';

export const metadata = { title: 'Responses' };

export default async function ResponsesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await hostPage(id);
  const { state, counts } = p;
  const mine = new Set(mySides(p).map((s) => s.id));
  const sideName = new Map(state.sides.map((s) => [s.id, s.name]));
  const fns = inviteFunctions(state);
  if (!fns.length) return <div className="empty">No functions yet.</div>;

  return (
    <>
      <div className="bar">
        <a className="btn gold" href={`/w/${id}/export?type=answers`}>
          Download guest answers (CSV)
        </a>
        <a className="btn alt" href={`/w/${id}/export?type=headcounts`}>
          Download headcounts (CSV)
        </a>
      </div>
      {fns.map((f) => {
        const t = counts.total[f.id];
        const total = t.seats || 1;
        const rows = state.households
          .map((h) => ({ h, inv: state.invitations.find((i) => i.householdId === h.id && i.functionId === f.id) }))
          .filter((x) => x.inv);
        return (
          <div className="card" key={f.id}>
            <div className="g-head">
              <div>
                <h2 style={{ fontSize: 30 }}>{f.name}</h2>
                <div className="small">
                  {shortDate(f.date)}
                  {f.time && `, ${f.time}`}
                  {f.venue && ` · ${f.venue}`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="big">{t.confirmed}</div>
                <div className="small">coming, of {t.seats} seats</div>
              </div>
            </div>
            <div className="meter" role="img" aria-label={`${t.confirmed} coming, ${t.declined} declined, ${t.pending} pending`}>
              <i style={{ width: `${(t.confirmed / total) * 100}%`, background: 'var(--ok)' }} />
              <i style={{ width: `${(t.declined / total) * 100}%`, background: 'var(--rose)' }} />
            </div>
            <div className="small">
              {t.confirmed} coming · {t.declined} seats declined · {t.pending} seats pending · {t.households} households
            </div>
            <div className="scroll" style={{ marginTop: 8 }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Side</th>
                    <th>Households</th>
                    <th>Seats</th>
                    <th>Coming</th>
                    <th>Declined</th>
                    <th>Pending</th>
                  </tr>
                </thead>
                <tbody>
                  {state.sides.map((s) => {
                    const c = counts.bySide[s.id]?.[f.id];
                    return c ? (
                      <tr key={s.id}>
                        <td>{s.name}</td>
                        <td>{c.households}</td>
                        <td>{c.seats}</td>
                        <td>{c.confirmed}</td>
                        <td>{c.declined}</td>
                        <td>{c.pending}</td>
                      </tr>
                    ) : null;
                  })}
                </tbody>
              </table>
            </div>
            {rows.length > 0 && (
              <details style={{ marginTop: 8 }}>
                <summary className="small" style={{ cursor: 'pointer' }}>
                  {p.viewer.kind === 'owner' ? 'Guest answers' : 'Your guests’ answers'} ({rows.length})
                </summary>
                <div className="rows">
                  {rows.map(({ h, inv }) => {
                    const r = state.rsvps.find((x) => x.householdId === h.id && x.functionId === f.id);
                    const told = coveredFunctions(state, h.id).has(f.id);
                    return (
                      <div key={h.id}>
                        <span>
                          <Link href={`/w/${id}/households/${h.id}`}>{h.name}</Link>
                          <span className="small">
                            {' '}
                            · {sideName.get(h.sideId)}
                            {!mine.has(h.sideId) && p.viewer.kind !== 'owner' ? ' (shared)' : ''} · {inv!.seats} seat{inv!.seats === 1 ? '' : 's'}
                            {h.dietaryNote && ` · ${h.dietaryNote}`}
                          </span>
                        </span>
                        {r?.attending ? (
                          <span className="tag ok">Coming · {r.count}</span>
                        ) : r ? (
                          <span className="tag no">Declined</span>
                        ) : told ? (
                          <span className="tag">Awaiting</span>
                        ) : (
                          <span className="tag">Not sent</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
          </div>
        );
      })}
    </>
  );
}
