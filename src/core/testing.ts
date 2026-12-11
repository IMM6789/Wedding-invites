// Test fixture: the MVP prototype's sample wedding, with two sides.
import type { Household, Invitation, Message, WeddingState } from './types';

export const BRIDE = 'side-bride';
export const GROOM = 'side-groom';

export function household(id: string, sideId: string, name: string, phone: string, size: number, extra: Partial<Household> = {}): Household {
  return { id, sideId, alsoListedBy: [], name, phone, size, token: `tok-${id}`, dietaryNote: '', createdAt: `2026-12-01T10:00:0${id.length}Z`, ...extra };
}

export const inv = (householdId: string, seats: Record<string, number>): Invitation[] =>
  Object.entries(seats).map(([functionId, s]) => ({ householdId, functionId, seats: s }));

export function sentInvite(householdId: string, covers: Record<string, number>, extra: Partial<Message> = {}): Message {
  return {
    id: `m-${householdId}-${Object.keys(covers).join('')}`,
    householdId,
    kind: 'invite',
    template: 'invite_warm',
    status: 'delivered',
    error: null,
    covers,
    createdAt: '2026-12-05T09:00:00Z',
    ...extra,
  };
}

export function sampleState(): WeddingState {
  return {
    wedding: { id: 'w1', couple: 'Aisha & Yusuf', rsvpDeadline: '2027-02-20', greetingStyle: 'warm', ownerId: 'acc-owner' },
    functions: [
      { id: 'e3', name: 'Reception', date: '2027-03-13', time: '19:00', venue: 'The Glasshouse, Sandton', dressCode: 'Black tie', kind: 'invite', tone: 'formal' },
      { id: 'e1', name: 'Mehndi', date: '2027-03-11', time: '18:30', venue: 'Family home, Houghton', dressCode: 'Yellow & green', kind: 'invite', tone: 'warm' },
      { id: 'e2', name: 'Nikah', date: '2027-03-12', time: '14:00', venue: 'Mosque, Fordsburg', dressCode: 'Modest formal', kind: 'announcement', tone: 'islamic' },
      { id: 'e4', name: 'Walima', date: '2027-03-14', time: '13:00', venue: 'Garden venue, Lenasia', dressCode: 'Smart casual', kind: 'invite', tone: 'islamic' },
    ],
    sides: [
      { id: BRIDE, name: "Bride's side", createdAt: '2026-12-01T00:00:00Z' },
      { id: GROOM, name: "Groom's side", createdAt: '2026-12-01T00:00:01Z' },
    ],
    quotas: [
      { sideId: BRIDE, functionId: 'e1', seats: 10 },
      { sideId: BRIDE, functionId: 'e3', seats: 6 },
      { sideId: BRIDE, functionId: 'e4', seats: 9 },
      { sideId: GROOM, functionId: 'e3', seats: 6 },
    ],
    admins: [
      { sideId: BRIDE, phone: '+27820000002' },
      { sideId: GROOM, phone: '+27820000003' },
    ],
    households: [
      household('g1', BRIDE, 'Fatima Patel', '+27825550101', 4),
      household('g2', GROOM, 'Zaid Moosa', '+27715550144', 2, { dietaryNote: 'Vegetarian' }),
      household('g4', BRIDE, 'Essop family', '+27845550190', 5),
    ],
    invitations: [...inv('g1', { e1: 4, e3: 4, e4: 4 }), ...inv('g2', { e3: 2 }), ...inv('g4', { e1: 5, e3: 2, e4: 5 })],
    rsvps: [
      { householdId: 'g1', functionId: 'e1', attending: true, count: 4, updatedAt: '2026-12-06T00:00:00Z', updatedBy: 'guest' },
      { householdId: 'g1', functionId: 'e3', attending: true, count: 3, updatedAt: '2026-12-06T00:00:00Z', updatedBy: 'guest' },
      { householdId: 'g2', functionId: 'e3', attending: false, count: 0, updatedAt: '2026-12-06T00:00:00Z', updatedBy: 'guest' },
    ],
    messages: [sentInvite('g1', { e1: 4, e3: 4, e4: 4 }), sentInvite('g2', { e3: 2 })],
  };
}
