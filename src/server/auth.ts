// Login with a one-time code sent to WhatsApp. Hosts are accounts; guests never log in.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { normalizePhone } from '@/core/phone';
import { config } from './config';
import { withDb } from './db';
import { messenger } from './messaging';

const COOKIE = 'ww_session';
const CODE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CODES_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

const hash = (s: string) => createHmac('sha256', config.authSecret()).update(s).digest('hex');

export type CodeRequest = { ok: true; phone: string; devCode?: string } | { ok: false; error: string };

export async function requestLoginCode(phoneInput: string): Promise<CodeRequest> {
  const p = normalizePhone(phoneInput);
  if (!p.ok) return { ok: false, error: p.error };
  const phone = p.e164;
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');

  const limited = await withDb({ kind: 'system' }, async (tx) => {
    const [r] = await tx.query(`select count(*)::int as n from login_codes where phone = $1 and created_at > now() - interval '1 hour'`, [phone]);
    if (r.n >= MAX_CODES_PER_HOUR) return true;
    await tx.query(`insert into login_codes (phone, code_hash, expires_at) values ($1, $2, $3)`, [phone, hash(`${phone}:${code}`), new Date(Date.now() + CODE_TTL_MS)]);
    return false;
  });
  if (limited) return { ok: false, error: 'Too many codes requested. Please wait an hour and try again.' };

  const sent = await messenger().send({ to: phone, template: 'login_code', params: [code] });
  await withDb({ kind: 'system' }, (tx) =>
    tx.query(
      `insert into messages (phone, kind, template, params, status, provider_id, error, sent_at, failed_at)
       values ($1, 'login_code', 'login_code', '[]'::jsonb, $2, $3, $4, case when $2 = 'sent' then now() end, case when $2 = 'failed' then now() end)`,
      [phone, sent.ok ? 'sent' : 'failed', sent.ok ? sent.providerId : null, sent.ok ? null : sent.error],
    ),
  );
  if (!sent.ok) return { ok: false, error: `We couldn't send a WhatsApp to that number: ${sent.error}` };
  return { ok: true, phone, devCode: config.showDevCodes() ? code : undefined };
}

export type VerifyResult = { ok: true; accountId: string } | { ok: false; error: string };

export async function verifyLoginCode(phoneInput: string, codeInput: string): Promise<VerifyResult> {
  const p = normalizePhone(phoneInput);
  if (!p.ok) return { ok: false, error: p.error };
  const code = codeInput.replace(/\D/g, '');
  const result = await withDb({ kind: 'system' }, async (tx): Promise<VerifyResult> => {
    const [row] = await tx.query(
      `select id, code_hash, attempts from login_codes where phone = $1 and used_at is null and expires_at > now()
       order by created_at desc limit 1 for update`,
      [p.e164],
    );
    if (!row) return { ok: false, error: 'That code has expired. Ask for a new one.' };
    if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'Too many wrong tries. Ask for a new code.' };
    const a = Buffer.from(hash(`${p.e164}:${code}`), 'hex');
    const b = Buffer.from(row.code_hash, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await tx.query(`update login_codes set attempts = attempts + 1 where id = $1`, [row.id]);
      return { ok: false, error: "That code isn't right. Check the WhatsApp message and try again." };
    }
    await tx.query(`update login_codes set used_at = now() where id = $1`, [row.id]);
    const [acc] = await tx.query(
      `insert into accounts (phone) values ($1) on conflict (phone) do update set phone = excluded.phone returning id`,
      [p.e164],
    );
    return { ok: true, accountId: acc.id };
  });
  if (!result.ok) return result;

  const token = randomBytes(32).toString('base64url');
  await withDb({ kind: 'system' }, (tx) =>
    tx.query(`insert into sessions (token_hash, account_id, expires_at) values ($1, $2, $3)`, [hash(token), result.accountId, new Date(Date.now() + SESSION_TTL_MS)]),
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
  return result;
}

export interface Account {
  id: string;
  phone: string;
  isOperator: boolean;
}

/** The logged-in host, once per request. */
export const currentAccount = cache(async (): Promise<Account | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await withDb({ kind: 'system' }, (tx) =>
    tx.query(`select a.id, a.phone from sessions s join accounts a on a.id = s.account_id where s.token_hash = $1 and s.expires_at > now()`, [hash(token)]),
  );
  return row ? { id: row.id, phone: row.phone, isOperator: config.operatorPhones().includes(row.phone) } : null;
});

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await withDb({ kind: 'system' }, (tx) => tx.query(`delete from sessions where token_hash = $1`, [hash(token)]));
  jar.delete(COOKIE);
}

/** RSVP tokens: 128 bits, URL-safe. */
export const newRsvpToken = () => randomBytes(16).toString('base64url');
