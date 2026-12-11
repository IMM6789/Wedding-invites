// Load a wedding from the database into the core's WeddingState.
// Under a host or guest scope, row-level security decides which rows come back.
import type { Household, Message, Viewer, WeddingState } from '@/core/types';
import { iso, type Tx } from './db';

export async function loadState(tx: Tx, weddingId: string): Promise<WeddingState | null> {
  const [w] = await tx.query(
    'select id, couple, rsvp_deadline::text as rsvp_deadline, greeting_style, owner_id from weddings where id = $1',
    [weddingId],
  );
  if (!w) return null;
  const [functions, sides, quotas, admins, households, invitations, rsvps, messages] = await Promise.all([
    tx.query(
      `select id, name, date::text as date, time, venue, dress_code, kind, tone from functions where wedding_id = $1 order by date nulls last, time, created_at`,
      [weddingId],
    ),
    tx.query('select id, name, created_at from sides where wedding_id = $1 order by created_at, id', [weddingId]),
    tx.query('select q.side_id, q.function_id, q.seats from quotas q join sides s on s.id = q.side_id where s.wedding_id = $1', [weddingId]),
    tx.query('select a.side_id, a.phone from side_admins a join sides s on s.id = a.side_id where s.wedding_id = $1 order by a.created_at', [weddingId]),
    tx.query(
      `select h.id, h.side_id, h.name, h.phone, h.size, h.rsvp_token, h.dietary_note, h.created_at,
         (select coalesce(json_agg(l.side_id order by l.created_at), '[]'::json) from household_listings l where l.household_id = h.id) as listed
       from households h where h.wedding_id = $1 order by h.created_at, h.id`,
      [weddingId],
    ),
    tx.query('select i.household_id, i.function_id, i.seats from invitations i join households h on h.id = i.household_id where h.wedding_id = $1', [weddingId]),
    tx.query(
      `select r.household_id, r.function_id, r.attending, r.count, r.updated_at, r.updated_by
       from rsvps r join households h on h.id = r.household_id where h.wedding_id = $1`,
      [weddingId],
    ),
    tx.query(
      `select id, household_id, kind, template, status, error, covers, created_at from messages
       where wedding_id = $1 and household_id is not null and kind <> 'login_code' order by created_at`,
      [weddingId],
    ),
  ]);

  return {
    wedding: { id: w.id, couple: w.couple, rsvpDeadline: w.rsvp_deadline, greetingStyle: w.greeting_style, ownerId: w.owner_id },
    functions: functions.map((f) => ({
      id: f.id,
      name: f.name,
      date: f.date,
      time: f.time,
      venue: f.venue,
      dressCode: f.dress_code,
      kind: f.kind,
      tone: f.tone,
    })),
    sides: sides.map((s) => ({ id: s.id, name: s.name, createdAt: iso(s.created_at) })),
    quotas: quotas.map((q) => ({ sideId: q.side_id, functionId: q.function_id, seats: q.seats })),
    admins: admins.map((a) => ({ sideId: a.side_id, phone: a.phone })),
    households: households.map(
      (h): Household => ({
        id: h.id,
        sideId: h.side_id,
        alsoListedBy: typeof h.listed === 'string' ? JSON.parse(h.listed) : h.listed,
        name: h.name,
        phone: h.phone,
        size: h.size,
        token: h.rsvp_token,
        dietaryNote: h.dietary_note,
        createdAt: iso(h.created_at),
      }),
    ),
    invitations: invitations.map((i) => ({ householdId: i.household_id, functionId: i.function_id, seats: i.seats })),
    rsvps: rsvps.map((r) => ({
      householdId: r.household_id,
      functionId: r.function_id,
      attending: r.attending,
      count: r.count,
      updatedAt: iso(r.updated_at),
      updatedBy: r.updated_by,
    })),
    messages: messages.map(
      (m): Message => ({
        id: m.id,
        householdId: m.household_id,
        kind: m.kind,
        template: m.template,
        status: m.status,
        error: m.error,
        covers: typeof m.covers === 'string' ? JSON.parse(m.covers) : m.covers,
        createdAt: iso(m.created_at),
      }),
    ),
  };
}

/** Who this account is in this wedding: owner, admin of some sides, or nobody (null). */
export async function viewerFor(tx: Tx, accountId: string, weddingId: string): Promise<Viewer | null> {
  const rows = await tx.query<{ owner: boolean; side_ids: string[] | string }>(
    `select (w.owner_id = $1) as owner,
       (select coalesce(json_agg(sa.side_id), '[]'::json) from side_admins sa
          join sides s on s.id = sa.side_id join accounts a on a.phone = sa.phone
          where s.wedding_id = w.id and a.id = $1) as side_ids
     from weddings w where w.id = $2`,
    [accountId, weddingId],
  );
  const r = rows[0];
  if (!r) return null;
  if (r.owner) return { kind: 'owner' };
  const sideIds: string[] = typeof r.side_ids === 'string' ? JSON.parse(r.side_ids) : r.side_ids;
  return sideIds.length ? { kind: 'admin', sideIds } : null;
}

/** Weddings an account owns or helps run. */
export async function weddingsFor(tx: Tx, accountId: string) {
  return tx.query<{ id: string; couple: string; rsvp_deadline: string; owner: boolean }>(
    `select w.id, w.couple, w.rsvp_deadline::text as rsvp_deadline, (w.owner_id = $1) as owner from weddings w
     where w.owner_id = $1 or exists (
       select 1 from side_admins sa join sides s on s.id = sa.side_id join accounts a on a.phone = sa.phone
       where s.wedding_id = w.id and a.id = $1)
     order by w.created_at desc`,
    [accountId],
  );
}
