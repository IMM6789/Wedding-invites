import Link from 'next/link';
import { notFound } from 'next/navigation';
import { shortDate } from '@/core/dates';
import { displayPhone } from '@/core/phone';
import { sortedFunctions } from '@/core/seats';
import { hostPage } from '@/server/host';
import { RsvpForm } from '@/ui/rsvp-form';

export const metadata = { title: 'Edit RSVP' };

export default async function HostRsvp({ params }: { params: Promise<{ id: string; hid: string }> }) {
  const { id, hid } = await params;
  const { state } = await hostPage(id);
  const h = state.households.find((x) => x.id === hid);
  if (!h) notFound();
  const seats = new Map(state.invitations.filter((i) => i.householdId === h.id).map((i) => [i.functionId, i.seats]));
  const answers = Object.fromEntries(state.rsvps.filter((r) => r.householdId === h.id).map((r) => [r.functionId, { attending: r.attending, count: r.count }]));
  const functions = sortedFunctions(state.functions)
    .filter((f) => f.kind === 'announcement' || seats.has(f.id))
    .map((f) => ({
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
    <div style={{ maxWidth: 560 }}>
      <p className="small">
        <Link href={`/w/${id}/responses`}>← Responses</Link>
      </p>
      <h2 className="section" style={{ marginTop: 0 }}>
        {h.name}
      </h2>
      <p className="small">
        {displayPhone(h.phone)} · household of {h.size}. Record answers given by phone or in person. Hosts can edit after the deadline too.
      </p>
      <RsvpForm target={{ kind: 'host', weddingId: id, householdId: h.id }} functions={functions} initial={answers} note={h.dietaryNote} canEdit submitted={Object.keys(answers).length > 0} />
    </div>
  );
}
