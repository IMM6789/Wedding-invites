// CSV exports for the caterer and venue.
import { headcounts, inviteFunctions } from './seats';
import type { WeddingState } from './types';

/** Quote every cell, and stop spreadsheet apps treating a cell as a formula. */
export function csvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=@\t\r]/.test(s) || /^[+-](?!\d)/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** One row per household per function. */
export function answersCsv(state: WeddingState): string {
  const rows: unknown[][] = [
    ['Function', 'Date', 'Time', 'Side', 'Household', 'Phone', 'Invited seats', 'Status', 'Attending', 'Dietary notes'],
  ];
  const side = new Map(state.sides.map((s) => [s.id, s.name]));
  for (const f of inviteFunctions(state)) {
    for (const h of state.households) {
      const inv = state.invitations.find((i) => i.householdId === h.id && i.functionId === f.id);
      if (!inv) continue;
      const r = state.rsvps.find((x) => x.householdId === h.id && x.functionId === f.id);
      const status = !r ? 'Pending' : r.attending ? 'Attending' : 'Declined';
      rows.push([f.name, f.date ?? '', f.time, side.get(h.sideId) ?? '', h.name, h.phone, inv.seats, status, r?.attending ? r.count : 0, h.dietaryNote]);
    }
  }
  return toCsv(rows);
}

/** Headcounts per function, per side and in total. */
export function headcountsCsv(state: WeddingState): string {
  const hc = headcounts(state);
  const rows: unknown[][] = [['Function', 'Date', 'Side', 'Households', 'Invited seats', 'Attending', 'Declined seats', 'Pending seats']];
  for (const f of inviteFunctions(state)) {
    for (const s of state.sides) {
      const c = hc.bySide[s.id]?.[f.id];
      if (c) rows.push([f.name, f.date ?? '', s.name, c.households, c.seats, c.confirmed, c.declined, c.pending]);
    }
    const t = hc.total[f.id];
    rows.push([f.name, f.date ?? '', 'Total', t.households, t.seats, t.confirmed, t.declined, t.pending]);
  }
  return toCsv(rows);
}
