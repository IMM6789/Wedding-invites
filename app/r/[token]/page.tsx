import type { Metadata } from 'next';
import { longDate, shortDate } from '@/core/dates';
import { guestCanEdit } from '@/core/rsvp';
import { sortedFunctions } from '@/core/seats';
import type { WeddingState } from '@/core/types';
import { visibleState } from '@/core/visibility';
import { withDb } from '@/server/db';
import { loadState } from '@/server/load';
import { RsvpForm } from '@/ui/rsvp-form';

// Private links: keep them out of search engines and referrer headers.
export const metadata: Metadata = { title: 'Your invite', robots: { index: false, follow: false }, referrer: 'no-referrer' };

async function load(token: string): Promise<{ state: WeddingState; householdId: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return withDb({ kind: 'guest', token }, async (tx) => {
    const [h] = await tx.query(`select id, wedding_id from households where rsvp_token = $1`, [token]);
    if (!h) return null;
    const state = await loadState(tx, h.wedding_id);
    return state ? { state: visibleState(state, { kind: 'guest', householdId: h.id }), householdId: h.id } : null;
  });
}

export default async function GuestRsvp({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await load(token);
  if (!data)
    return (
      <div className="guest">
        <div className="inv">
          <p className="lead">This invite link isn&rsquo;t valid. Please check the link in your WhatsApp message, or contact the family.</p>
        </div>
      </div>
    );
  const { state, householdId } = data;
  const h = state.households.find((x) => x.id === householdId)!;
  const seats = new Map(state.invitations.map((i) => [i.functionId, i.seats]));
  const canEdit = guestCanEdit(state, new Date());
  const answers = Object.fromEntries(state.rsvps.map((r) => [r.functionId, { attending: r.attending, count: r.count }]));
  const functions = sortedFunctions(state.functions).map((f) => ({
    id: f.id,
    name: f.name,
    when: shortDate(f.date),
    time: f.time,
    venue: f.venue,
    dressCode: f.dressCode,
    announcement: f.kind === 'announcement',
    seats: seats.get(f.id) ?? 0,
  }));

  return (
    <div className="guest">
      <div className="inv">
        <p className="small" style={{ textAlign: 'center', letterSpacing: '.02em' }}>
          You&rsquo;re invited to the wedding of
        </p>
        <h1>{state.wedding.couple}</h1>
        <p className="lead">
          Dear {h.name},{' '}
          {canEdit
            ? `please let us know who's coming to each function by ${longDate(state.wedding.rsvpDeadline)}.`
            : `RSVPs closed on ${longDate(state.wedding.rsvpDeadline)}. Here are your answers; to change anything, please contact the family.`}
        </p>
        <RsvpForm target={{ kind: 'guest', token }} functions={functions} initial={answers} note={h.dietaryNote} canEdit={canEdit} submitted={state.rsvps.length > 0} />
      </div>
    </div>
  );
}
