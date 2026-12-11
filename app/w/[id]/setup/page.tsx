import { shortDate } from '@/core/dates';
import { displayPhone } from '@/core/phone';
import { inviteFunctions, seatUsage, sortedFunctions } from '@/core/seats';
import { STYLE_LABEL } from '@/core/types';
import { config } from '@/server/config';
import { hostPage } from '@/server/host';
import { AddFunctionForm, AddSideForm, AdminsEditor, FunctionEditor, QuotaCell, SideRow, WeddingForm } from '@/ui/setup';

export const metadata = { title: 'Setup' };

export default async function SetupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await hostPage(id);
  const { state } = p;
  const fns = sortedFunctions(state.functions);

  if (p.viewer.kind !== 'owner') {
    return (
      <>
        <p className="small">The wedding owner manages functions and quotas.</p>
        {fns.map((f) => (
          <div className="card ev" key={f.id}>
            <div className="when">
              {shortDate(f.date)}
              <small>{f.time}</small>
              {f.kind === 'announcement' && <span className="tag sent">Announcement</span>}
            </div>
            <div>
              <h3 style={{ fontSize: 26 }}>{f.name}</h3>
              <div className="small">
                {f.venue}
                {f.dressCode && ` · Dress: ${f.dressCode}`} · {STYLE_LABEL[f.tone]} tone
              </div>
            </div>
          </div>
        ))}
      </>
    );
  }

  const invFns = inviteFunctions(state);
  const used = new Map(state.sides.map((s) => [s.id, new Map(seatUsage(state, s.id).map((u) => [u.functionId, u.used]))]));
  const appUrl = config.appUrl();

  return (
    <>
      <h2 className="section" style={{ marginTop: 0 }}>
        Wedding
      </h2>
      <WeddingForm weddingId={id} initial={{ couple: state.wedding.couple, deadline: state.wedding.rsvpDeadline, style: state.wedding.greetingStyle }} />
      <p className="small">Guests can change their RSVP until the end of the deadline day (South African time). RSVP links start with {appUrl}/r/…</p>

      <h2 className="section">Functions</h2>
      {fns.map((f) => (
        <FunctionEditor
          key={f.id}
          weddingId={id}
          id={f.id}
          initial={{ name: f.name, date: f.date ?? '', time: f.time, venue: f.venue, dressCode: f.dressCode, kind: f.kind, tone: f.tone }}
        />
      ))}
      <AddFunctionForm weddingId={id} />

      <h2 className="section">Sides</h2>
      <div className="card">
        {state.sides.map((s) => (
          <SideRow key={s.id} weddingId={id} id={s.id} name={s.name} guests={state.households.filter((h) => h.sideId === s.id || h.alsoListedBy.includes(s.id)).length} />
        ))}
        <AddSideForm weddingId={id} />
      </div>

      <h2 className="section">Seat quotas</h2>
      <p className="small">The number of seats each side agreed for each function. Sides are warned when they go over, never blocked. Only you can change these.</p>
      {invFns.length ? (
        <div className="card scroll">
          <table className="grid">
            <thead>
              <tr>
                <th>Side</th>
                {invFns.map((f) => (
                  <th key={f.id}>{f.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.sides.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  {invFns.map((f) => (
                    <td key={f.id}>
                      <QuotaCell
                        weddingId={id}
                        sideId={s.id}
                        functionId={f.id}
                        value={state.quotas.find((q) => q.sideId === s.id && q.functionId === f.id)?.seats ?? null}
                        used={used.get(s.id)?.get(f.id) ?? 0}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="small">Add an invite function to set quotas.</p>
      )}

      <h2 className="section">Side admins</h2>
      <p className="small">
        Admins log in with their WhatsApp number. They see their own side&rsquo;s guests in full and only the numbers for other sides.
      </p>
      {state.sides.map((s) => (
        <div className="card" key={s.id}>
          <div className="g-name" style={{ marginBottom: 6 }}>
            {s.name}
          </div>
          <AdminsEditor
            weddingId={id}
            sideId={s.id}
            phones={state.admins.filter((a) => a.sideId === s.id).map((a) => ({ e164: a.phone, display: displayPhone(a.phone) }))}
          />
        </div>
      ))}
    </>
  );
}
