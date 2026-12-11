// Row-level security, checked against the real schema on an in-memory PGlite database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from './db';
import { loadState } from './load';

let db: Database;
const ids = {
  owner: '00000000-0000-4000-8000-000000000001',
  brideAdmin: '00000000-0000-4000-8000-000000000002',
  groomAdmin: '00000000-0000-4000-8000-000000000003',
  stranger: '00000000-0000-4000-8000-000000000004',
  wedding: '10000000-0000-4000-8000-000000000001',
  bride: '20000000-0000-4000-8000-000000000001',
  groom: '20000000-0000-4000-8000-000000000002',
  mehndi: '30000000-0000-4000-8000-000000000001',
  nikah: '30000000-0000-4000-8000-000000000002',
  reception: '30000000-0000-4000-8000-000000000003',
  fatima: '40000000-0000-4000-8000-000000000001',
  zaid: '40000000-0000-4000-8000-000000000002',
};
const fatimaToken = 'fatima-token-aaaaaaaaaaaaaaaa';
const zaidToken = 'zaid-token-bbbbbbbbbbbbbbbbbbbb';
const owner = { kind: 'account', accountId: ids.owner } as const;
const brideAdmin = { kind: 'account', accountId: ids.brideAdmin } as const;
const groomAdmin = { kind: 'account', accountId: ids.groomAdmin } as const;
const stranger = { kind: 'account', accountId: ids.stranger } as const;
const fatima = { kind: 'guest', token: fatimaToken } as const;

beforeAll(async () => {
  db = await Database.open();
  await db.with({ kind: 'system' }, async (tx) => {
    await tx.query(`insert into accounts (id, phone) values ($1,'+27820000001'),($2,'+27820000002'),($3,'+27820000003'),($4,'+27820000004')`, [ids.owner, ids.brideAdmin, ids.groomAdmin, ids.stranger]);
    await tx.query(`insert into weddings (id, couple, rsvp_deadline, owner_id) values ($1, 'Aisha & Yusuf', current_date + 30, $2)`, [ids.wedding, ids.owner]);
    await tx.query(`insert into sides (id, wedding_id, name) values ($1,$3,'Bride''s side'),($2,$3,'Groom''s side')`, [ids.bride, ids.groom, ids.wedding]);
    await tx.query(`insert into side_admins (side_id, phone) values ($1,'+27820000002'),($2,'+27820000003')`, [ids.bride, ids.groom]);
    await tx.query(
      `insert into functions (id, wedding_id, name, date, time, kind) values
       ($1,$4,'Mehndi','2027-03-11','18:30','invite'),($2,$4,'Nikah','2027-03-12','14:00','announcement'),($3,$4,'Reception','2027-03-13','19:00','invite')`,
      [ids.mehndi, ids.nikah, ids.reception, ids.wedding],
    );
    await tx.query(
      `insert into households (id, wedding_id, side_id, name, phone, size, rsvp_token) values
       ($1,$3,$4,'Fatima Patel','+27825550101',4,$6),($2,$3,$5,'Zaid Moosa','+27715550144',2,$7)`,
      [ids.fatima, ids.zaid, ids.wedding, ids.bride, ids.groom, fatimaToken, zaidToken],
    );
    await tx.query(`insert into invitations values ($1,$3,4),($2,$4,2)`, [ids.fatima, ids.zaid, ids.mehndi, ids.reception]);
  });
});

afterAll(() => db?.close());

describe('hosts', () => {
  it('the owner sees every household', async () => {
    const s = await db.with(owner, (tx) => loadState(tx, ids.wedding));
    expect(s!.households.map((h) => h.name).sort()).toEqual(['Fatima Patel', 'Zaid Moosa']);
  });

  it("a side admin sees only their side's households, invitations and RSVPs", async () => {
    const s = await db.with(groomAdmin, (tx) => loadState(tx, ids.wedding));
    expect(s!.households.map((h) => h.name)).toEqual(['Zaid Moosa']);
    expect(s!.invitations.map((i) => i.householdId)).toEqual([ids.zaid]);
    expect(s!.functions).toHaveLength(3);
  });

  it('a stranger sees nothing', async () => {
    expect(await db.with(stranger, (tx) => loadState(tx, ids.wedding))).toBeNull();
  });

  it("a side admin can't add households to another side", async () => {
    await expect(
      db.with(groomAdmin, (tx) =>
        tx.query(`insert into households (wedding_id, side_id, name, phone, size, rsvp_token) values ($1,$2,'X','+27829999999',1,'xxxxxxxxxxxxxxxxxxxxxxxx')`, [ids.wedding, ids.bride]),
      ),
    ).rejects.toThrow();
  });

  it("a side admin can't change functions or quotas", async () => {
    await db.with(brideAdmin, (tx) => tx.query(`update functions set venue = 'Hacked' where id = $1`, [ids.mehndi]));
    const [f] = await db.with(owner, (tx) => tx.query(`select venue from functions where id = $1`, [ids.mehndi]));
    expect(f.venue).toBe('');
    await expect(db.with(brideAdmin, (tx) => tx.query(`insert into quotas values ($1,$2,500)`, [ids.bride, ids.mehndi]))).rejects.toThrow();
  });

  it("a side admin can't invite another side's household", async () => {
    await expect(db.with(groomAdmin, (tx) => tx.query(`insert into invitations values ($1,$2,1)`, [ids.fatima, ids.reception]))).rejects.toThrow();
  });

  it('listing a duplicate lets the other side see and invite it', async () => {
    await db.with(groomAdmin, (tx) => tx.query(`insert into household_listings (household_id, side_id) values ($1,$2)`, [ids.fatima, ids.groom]));
    const s = await db.with(groomAdmin, (tx) => loadState(tx, ids.wedding));
    expect(s!.households.map((h) => h.name).sort()).toEqual(['Fatima Patel', 'Zaid Moosa']);
    await db.with(groomAdmin, (tx) => tx.query(`insert into invitations values ($1,$2,2)`, [ids.fatima, ids.reception]));
    // ...but only the owning side can delete it.
    await db.with(groomAdmin, (tx) => tx.query(`delete from households where id = $1`, [ids.fatima]));
    const [still] = await db.with(owner, (tx) => tx.query(`select count(*)::int as n from households where id = $1`, [ids.fatima]));
    expect(still.n).toBe(1);
  });

  it('enforces seats against household size', async () => {
    await expect(db.with(owner, (tx) => tx.query(`update invitations set seats = 9 where household_id = $1`, [ids.zaid]))).rejects.toThrow(/household size/);
  });
});

describe('guests', () => {
  it('see their own household, their invited functions and the announcements', async () => {
    const s = await db.with(fatima, (tx) => loadState(tx, ids.wedding));
    expect(s!.households.map((h) => h.name)).toEqual(['Fatima Patel']);
    expect(s!.functions.map((f) => f.name).sort()).toEqual(['Mehndi', 'Nikah', 'Reception']);
    expect(s!.sides).toEqual([]);
    const zaid = await db.with({ kind: 'guest', token: zaidToken }, (tx) => loadState(tx, ids.wedding));
    expect(zaid!.functions.map((f) => f.name).sort()).toEqual(['Nikah', 'Reception']);
  });

  it('an unknown token sees nothing', async () => {
    expect(await db.with({ kind: 'guest', token: 'nope-nope-nope-nope-nope' }, (tx) => loadState(tx, ids.wedding))).toBeNull();
  });

  it('can RSVP and change their note before the deadline, but not change anything else', async () => {
    await db.with(fatima, async (tx) => {
      await tx.query(`insert into rsvps (household_id, function_id, attending, count, updated_by) values ($1,$2,true,3,'guest')`, [ids.fatima, ids.mehndi]);
      await tx.query(`update households set dietary_note = 'No nuts' where id = $1`, [ids.fatima]);
    });
    await expect(db.with(fatima, (tx) => tx.query(`update households set size = 20 where id = $1`, [ids.fatima]))).rejects.toThrow(/only change their note/);
    await expect(
      db.with(fatima, (tx) => tx.query(`insert into rsvps (household_id, function_id, attending, count, updated_by) values ($1,$2,true,1,'guest')`, [ids.zaid, ids.reception])),
    ).rejects.toThrow();
    await expect(
      db.with(fatima, (tx) => tx.query(`update rsvps set count = 4, updated_by = 'host' where household_id = $1`, [ids.fatima])),
    ).rejects.toThrow();
  });

  it("can't RSVP after the deadline", async () => {
    await db.with(owner, (tx) => tx.query(`update weddings set rsvp_deadline = current_date - 1 where id = $1`, [ids.wedding]));
    await expect(
      db.with(fatima, (tx) => tx.query(`update rsvps set count = 2 where household_id = $1 and function_id = $2 returning 1`, [ids.fatima, ids.mehndi])),
    ).resolves.toEqual([]);
    await expect(
      db.with(fatima, (tx) => tx.query(`insert into rsvps (household_id, function_id, attending, count, updated_by) values ($1,$2,true,1,'guest')`, [ids.fatima, ids.reception])),
    ).rejects.toThrow();
    // Hosts still can.
    await db.with(owner, (tx) => tx.query(`update rsvps set count = 2, updated_by = 'host' where household_id = $1 and function_id = $2`, [ids.fatima, ids.mehndi]));
    await db.with(owner, (tx) => tx.query(`update weddings set rsvp_deadline = current_date + 30 where id = $1`, [ids.wedding]));
  });

  it("can't touch messages, accounts or sessions", async () => {
    await expect(db.with(fatima, (tx) => tx.query(`select * from accounts`))).rejects.toThrow();
    expect(await db.with(fatima, (tx) => tx.query(`select * from messages`))).toEqual([]);
  });
});
