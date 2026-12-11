'use server';
// Server actions. Each checks the core's permission rules, then writes under row-level security.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { changeImpact, removalImpact, toldAbout } from '@/core/changes';
import { compose } from '@/core/compose';
import { isValidDate } from '@/core/dates';
import { checkNewHousehold, clampSeats, MAX_HOUSEHOLD_SIZE, parseImport, resizeHousehold } from '@/core/households';
import { normalizePhone } from '@/core/phone';
import { applyRsvp, type RsvpAnswer } from '@/core/rsvp';
import { quotaWarnings } from '@/core/seats';
import { reminderTargets, sendNeeded } from '@/core/sending';
import { STYLES, type Style, type Viewer, type WeddingFunction, type WeddingState } from '@/core/types';
import { canEditSetup, canManageHousehold, canManageSide } from '@/core/visibility';
import { currentAccount, logout, newRsvpToken, requestLoginCode, verifyLoginCode } from './auth';
import { config } from './config';
import { withDb, type Tx } from './db';
import { loadState, viewerFor } from './load';
import { drainQueue, enqueue } from './messaging';

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

class UserError extends Error {}
const fail = (msg: string): never => {
  throw new UserError(msg);
};

function friendly(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const msg = (e as Error)?.message ?? '';
  if (/row-level security|permission denied/i.test(msg)) return "You don't have permission to do that.";
  if (/households_wedding_id_phone_key|duplicate key.*phone/i.test(msg)) return 'That number is already on the guest list.';
  if (/Seats exceed|More people than seats|Guests can only/i.test(msg)) return msg.replace(/^.*?: /, '');
  console.error(e);
  return 'Something went wrong. Please try again.';
}

async function attempt<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if ((e as { digest?: string })?.digest?.startsWith('NEXT_')) throw e; // redirect() / notFound()
    return { ok: false, error: friendly(e) };
  }
}

interface Ctx {
  accountId: string;
  viewer: Viewer;
  tx: Tx;
  state: WeddingState;
}

/** Run as the logged-in host, under row-level security, with the wedding loaded. */
async function asHost<T>(weddingId: string, fn: (c: Ctx) => Promise<T>): Promise<T> {
  const account = await currentAccount();
  if (!account) fail('Your login has expired. Please log in again.');
  const viewer = await withDb({ kind: 'system' }, (tx) => viewerFor(tx, account!.id, weddingId));
  if (!viewer) fail("You don't have access to this wedding.");
  const out = await withDb({ kind: 'account', accountId: account!.id }, async (tx) => {
    const state = await loadState(tx, weddingId);
    if (!state) fail('Wedding not found.');
    return fn({ accountId: account!.id, viewer: viewer!, tx, state: state! });
  });
  revalidatePath(`/w/${weddingId}`, 'layout');
  return out;
}

const household = (c: Ctx, id: string) => {
  const h = c.state.households.find((x) => x.id === id);
  if (!h || !canManageHousehold(c.viewer, h)) fail('Household not found.');
  return h!;
};
const inviteFunction = (c: Ctx, id: string) => {
  const f = c.state.functions.find((x) => x.id === id);
  if (!f || f.kind !== 'invite') fail('Function not found.');
  return f!;
};
const requireSide = (c: Ctx, sideId: string) => {
  if (!c.state.sides.some((s) => s.id === sideId) || !canManageSide(c.viewer, sideId)) fail("You can't manage that side.");
};
const requireOwner = (c: Ctx) => {
  if (!canEditSetup(c.viewer)) fail('Only the wedding owner can change this.');
};

async function warningsFor(c: Ctx, sideIds: string[]): Promise<string[]> {
  const state = await loadState(c.tx, c.state.wedding.id);
  return [...new Set(sideIds)].filter((s) => canManageSide(c.viewer, s)).flatMap((s) => quotaWarnings(state!, s).map((w) => w.text));
}

async function allHouseholds(weddingId: string) {
  const rows = await withDb({ kind: 'system' }, (tx) =>
    tx.query(
      `select h.id, h.side_id, h.phone, h.created_at,
         (select coalesce(json_agg(l.side_id), '[]'::json) from household_listings l where l.household_id = h.id) as listed
       from households h where h.wedding_id = $1`,
      [weddingId],
    ),
  );
  return rows.map((r) => ({
    id: r.id as string,
    sideId: r.side_id as string,
    phone: r.phone as string,
    createdAt: String(r.created_at),
    alsoListedBy: (typeof r.listed === 'string' ? JSON.parse(r.listed) : r.listed) as string[],
  }));
}

// Login -----------------------------------------------------------------------

export async function requestCodeAction(phone: string): Promise<Result<{ phone: string; devCode?: string }>> {
  const r = await requestLoginCode(phone);
  return r.ok ? { ok: true, phone: r.phone, devCode: r.devCode } : r;
}

export async function verifyCodeAction(phone: string, code: string, next?: string): Promise<Result> {
  const r = await verifyLoginCode(phone, code);
  if (!r.ok) return r;
  redirect(next && next.startsWith('/') && !next.startsWith('//') ? next : '/');
}

export async function logoutAction() {
  await logout();
  redirect('/login');
}

// Weddings --------------------------------------------------------------------

export async function createWedding(input: { couple: string; deadline: string; style: Style }): Promise<Result> {
  const account = await currentAccount();
  if (!account) return { ok: false, error: 'Please log in again.' };
  const couple = input.couple.trim();
  if (!couple) return { ok: false, error: "Add the couple's names." };
  if (!isValidDate(input.deadline)) return { ok: false, error: 'Choose an RSVP deadline.' };
  if (!STYLES.includes(input.style)) return { ok: false, error: 'Choose a greeting style.' };
  const id = crypto.randomUUID();
  const r = await attempt(() =>
    withDb({ kind: 'account', accountId: account.id }, async (tx) => {
      await tx.query(`insert into weddings (id, couple, rsvp_deadline, greeting_style, owner_id) values ($1,$2,$3,$4,$5)`, [id, couple, input.deadline, input.style, account.id]);
      await tx.query(`insert into sides (id, wedding_id, name, created_at) values ($1,$3,'Bride''s side', now()), ($2,$3,'Groom''s side', now() + interval '1 millisecond')`, [
        crypto.randomUUID(),
        crypto.randomUUID(),
        id,
      ]);
      return {};
    }),
  );
  if (!r.ok) return r;
  redirect(`/w/${id}/setup`);
}

export async function updateWedding(weddingId: string, input: { couple: string; deadline: string; style: Style }): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      if (!input.couple.trim()) fail("Add the couple's names.");
      if (!isValidDate(input.deadline)) fail('Choose an RSVP deadline.');
      if (!STYLES.includes(input.style)) fail('Choose a greeting style.');
      await c.tx.query(`update weddings set couple = $2, rsvp_deadline = $3, greeting_style = $4 where id = $1`, [weddingId, input.couple.trim(), input.deadline, input.style]);
      return {};
    }),
  );
}

// Functions -------------------------------------------------------------------

export interface FunctionInput {
  name: string;
  date: string;
  time: string;
  venue: string;
  dressCode: string;
  kind: 'invite' | 'announcement';
  tone: Style;
}

function cleanFunction(i: FunctionInput) {
  const name = i.name.trim();
  if (!name) fail('Give the function a name.');
  if (i.date && !isValidDate(i.date)) fail('That date is not valid.');
  if (i.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time)) fail('That time is not valid.');
  if (!STYLES.includes(i.tone)) fail('Choose a tone.');
  if (i.kind !== 'invite' && i.kind !== 'announcement') fail('Choose invite or announcement.');
  return { ...i, name, venue: i.venue.trim(), dressCode: i.dressCode.trim(), date: i.date || null };
}

export async function addFunction(weddingId: string, input: FunctionInput): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      const f = cleanFunction(input);
      await c.tx.query(
        `insert into functions (id, wedding_id, name, date, time, venue, dress_code, kind, tone) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [crypto.randomUUID(), weddingId, f.name, f.date, f.time, f.venue, f.dressCode, f.kind, f.tone],
      );
      return {};
    }),
  );
}

/** Saves the function. If guests were told about it and the date, time or venue changed, says how many could be notified. */
export async function updateFunction(weddingId: string, functionId: string, input: FunctionInput): Promise<Result<{ notify: number; dropped: number }>> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      const before = c.state.functions.find((f) => f.id === functionId);
      if (!before) fail('Function not found.');
      const f = cleanFunction(input);
      const after: WeddingFunction = { ...before!, ...f };
      let dropped = 0;
      if (before!.kind === 'invite' && f.kind === 'announcement') {
        // Announcements have no invitations, seats or RSVPs.
        dropped = new Set(c.state.invitations.filter((i) => i.functionId === functionId).map((i) => i.householdId)).size;
        await c.tx.query(`delete from invitations where function_id = $1`, [functionId]);
        await c.tx.query(`delete from quotas where function_id = $1`, [functionId]);
      }
      await c.tx.query(`update functions set name=$2, date=$3, time=$4, venue=$5, dress_code=$6, kind=$7, tone=$8 where id=$1`, [
        functionId,
        f.name,
        f.date,
        f.time,
        f.venue,
        f.dressCode,
        f.kind,
        f.tone,
      ]);
      return { notify: before!.kind === f.kind ? changeImpact(c.state, before!, after).length : 0, dropped };
    }),
  );
}

export async function notifyFunctionChange(weddingId: string, functionId: string): Promise<Result<{ queued: number }>> {
  const r = await attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      const f = c.state.functions.find((x) => x.id === functionId);
      if (!f) fail('Function not found.');
      let queued = 0;
      for (const hid of toldAbout(c.state, f!)) {
        const m = compose(c.state, hid, 'change_notice', { linkBase: config.appUrl(), functionId });
        if (!m.ok) continue;
        await enqueue(c.tx, weddingId, household(c, hid), m.message);
        queued++;
      }
      return { queued };
    }),
  );
  if (r.ok) after(() => drainQueue().catch(console.error));
  return r;
}

export async function removeFunction(weddingId: string, functionId: string, confirmed: boolean): Promise<Result<{ confirm?: { invited: number; told: number } }>> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      const impact = removalImpact(c.state, functionId);
      if (impact.invited > 0 && !confirmed) return { confirm: impact };
      await c.tx.query(`delete from functions where id = $1 and wedding_id = $2`, [functionId, weddingId]);
      return {};
    }),
  );
}

// Sides, quotas, admins ---------------------------------------------------------

export async function addSide(weddingId: string, name: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      if (!name.trim()) fail('Give the side a name.');
      await c.tx.query(`insert into sides (id, wedding_id, name) values ($1,$2,$3)`, [crypto.randomUUID(), weddingId, name.trim()]);
      return {};
    }),
  );
}

export async function renameSide(weddingId: string, sideId: string, name: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      if (!name.trim()) fail('Give the side a name.');
      await c.tx.query(`update sides set name = $2 where id = $1 and wedding_id = $3`, [sideId, name.trim(), weddingId]);
      return {};
    }),
  );
}

export async function removeSide(weddingId: string, sideId: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      if (c.state.households.some((h) => h.sideId === sideId || h.alsoListedBy.includes(sideId)))
        fail('This side has guests. Remove or move them first.');
      await c.tx.query(`delete from sides where id = $1 and wedding_id = $2`, [sideId, weddingId]);
      return {};
    }),
  );
}

export async function setQuota(weddingId: string, sideId: string, functionId: string, seats: number | null): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      requireSide(c, sideId);
      inviteFunction(c, functionId);
      if (seats === null) await c.tx.query(`delete from quotas where side_id = $1 and function_id = $2`, [sideId, functionId]);
      else {
        if (!Number.isInteger(seats) || seats < 0 || seats > 100000) fail('Quota must be a whole number.');
        await c.tx.query(
          `insert into quotas (side_id, function_id, seats) values ($1,$2,$3) on conflict (side_id, function_id) do update set seats = excluded.seats`,
          [sideId, functionId, seats],
        );
      }
      return {};
    }),
  );
}

export async function addAdmin(weddingId: string, sideId: string, phone: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      requireSide(c, sideId);
      const p = normalizePhone(phone);
      if (!p.ok) fail(p.error);
      if (p.ok) await c.tx.query(`insert into side_admins (side_id, phone) values ($1,$2) on conflict do nothing`, [sideId, p.e164]);
      return {};
    }),
  );
}

export async function removeAdmin(weddingId: string, sideId: string, phone: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireOwner(c);
      await c.tx.query(`delete from side_admins where side_id = $1 and phone = $2`, [sideId, phone]);
      return {};
    }),
  );
}

// Guest list --------------------------------------------------------------------

export async function addHousehold(
  weddingId: string,
  input: { sideId: string; name: string; phone: string; size: number; linkDuplicate?: boolean },
): Promise<Result<{ duplicateOf?: string; linked?: boolean; warnings: string[] }>> {
  return attempt(async () => {
    // Read every side's numbers before opening the host transaction (one transaction at a time on PGlite).
    const all = await allHouseholds(weddingId);
    return asHost(weddingId, async (c) => {
      requireSide(c, input.sideId);
      const check = checkNewHousehold(all, c.state.sides, input.sideId, input);
      if (!check.ok) return fail(check.error);
      const dup = check.duplicate;
      if (dup?.sameSide) fail(`That number is already on your list.`);
      if (dup && !input.linkDuplicate) return { duplicateOf: dup.sideName, warnings: [] };
      if (dup) {
        await c.tx.query(`insert into household_listings (household_id, side_id) values ($1,$2) on conflict do nothing`, [dup.householdId, input.sideId]);
        return { linked: true, warnings: [] };
      }
      await c.tx.query(`insert into households (id, wedding_id, side_id, name, phone, size, rsvp_token) values ($1,$2,$3,$4,$5,$6,$7)`, [
        crypto.randomUUID(),
        weddingId,
        input.sideId,
        check.name,
        check.phone,
        check.size,
        newRsvpToken(),
      ]);
      return { warnings: [] };
    });
  });
}

export async function importHouseholds(
  weddingId: string,
  sideId: string,
  text: string,
): Promise<Result<{ added: number; linked: string[]; problems: { line: number; name: string; error: string }[] }>> {
  return attempt(async () => {
    const all = await allHouseholds(weddingId);
    return asHost(weddingId, async (c) => {
      requireSide(c, sideId);
      const rows = parseImport(text);
      if (!rows.length) fail('Paste at least one line: name, phone, household size.');
      if (rows.length > 1000) fail('Import up to 1,000 lines at a time.');
      const problems: { line: number; name: string; error: string }[] = [];
      const linked: string[] = [];
      let added = 0;
      for (const r of rows) {
        if (r.error) {
          problems.push({ line: r.line, name: r.name || r.phoneInput, error: r.error });
          continue;
        }
        const check = checkNewHousehold(all, c.state.sides, sideId, { name: r.name, phone: r.phone!, size: r.size });
        if (!check.ok) {
          problems.push({ line: r.line, name: r.name, error: check.error });
          continue;
        }
        if (check.duplicate?.sameSide) {
          problems.push({ line: r.line, name: r.name, error: 'Already on your list' });
          continue;
        }
        if (check.duplicate) {
          await c.tx.query(`insert into household_listings (household_id, side_id) values ($1,$2) on conflict do nothing`, [check.duplicate.householdId, sideId]);
          linked.push(`${r.name} (already on ${check.duplicate.sideName}'s list; they'll get one combined invite)`);
          continue;
        }
        const id = crypto.randomUUID();
        await c.tx.query(`insert into households (id, wedding_id, side_id, name, phone, size, rsvp_token) values ($1,$2,$3,$4,$5,$6,$7)`, [
          id,
          weddingId,
          sideId,
          check.name,
          check.phone,
          check.size,
          newRsvpToken(),
        ]);
        all.push({ id, sideId, phone: check.phone, createdAt: new Date().toISOString(), alsoListedBy: [] });
        added++;
      }
      return { added, linked, problems };
    });
  });
}

export async function updateHousehold(
  weddingId: string,
  householdId: string,
  input: { name?: string; size?: number },
): Promise<Result<{ warnings: string[] }>> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      const h = household(c, householdId);
      if (input.name !== undefined) {
        if (!input.name.trim()) fail('Add a name.');
        await c.tx.query(`update households set name = $2 where id = $1`, [h.id, input.name.trim()]);
      }
      if (input.size !== undefined && input.size !== h.size) {
        const size = Math.round(input.size);
        if (size < 1 || size > MAX_HOUSEHOLD_SIZE) fail(`Household size must be 1 to ${MAX_HOUSEHOLD_SIZE}.`);
        const r = resizeHousehold(
          c.state.invitations.filter((i) => i.householdId === h.id),
          c.state.rsvps.filter((x) => x.householdId === h.id),
          h.size,
          size,
        );
        // Clamp RSVPs first, then the household, then invitations, so every trigger check passes on the way.
        for (const x of r.rsvps) await c.tx.query(`update rsvps set count = $3 where household_id = $1 and function_id = $2`, [h.id, x.functionId, x.count]);
        if (size < h.size) {
          for (const i of r.invitations) await c.tx.query(`update invitations set seats = $3 where household_id = $1 and function_id = $2`, [h.id, i.functionId, i.seats]);
          await c.tx.query(`update households set size = $2 where id = $1`, [h.id, size]);
        } else {
          await c.tx.query(`update households set size = $2 where id = $1`, [h.id, size]);
          for (const i of r.invitations) await c.tx.query(`update invitations set seats = $3 where household_id = $1 and function_id = $2`, [h.id, i.functionId, i.seats]);
        }
      }
      return { warnings: await warningsFor(c, [h.sideId]) };
    }),
  );
}

export async function removeHousehold(weddingId: string, householdId: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      const h = household(c, householdId);
      if (canManageSide(c.viewer, h.sideId)) await c.tx.query(`delete from households where id = $1`, [h.id]);
      else if (c.viewer.kind === 'admin') {
        // A side that only listed a duplicate takes it off their list; the owning side keeps it.
        await c.tx.query(`delete from household_listings where household_id = $1 and side_id = any($2::uuid[])`, [h.id, c.viewer.sideIds]);
      }
      return {};
    }),
  );
}

export async function setInvited(weddingId: string, householdId: string, functionId: string, on: boolean): Promise<Result<{ warnings: string[] }>> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      const h = household(c, householdId);
      inviteFunction(c, functionId);
      if (on)
        await c.tx.query(`insert into invitations (household_id, function_id, seats) values ($1,$2,$3) on conflict do nothing`, [h.id, functionId, h.size]);
      else await c.tx.query(`delete from invitations where household_id = $1 and function_id = $2`, [h.id, functionId]);
      return { warnings: await warningsFor(c, [h.sideId]) };
    }),
  );
}

export async function setSeats(weddingId: string, householdId: string, functionId: string, seats: number): Promise<Result<{ warnings: string[] }>> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      const h = household(c, householdId);
      inviteFunction(c, functionId);
      const n = clampSeats(seats, h.size);
      await c.tx.query(`update rsvps set count = least(count, $3) where household_id = $1 and function_id = $2`, [h.id, functionId, n]);
      await c.tx.query(`update invitations set seats = $3 where household_id = $1 and function_id = $2`, [h.id, functionId, n]);
      return { warnings: await warningsFor(c, [h.sideId]) };
    }),
  );
}

/** Invite or uninvite every household a side owns to one function. */
export async function setSideInvited(weddingId: string, sideId: string, functionId: string, on: boolean): Promise<Result<{ warnings: string[] }>> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      requireSide(c, sideId);
      inviteFunction(c, functionId);
      if (on)
        await c.tx.query(
          `insert into invitations (household_id, function_id, seats)
           select id, $2, size from households where side_id = $1 and wedding_id = $3 on conflict do nothing`,
          [sideId, functionId, weddingId],
        );
      else
        await c.tx.query(`delete from invitations where function_id = $2 and household_id in (select id from households where side_id = $1)`, [sideId, functionId]);
      return { warnings: await warningsFor(c, [sideId]) };
    }),
  );
}

// Sending --------------------------------------------------------------------------

function targetHouseholds(c: Ctx, opts: { sideId?: string; householdId?: string }) {
  if (opts.householdId) return [household(c, opts.householdId)];
  if (opts.sideId) requireSide(c, opts.sideId);
  return c.state.households.filter((h) => canManageHousehold(c.viewer, h) && (!opts.sideId || h.sideId === opts.sideId || h.alsoListedBy.includes(opts.sideId)));
}

export async function sendInvites(weddingId: string, opts: { sideId?: string; householdId?: string }): Promise<Result<{ queued: number }>> {
  const r = await attempt(() =>
    asHost(weddingId, async (c) => {
      let queued = 0;
      for (const h of targetHouseholds(c, opts)) {
        const kind = sendNeeded(c.state, h.id);
        if (!kind) continue;
        const m = compose(c.state, h.id, kind, { linkBase: config.appUrl() });
        if (!m.ok) continue;
        await enqueue(c.tx, weddingId, h, m.message);
        queued++;
      }
      return { queued };
    }),
  );
  if (r.ok && r.queued) after(() => drainQueue().catch(console.error));
  return r;
}

export async function sendReminders(
  weddingId: string,
  opts: { sideId?: string; householdId?: string; functionId?: string },
): Promise<Result<{ queued: number }>> {
  const r = await attempt(() =>
    asHost(weddingId, async (c) => {
      const hs = targetHouseholds(c, opts);
      let queued = 0;
      for (const id of reminderTargets(c.state, hs.map((h) => h.id), opts.functionId || undefined)) {
        const m = compose(c.state, id, 'reminder', { linkBase: config.appUrl(), functionId: opts.functionId || undefined });
        if (!m.ok) continue;
        await enqueue(c.tx, weddingId, household(c, id), m.message);
        queued++;
      }
      return { queued };
    }),
  );
  if (r.ok && r.queued) after(() => drainQueue().catch(console.error));
  return r;
}

/** Retry sends that are waiting on the messaging limit or a temporary error. */
export async function processQueueNow(weddingId: string): Promise<Result<{ sent: number; deferred: number }>> {
  return attempt(async () => {
    const account = await currentAccount();
    if (!account) fail('Please log in again.');
    const viewer = await withDb({ kind: 'system' }, (tx) => viewerFor(tx, account!.id, weddingId));
    if (!viewer) fail("You don't have access to this wedding.");
    const run = await drainQueue();
    revalidatePath(`/w/${weddingId}`, 'layout');
    return { sent: run?.sent ?? 0, deferred: run?.deferred ?? 0 };
  });
}

// RSVPs -----------------------------------------------------------------------------

async function saveRsvps(tx: Tx, state: WeddingState, householdId: string, answers: RsvpAnswer[], note: string, by: 'guest' | 'host') {
  const r = applyRsvp(state, householdId, answers, by, new Date());
  if (!r.ok) fail(r.error);
  if (!r.ok) return;
  for (const x of r.rsvps) {
    await tx.query(
      `insert into rsvps (household_id, function_id, attending, count, updated_at, updated_by) values ($1,$2,$3,$4,$5,$6)
       on conflict (household_id, function_id) do update set attending = excluded.attending, count = excluded.count,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      [x.householdId, x.functionId, x.attending, x.count, x.updatedAt, x.updatedBy],
    );
  }
  await tx.query(`update households set dietary_note = $2 where id = $1`, [householdId, note.trim().slice(0, 500)]);
}

export async function saveHostRsvp(weddingId: string, householdId: string, answers: RsvpAnswer[], note: string): Promise<Result> {
  return attempt(() =>
    asHost(weddingId, async (c) => {
      household(c, householdId);
      await saveRsvps(c.tx, c.state, householdId, answers, note, 'host');
      return {};
    }),
  );
}

export async function submitGuestRsvp(token: string, answers: RsvpAnswer[], note: string): Promise<Result> {
  return attempt(async () => {
    const res = await withDb({ kind: 'guest', token }, async (tx) => {
      const [h] = await tx.query(`select id, wedding_id from households where rsvp_token = $1`, [token]);
      if (!h) fail("This invite link isn't valid.");
      const state = await loadState(tx, h.wedding_id);
      if (!state) fail("This invite link isn't valid.");
      const invited = state!.invitations.filter((i) => i.householdId === h.id).map((i) => i.functionId);
      if (invited.some((f) => !answers.some((a) => a.functionId === f))) fail('Please answer each function.');
      await saveRsvps(tx, state!, h.id, answers, note, 'guest');
      return {};
    });
    revalidatePath(`/r/${token}`);
    return res;
  });
}
