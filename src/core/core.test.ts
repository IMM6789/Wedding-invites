import { describe, expect, it } from 'vitest';
import {
  answersCsv,
  applyRsvp,
  changeImpact,
  checkNewHousehold,
  compose,
  deadlineCutoff,
  greetingName,
  headcounts,
  headcountsCsv,
  normalizePhone,
  parseImport,
  quotaWarnings,
  reminderTargets,
  removalImpact,
  resizeHousehold,
  seatUsage,
  sendNeeded,
  visibleState,
} from './index';
import { BRIDE, GROOM, household, inv, sampleState, sentInvite } from './testing';

const link = { linkBase: 'https://invites.example/' };

describe('phone numbers', () => {
  it.each([
    ['082 555 0101', '+27825550101'],
    ['0825550101', '+27825550101'],
    ['+27 82 555 0101', '+27825550101'],
    ['+27 (0)82 555 0101', '+27825550101'],
    ['27825550101', '+27825550101'],
    ['0027825550101', '+27825550101'],
    ['825550101', '+27825550101'],
    ['082-555-0101', '+27825550101'],
    ['+44 7700 900123', '+447700900123'],
  ])('%s → %s', (input, e164) => {
    expect(normalizePhone(input)).toEqual({ ok: true, e164 });
  });

  it.each(['', '082 555 010', '082 555 01011', 'call me', '0925550101'])('rejects %j', (input) => {
    expect(normalizePhone(input).ok).toBe(false);
  });
});

describe('seat accounting', () => {
  it('counts each side against its own quota', () => {
    const s = sampleState();
    const bride = Object.fromEntries(seatUsage(s, BRIDE).map((u) => [u.functionId, u]));
    expect(bride.e1).toMatchObject({ used: 9, quota: 10, over: false, remaining: 1 });
    expect(bride.e3).toMatchObject({ used: 6, quota: 6, over: false, remaining: 0 });
    expect(bride.e4).toMatchObject({ used: 9, quota: 9, over: false });
    expect(seatUsage(s, GROOM).find((u) => u.functionId === 'e3')).toMatchObject({ used: 2, quota: 6 });
  });

  it('does not count announcements', () => {
    expect(seatUsage(sampleState(), BRIDE).map((u) => u.functionId)).toEqual(['e1', 'e3', 'e4']);
  });

  it('warns at one over the quota, not at the quota', () => {
    const s = sampleState();
    expect(quotaWarnings(s, BRIDE)).toEqual([]);
    s.invitations.find((i) => i.householdId === 'g4' && i.functionId === 'e3')!.seats = 3;
    const w = quotaWarnings(s, BRIDE);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ functionId: 'e3', used: 7, quota: 6 });
    expect(w[0].text).toContain('1 over the quota of 6');
  });

  it('has no warning when no quota is set', () => {
    const s = sampleState();
    s.invitations.push(...inv('g2', { e1: 2 }));
    expect(seatUsage(s, GROOM).find((u) => u.functionId === 'e1')).toMatchObject({ used: 2, quota: null, over: false });
    expect(quotaWarnings(s, GROOM)).toEqual([]);
  });

  it('gives per-function headcounts per side and in total', () => {
    const hc = headcounts(sampleState());
    expect(hc.total.e3).toEqual({ households: 3, seats: 8, confirmed: 3, declined: 2, pending: 2 });
    expect(hc.bySide[BRIDE].e3).toEqual({ households: 2, seats: 6, confirmed: 3, declined: 0, pending: 2 });
    expect(hc.bySide[GROOM].e3).toEqual({ households: 1, seats: 2, confirmed: 0, declined: 2, pending: 0 });
    expect(hc.total.e1).toEqual({ households: 2, seats: 9, confirmed: 4, declined: 0, pending: 5 });
    expect(hc.total.e2).toBeUndefined();
  });
});

describe('households and duplicates', () => {
  it('detects a phone already on another side, in any format', () => {
    const s = sampleState();
    const r = checkNewHousehold(s.households, s.sides, GROOM, { name: 'Fatima P', phone: '082 555 0101', size: 2 });
    expect(r).toMatchObject({ ok: true, phone: '+27825550101', duplicate: { householdId: 'g1', sideId: BRIDE, sideName: "Bride's side", sameSide: false } });
  });

  it('flags a phone already on the same side', () => {
    const s = sampleState();
    const r = checkNewHousehold(s.households, s.sides, BRIDE, { name: 'Fatima', phone: '+27825550101', size: 2 });
    expect(r).toMatchObject({ ok: true, duplicate: { sameSide: true } });
  });

  it('seats of a duplicate count against the side that added them first', () => {
    const s = sampleState();
    // The groom's side lists the bride's household too and invites them to the Reception.
    s.households.find((h) => h.id === 'g1')!.alsoListedBy = [GROOM];
    s.invitations.find((i) => i.householdId === 'g1' && i.functionId === 'e3')!.seats = 4;
    expect(seatUsage(s, GROOM).find((u) => u.functionId === 'e3')!.used).toBe(2);
    expect(seatUsage(s, BRIDE).find((u) => u.functionId === 'e3')!.used).toBe(6);
  });

  it('rejects bad input', () => {
    const s = sampleState();
    expect(checkNewHousehold(s.households, s.sides, BRIDE, { name: ' ', phone: '0821234567', size: 2 }).ok).toBe(false);
    expect(checkNewHousehold(s.households, s.sides, BRIDE, { name: 'A', phone: 'nope', size: 2 }).ok).toBe(false);
    expect(checkNewHousehold(s.households, s.sides, BRIDE, { name: 'A', phone: '0821234567', size: 0 }).ok).toBe(false);
  });

  it('parses a pasted list and flags invalid numbers', () => {
    const rows = parseImport('Name,Phone,Size\nHassan Cassim, 082 111 2222, 3\nBad Number\t12345\t2\n"Smith, John";0721112222;1\nDup;082 111 2222;2\n\nNo Size,+27831112222');
    expect(rows.map((r) => [r.name, r.phone, r.size, r.error])).toEqual([
      ['Hassan Cassim', '+27821112222', 3, null],
      ['Bad Number', null, 2, expect.any(String)],
      ['Smith, John', '+27721112222', 1, null],
      ['Dup', '+27821112222', 2, 'Same number appears earlier in this list'],
      ['No Size', '+27831112222', 1, null],
    ]);
  });

  it('resizing a household moves full-household seats and trims the rest', () => {
    const s = sampleState();
    const r = resizeHousehold(
      s.invitations.filter((i) => i.householdId === 'g4'),
      [{ householdId: 'g4', functionId: 'e1', attending: true, count: 5, updatedAt: '', updatedBy: 'guest' }],
      5,
      3,
    );
    expect(r.invitations.map((i) => [i.functionId, i.seats])).toEqual([['e1', 3], ['e3', 2], ['e4', 3]]);
    expect(r.rsvps[0].count).toBe(3);
    const up = resizeHousehold(s.invitations.filter((i) => i.householdId === 'g4'), [], 5, 6);
    expect(up.invitations.map((i) => i.seats)).toEqual([6, 2, 6]);
  });
});

describe('visibility', () => {
  it('the owner sees everything', () => {
    const v = visibleState(sampleState(), { kind: 'owner' });
    expect(v.households.map((h) => h.id)).toEqual(['g1', 'g2', 'g4']);
    expect(v.admins).toHaveLength(2);
  });

  it("a side admin sees only their side's households in full", () => {
    const v = visibleState(sampleState(), { kind: 'admin', sideIds: [GROOM] });
    expect(v.households.map((h) => h.id)).toEqual(['g2']);
    expect(v.invitations.every((i) => i.householdId === 'g2')).toBe(true);
    expect(v.rsvps.every((r) => r.householdId === 'g2')).toBe(true);
    expect(v.messages.every((m) => m.householdId === 'g2')).toBe(true);
    expect(v.admins).toEqual([{ sideId: GROOM, phone: '+27820000003' }]);
  });

  it('a side admin also sees duplicates their side listed', () => {
    const s = sampleState();
    s.households.find((h) => h.id === 'g1')!.alsoListedBy = [GROOM];
    expect(visibleState(s, { kind: 'admin', sideIds: [GROOM] }).households.map((h) => h.id)).toEqual(['g1', 'g2']);
  });

  it('a guest sees their invited functions and the announcements only', () => {
    const v = visibleState(sampleState(), { kind: 'guest', householdId: 'g2' });
    expect(v.functions.map((f) => f.id).sort()).toEqual(['e2', 'e3']);
    expect(v.households.map((h) => h.id)).toEqual(['g2']);
    expect(v.sides).toEqual([]);
    expect(v.messages).toEqual([]);
  });
});

describe('message composition', () => {
  it('builds an invite from the greeting style, with one line per function in its tone, seats, announcements and the link', () => {
    const r = compose(sampleState(), 'g4', 'invite', link);
    if (!r.ok) throw new Error(r.error);
    const m = r.message;
    expect(m.template).toBe('invite_warm');
    expect(m.params[0]).toBe('Essop family');
    expect(m.params[1]).toBe('Aisha & Yusuf');
    expect(m.params[2]).toBe(
      '• Mehndi (5 seats): come celebrate with us on Thu 11 Mar at 18:30, Family home, Houghton! Dress: Yellow & green. ' +
        '• The Reception (2 seats) will be held on Sat 13 Mar at 19:00, The Glasshouse, Sandton. Dress: Black tie. ' +
        "• Walima (5 seats): Insha'Allah on Sun 14 Mar at 13:00, Garden venue, Lenasia. Dress: Smart casual.",
    );
    expect(m.params[3]).toBe("Insha'Allah, the Nikah will take place on Fri 12 Mar at 14:00, Mosque, Fordsburg.");
    expect(m.params[4]).toBe('20 February 2027');
    expect(m.params[5]).toBe('https://invites.example/r/tok-g4');
    expect(m.covers).toEqual({ e1: 5, e3: 2, e4: 5 });
    expect(m.text.startsWith('Hi Essop family! Aisha & Yusuf would love you')).toBe(true);
    expect(m.params.every((p) => !/[\n\t]/.test(p) && p.length > 0)).toBe(true);
  });

  it('uses the wedding greeting style', () => {
    const s = sampleState();
    s.wedding.greetingStyle = 'islamic';
    const r = compose(s, 'g2', 'invite', link);
    expect(r.ok && r.message.template).toBe('invite_islamic');
    expect(r.ok && r.message.text.startsWith('Assalamu alaikum Zaid,')).toBe(true);
    s.wedding.greetingStyle = 'formal';
    const f = compose(s, 'g2', 'invite', link);
    expect(f.ok && f.message.text.startsWith('Dear Zaid,')).toBe(true);
  });

  it('only lists the functions that household is invited to', () => {
    const r = compose(sampleState(), 'g2', 'invite', link);
    expect(r.ok && r.message.params[2]).toBe('• The Reception (2 seats) will be held on Sat 13 Mar at 19:00, The Glasshouse, Sandton. Dress: Black tie.');
  });

  it('fills in a closing line when there are no announcements', () => {
    const s = sampleState();
    s.functions = s.functions.filter((f) => f.kind !== 'announcement');
    const r = compose(s, 'g2', 'invite', link);
    expect(r.ok && r.message.params[3]).toBe("We can't wait to celebrate with you!");
  });

  it('refuses an invite for a household with no functions', () => {
    const s = sampleState();
    s.households.push(household('g9', BRIDE, 'Nobody', '+27829999999', 1));
    expect(compose(s, 'g9', 'invite', link).ok).toBe(false);
  });

  it('an invite update covers only the newly added functions', () => {
    const s = sampleState();
    s.invitations.push(...inv('g2', { e1: 1, e4: 2 }));
    expect(sendNeeded(s, 'g2')).toBe('invite_update');
    const r = compose(s, 'g2', 'invite_update', link);
    if (!r.ok) throw new Error(r.error);
    expect(r.message.template).toBe('invite_update');
    expect(r.message.covers).toEqual({ e1: 1, e4: 2 });
    expect(r.message.params[2]).toContain('Mehndi (1 seat)');
    expect(r.message.params[2]).not.toContain('Reception');
  });

  it('a reminder names the functions still unanswered', () => {
    const r = compose(sampleState(), 'g1', 'reminder', link);
    expect(r.ok && r.message.params[2]).toBe('Walima');
    expect(r.ok && r.message.text).toContain("we haven't had your RSVP for the Walima yet");
    expect(compose(sampleState(), 'g2', 'reminder', link).ok).toBe(false);
  });

  it('a change notice gives the new details', () => {
    const r = compose(sampleState(), 'g1', 'change_notice', { ...link, functionId: 'e3' });
    expect(r.ok && r.message.text).toContain('the Reception is now on Sat 13 Mar at 19:00, The Glasshouse, Sandton');
  });

  it('greets households sensibly', () => {
    expect(greetingName('Fatima Patel')).toBe('Fatima');
    expect(greetingName('Uncle Ebrahim')).toBe('Uncle Ebrahim');
    expect(greetingName('The Dawood family')).toBe('Dawood family');
    expect(greetingName('James & Priya Reddy')).toBe('James');
  });
});

describe('sending state', () => {
  it('knows who still needs an invite', () => {
    const s = sampleState();
    expect(sendNeeded(s, 'g1')).toBeNull();
    expect(sendNeeded(s, 'g4')).toBe('invite');
  });

  it('a failed invite does not count as sent', () => {
    const s = sampleState();
    s.messages.push(sentInvite('g4', { e1: 5, e3: 2, e4: 5 }, { status: 'failed', error: 'Not on WhatsApp' }));
    expect(sendNeeded(s, 'g4')).toBe('invite');
  });

  it('reminds only households with an invite and an unanswered function', () => {
    const s = sampleState();
    expect(reminderTargets(s, ['g1', 'g2', 'g4'])).toEqual(['g1']);
    expect(reminderTargets(s, ['g1', 'g2', 'g4'], 'e3')).toEqual([]);
    expect(reminderTargets(s, ['g1', 'g2', 'g4'], 'e4')).toEqual(['g1']);
  });
});

describe('RSVP rules', () => {
  const before = new Date('2027-02-20T21:59:59Z'); // 23:59:59 in Johannesburg on the deadline day
  const after = new Date('2027-02-20T22:00:00Z');

  it('the deadline is the end of the day in Johannesburg', () => {
    expect(deadlineCutoff('2027-02-20').toISOString()).toBe('2027-02-20T22:00:00.000Z');
  });

  it('accepts answers for invited functions up to the seats', () => {
    const r = applyRsvp(sampleState(), 'g4', [
      { functionId: 'e1', attending: true, count: 5 },
      { functionId: 'e3', attending: false, count: 9 },
    ], 'guest', before);
    expect(r.ok && r.rsvps.map((x) => [x.functionId, x.attending, x.count, x.updatedBy])).toEqual([
      ['e1', true, 5, 'guest'],
      ['e3', false, 0, 'guest'],
    ]);
  });

  it('rejects more people than seats, zero attending, announcements and uninvited functions', () => {
    const s = sampleState();
    expect(applyRsvp(s, 'g4', [{ functionId: 'e3', attending: true, count: 3 }], 'guest', before)).toMatchObject({ ok: false });
    expect(applyRsvp(s, 'g4', [{ functionId: 'e3', attending: true, count: 0 }], 'guest', before)).toMatchObject({ ok: false });
    expect(applyRsvp(s, 'g4', [{ functionId: 'e2', attending: true, count: 1 }], 'guest', before)).toMatchObject({ ok: false });
    expect(applyRsvp(s, 'g2', [{ functionId: 'e1', attending: true, count: 1 }], 'guest', before)).toMatchObject({ ok: false });
  });

  it('guests cannot edit after the deadline, hosts can', () => {
    const s = sampleState();
    const a = [{ functionId: 'e3', attending: true, count: 2 }];
    expect(applyRsvp(s, 'g2', a, 'guest', after)).toMatchObject({ ok: false, error: expect.stringContaining('deadline') });
    expect(applyRsvp(s, 'g2', a, 'host', after)).toMatchObject({ ok: true });
  });
});

describe('change impact', () => {
  it('offers a notice to households told about the function when date, time or venue change', () => {
    const s = sampleState();
    const e3 = s.functions.find((f) => f.id === 'e3')!;
    expect(changeImpact(s, e3, { ...e3, time: '19:30' })).toEqual(['g1', 'g2']);
    expect(changeImpact(s, e3, { ...e3, dressCode: 'Formal' })).toEqual([]);
    const e4 = s.functions.find((f) => f.id === 'e4')!;
    expect(changeImpact(s, e4, { ...e4, venue: 'Elsewhere' })).toEqual(['g1']);
  });

  it('an announcement change goes to everyone who has had an invite', () => {
    const s = sampleState();
    const e2 = s.functions.find((f) => f.id === 'e2')!;
    expect(changeImpact(s, e2, { ...e2, date: '2027-03-13' })).toEqual(['g1', 'g2']);
  });

  it('counts households affected by removing a function', () => {
    expect(removalImpact(sampleState(), 'e3')).toEqual({ invited: 3, told: 2 });
    expect(removalImpact(sampleState(), 'e4')).toEqual({ invited: 2, told: 1 });
  });
});

describe('CSV export', () => {
  it('has a row per household per function with everything the caterer needs', () => {
    const csv = answersCsv(sampleState());
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('"Function","Date","Time","Side","Household","Phone","Invited seats","Status","Attending","Dietary notes"');
    expect(lines).toContain('"Reception","2027-03-13","19:00","Groom\'s side","Zaid Moosa","+27715550144","2","Declined","0","Vegetarian"');
    expect(lines).toContain('"Reception","2027-03-13","19:00","Bride\'s side","Fatima Patel","+27825550101","4","Attending","3",""');
    expect(lines).toHaveLength(1 + 7);
  });

  it('neutralises formulas', () => {
    const s = sampleState();
    s.households[0].name = '=HYPERLINK("x")';
    expect(answersCsv(s)).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('exports headcounts per side and total', () => {
    const lines = headcountsCsv(sampleState()).trim().split('\r\n');
    expect(lines).toContain('"Reception","2027-03-13","Total","3","8","3","2","2"');
  });
});
