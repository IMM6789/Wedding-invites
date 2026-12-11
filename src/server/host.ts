// Shared plumbing for host pages and actions.
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { headcounts, type Headcounts } from '@/core/seats';
import type { Viewer, WeddingState } from '@/core/types';
import { visibleHeadcounts, visibleState } from '@/core/visibility';
import { currentAccount, type Account } from './auth';
import { withDb } from './db';
import { loadState, viewerFor } from './load';

export async function requireAccount(): Promise<Account> {
  const a = await currentAccount();
  if (!a) redirect('/login');
  return a;
}

export const viewerOf = cache(async (accountId: string, weddingId: string): Promise<Viewer | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(weddingId)) return null;
  return withDb({ kind: 'system' }, (tx) => viewerFor(tx, accountId, weddingId));
});

export interface HostPage {
  account: Account;
  viewer: Viewer;
  /** What this host may see, loaded under row-level security. */
  state: WeddingState;
  /** Every side's numbers (no names). */
  counts: Headcounts;
}

/** Everything a host page needs, once per request. */
export const hostPage = cache(async (weddingId: string): Promise<HostPage> => {
  const account = await requireAccount();
  const viewer = await viewerOf(account.id, weddingId);
  if (!viewer) notFound();
  const [rls, full] = await Promise.all([
    withDb({ kind: 'account', accountId: account.id }, (tx) => loadState(tx, weddingId)),
    withDb({ kind: 'system' }, (tx) => loadState(tx, weddingId)),
  ]);
  if (!rls || !full) notFound();
  return {
    account,
    viewer,
    // Row-level security already filtered; the core's visibility rules are applied too, as a second check.
    state: visibleState(rls, viewer),
    counts: visibleHeadcounts(headcounts(full), viewer)!,
  };
});

/** Sides this host works on: all for the owner, their own for a side admin. */
export function mySides(p: Pick<HostPage, 'viewer' | 'state'>) {
  return p.viewer.kind === 'owner' ? p.state.sides : p.state.sides.filter((s) => p.viewer.kind === 'admin' && p.viewer.sideIds.includes(s.id));
}
