import Link from 'next/link';
import { displayPhone } from '@/core/phone';
import { inviteFunctions, quotaWarnings, seatUsage } from '@/core/seats';
import { inviteStatus, sendNeeded } from '@/core/sending';
import { canManageSide } from '@/core/visibility';
import { hostPage, mySides } from '@/server/host';
import { AddHousehold, HouseholdCard, ImportHouseholds, SideBulk } from '@/ui/guests';
import { pickSide, SidePicker } from '@/ui/side-picker';
import { statusLabel } from '@/ui/status';

export const metadata = { title: 'Guests' };

type Search = { side?: string; q?: string; fn?: string; status?: string };

export default async function GuestsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const { id } = await params;
  const sp = await searchParams;
  const p = await hostPage(id);
  const { state } = p;
  const sides = mySides(p);
  const side = pickSide(sides, sp.side);
  const fns = inviteFunctions(state);
  if (!side) return <p className="empty">You don&rsquo;t manage any side of this wedding.</p>;
  if (!fns.length)
    return (
      <div className="empty">
        No functions yet.{' '}
        {p.viewer.kind === 'owner' ? <Link href={`/w/${id}/setup`}>Add the wedding week&rsquo;s functions</Link> : 'Ask the owner to add the functions.'}
      </div>
    );

  const usage = new Map(seatUsage(state, side.id).map((u) => [u.functionId, u]));
  const warnings = quotaWarnings(state, side.id);
  const onSide = state.households.filter((h) => h.sideId === side.id || h.alsoListedBy.includes(side.id));
  const q = (sp.q ?? '').trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const list = onSide.filter((h) => {
    if (q && !h.name.toLowerCase().includes(q) && !(digits.length >= 3 && (h.phone + displayPhone(h.phone).replace(/\D/g, '')).includes(digits))) return false;
    const inv = state.invitations.filter((i) => i.householdId === h.id && (!sp.fn || i.functionId === sp.fn));
    if (sp.fn && !inv.length) return false;
    const rs = state.rsvps.filter((r) => r.householdId === h.id && (!sp.fn || r.functionId === sp.fn));
    switch (sp.status) {
      case 'unsent':
        return sendNeeded(state, h.id) !== null;
      case 'pending':
        return inv.some((i) => !rs.some((r) => r.functionId === i.functionId));
      case 'attending':
        return rs.some((r) => r.attending);
      case 'declined':
        return rs.some((r) => !r.attending);
      case 'failed':
        return inviteStatus(state, h.id)?.status === 'failed';
      default:
        return true;
    }
  });
  const sideName = new Map(state.sides.map((s) => [s.id, s.name]));
  const filtered = !!(q || sp.fn || sp.status);

  return (
    <>
      <SidePicker sides={sides} current={side.id} href={(s) => `/w/${id}/guests?side=${s}`} />
      {warnings.map((w) => (
        <div className="warn" key={w.functionId}>
          {w.text} You can carry on; ask the owner if the families have agreed on more.
        </div>
      ))}
      <div className="sum">
        {fns.map((f) => {
          const u = usage.get(f.id)!;
          const pct = u.quota ? Math.min(100, (u.used / u.quota) * 100) : u.used ? 100 : 0;
          return (
            <div className="card" key={f.id}>
              <b>
                {u.used}
                {u.quota !== null && <span className="small"> / {u.quota}</span>}
              </b>
              <span className="small">{f.name} seats</span>
              {u.quota !== null && (
                <div className={`quota${u.over ? ' over' : ''}`} title={`${u.used} of ${u.quota} seats`}>
                  <i style={{ width: `${pct}%` }} />
                </div>
              )}
              {u.quota === null && <div className="small">No quota set</div>}
              <SideBulk weddingId={id} sideId={side.id} functionId={f.id} name={f.name} />
            </div>
          );
        })}
      </div>

      <AddHousehold weddingId={id} sideId={side.id} />
      <ImportHouseholds weddingId={id} sideId={side.id} />

      <form className="bar" method="get">
        <input type="hidden" name="side" value={side.id} />
        <input className="in" name="q" defaultValue={sp.q} placeholder="Search name or number" style={{ flex: '1 1 200px', width: 'auto' }} />
        <select className="in" name="fn" defaultValue={sp.fn ?? ''} aria-label="Function">
          <option value="">All functions</option>
          {fns.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select className="in" name="status" defaultValue={sp.status ?? ''} aria-label="Status">
          <option value="">Any status</option>
          <option value="unsent">Not sent yet</option>
          <option value="pending">Not replied</option>
          <option value="attending">Attending</option>
          <option value="declined">Declined</option>
          <option value="failed">Send failed</option>
        </select>
        <button className="btn alt">Filter</button>
        {filtered && (
          <Link className="small" href={`/w/${id}/guests?side=${side.id}`}>
            Clear
          </Link>
        )}
      </form>
      <p className="small">
        {list.length} of {onSide.length} households · {onSide.reduce((a, h) => a + h.size, 0)} people on {side.name}&rsquo;s list
      </p>

      {list.map((h) => {
        const inv = Object.fromEntries(state.invitations.filter((i) => i.householdId === h.id).map((i) => [i.functionId, i.seats]));
        const owned = h.sideId === side.id;
        return (
          <HouseholdCard
            key={h.id}
            weddingId={id}
            household={{ id: h.id, name: h.name, phone: displayPhone(h.phone), size: h.size }}
            functions={fns.map((f) => ({ id: f.id, name: f.name }))}
            invited={inv}
            status={statusLabel(state, h.id)}
            shared={
              owned
                ? h.alsoListedBy.length
                  ? `Also on ${h.alsoListedBy.map((s) => sideName.get(s)).join(', ')}'s list`
                  : null
                : `On ${sideName.get(h.sideId)}'s list too; seats count there`
            }
            removeLabel={owned || canManageSide(p.viewer, h.sideId) ? 'Remove' : 'Take off our list'}
          />
        );
      })}
      {!list.length && <div className="empty">{onSide.length ? 'No households match.' : 'No guests yet. Add a household above or import a list.'}</div>}
    </>
  );
}
