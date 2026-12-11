// Date helpers that don't depend on the server's locale or time zone.

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** South Africa has no daylight saving: SAST is always UTC+2. */
const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;

function parts(d: string | null): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d ?? '');
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function isValidDate(d: string | null | undefined): d is string {
  const p = parts(d ?? null);
  if (!p) return false;
  const x = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return x.getUTCFullYear() === p[0] && x.getUTCMonth() === p[1] - 1 && x.getUTCDate() === p[2];
}

/** "Thu 11 Mar" */
export function shortDate(d: string | null): string {
  const p = parts(d);
  if (!p) return 'Date TBC';
  const x = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return `${WD[x.getUTCDay()]} ${p[2]} ${MON[p[1] - 1]}`;
}

/** "20 February 2027" */
export function longDate(d: string | null): string {
  const p = parts(d);
  return p ? `${p[2]} ${MONTH[p[1] - 1]} ${p[0]}` : 'Date TBC';
}

/** The instant the RSVP deadline passes: midnight at the end of the deadline day, Johannesburg time. */
export function deadlineCutoff(deadline: string): Date {
  const p = parts(deadline);
  if (!p) throw new Error(`Invalid deadline ${deadline}`);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + 1) - SAST_OFFSET_MS);
}

export function isBeforeDeadline(deadline: string, now: Date): boolean {
  return now.getTime() < deadlineCutoff(deadline).getTime();
}

/** Sort key so functions without a date go last. */
export function whenKey(f: { date: string | null; time: string }): string {
  return `${f.date ?? '9999-99-99'}T${f.time || '99:99'}`;
}
