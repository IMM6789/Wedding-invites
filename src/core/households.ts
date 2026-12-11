// Adding households, duplicate detection, import parsing and seat edits.
import { normalizePhone } from './phone';
import type { Household, Invitation, Rsvp, Side } from './types';

export const MAX_HOUSEHOLD_SIZE = 30;

export interface Duplicate {
  householdId: string;
  sideId: string;
  sideName: string;
  sameSide: boolean;
}

export type AddCheck =
  | { ok: false; error: string }
  | { ok: true; phone: string; name: string; size: number; duplicate: Duplicate | null };

/**
 * Check a new household against every household in the wedding (all sides).
 * A phone already on another side is a duplicate: the household keeps one combined
 * invite, and its seats stay with the side that added it first.
 */
export function checkNewHousehold(
  all: Pick<Household, 'id' | 'sideId' | 'phone' | 'createdAt' | 'alsoListedBy'>[],
  sides: Side[],
  sideId: string,
  input: { name: string; phone: string; size: number },
): AddCheck {
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'Add a name for the household' };
  if (!Number.isInteger(input.size) || input.size < 1 || input.size > MAX_HOUSEHOLD_SIZE)
    return { ok: false, error: `Household size must be between 1 and ${MAX_HOUSEHOLD_SIZE}` };
  const p = normalizePhone(input.phone);
  if (!p.ok) return { ok: false, error: p.error };
  const existing = all.find((h) => h.phone === p.e164);
  let duplicate: Duplicate | null = null;
  if (existing) {
    const sameSide = existing.sideId === sideId || existing.alsoListedBy.includes(sideId);
    duplicate = {
      householdId: existing.id,
      sideId: existing.sideId,
      sideName: sides.find((s) => s.id === existing.sideId)?.name ?? 'another side',
      sameSide,
    };
  }
  return { ok: true, phone: p.e164, name, size: input.size, duplicate };
}

export interface ImportRow {
  line: number;
  name: string;
  phoneInput: string;
  phone: string | null;
  size: number;
  error: string | null;
}

/** One household per line: name, phone, size. Commas, semicolons or tabs (pasted from a spreadsheet). */
export function parseImport(text: string): ImportRow[] {
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cells = line.split(/\t|;|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.trim().replace(/^"|"$/g, ''));
    // Skip a header row.
    if (i === 0 && /name/i.test(cells[0] ?? '') && /phone|number|cell|whatsapp/i.test(cells[1] ?? '')) return;
    const [name = '', phoneInput = '', sizeText = ''] = cells;
    const size = sizeText ? parseInt(sizeText, 10) : 1;
    const p = normalizePhone(phoneInput);
    let error: string | null = null;
    if (!name) error = 'Name is missing';
    else if (!p.ok) error = p.error;
    else if (!Number.isInteger(size) || size < 1 || size > MAX_HOUSEHOLD_SIZE) error = `Size must be 1 to ${MAX_HOUSEHOLD_SIZE}`;
    else if (seen.has(p.e164)) error = 'Same number appears earlier in this list';
    if (p.ok) seen.add(p.e164);
    rows.push({ line: i + 1, name, phoneInput, phone: p.ok ? p.e164 : null, size: Number.isInteger(size) ? size : 1, error });
  });
  return rows;
}

export const clampSeats = (seats: number, size: number) => Math.max(1, Math.min(size, Math.round(seats)));

/**
 * When a household's size changes, functions that were at the full household follow the new size,
 * and anything above the new size is cut down. RSVP counts are cut to match.
 */
export function resizeHousehold(
  invitations: Invitation[],
  rsvps: Rsvp[],
  oldSize: number,
  newSize: number,
): { invitations: Invitation[]; rsvps: Rsvp[] } {
  const inv = invitations.map((i) => ({
    ...i,
    seats: i.seats === oldSize || i.seats > newSize ? newSize : i.seats,
  }));
  const seats = new Map(inv.map((i) => [i.functionId, i.seats]));
  const rs = rsvps.map((r) => (r.attending && r.count > (seats.get(r.functionId) ?? 0) ? { ...r, count: seats.get(r.functionId) ?? 0 } : r));
  return { invitations: inv, rsvps: rs };
}
