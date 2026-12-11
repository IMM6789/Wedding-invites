// Wedding core: plain data types. No database, no network.

export type Style = 'islamic' | 'formal' | 'warm';
export const STYLES: Style[] = ['islamic', 'formal', 'warm'];
export const STYLE_LABEL: Record<Style, string> = {
  islamic: 'Islamic',
  formal: 'Formal',
  warm: 'Warm and casual',
};

export type FunctionKind = 'invite' | 'announcement';

export interface Wedding {
  id: string;
  couple: string;
  /** YYYY-MM-DD. Guests can edit until the end of this day, Africa/Johannesburg. */
  rsvpDeadline: string;
  greetingStyle: Style;
  ownerId: string;
}

export interface WeddingFunction {
  id: string;
  name: string;
  /** YYYY-MM-DD, or null while the date is still to be confirmed. */
  date: string | null;
  /** HH:MM */
  time: string;
  venue: string;
  dressCode: string;
  kind: FunctionKind;
  tone: Style;
}

export interface Side {
  id: string;
  name: string;
  createdAt: string;
}

export interface Quota {
  sideId: string;
  functionId: string;
  seats: number;
}

export interface SideAdmin {
  sideId: string;
  /** E.164 */
  phone: string;
}

export interface Household {
  id: string;
  /** The side that added the household first. Its seats count against this side. */
  sideId: string;
  /** Other sides that also have this household on their list (duplicates). */
  alsoListedBy: string[];
  name: string;
  /** E.164 */
  phone: string;
  size: number;
  token: string;
  dietaryNote: string;
  createdAt: string;
}

export interface Invitation {
  householdId: string;
  functionId: string;
  seats: number;
}

export type UpdatedBy = 'guest' | 'host';

export interface Rsvp {
  householdId: string;
  functionId: string;
  attending: boolean;
  count: number;
  updatedAt: string;
  updatedBy: UpdatedBy;
}

export type MessageKind = 'invite' | 'invite_update' | 'reminder' | 'change_notice';
export type MessageStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed';

export interface Message {
  id: string;
  householdId: string;
  kind: MessageKind;
  template: string;
  status: MessageStatus;
  error: string | null;
  /** For invites and invite updates: the functions (and seats) this message told the guest about. */
  covers: Record<string, number> | null;
  createdAt: string;
}

export interface WeddingState {
  wedding: Wedding;
  functions: WeddingFunction[];
  sides: Side[];
  quotas: Quota[];
  admins: SideAdmin[];
  households: Household[];
  invitations: Invitation[];
  rsvps: Rsvp[];
  messages: Message[];
}

export type Viewer =
  | { kind: 'owner' }
  | { kind: 'admin'; sideIds: string[] }
  | { kind: 'guest'; householdId: string };
