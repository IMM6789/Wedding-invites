// CSV exports for the caterer and venue. Side admins get their own households' answers, and every side's numbers.
import { answersCsv, headcountsCsv } from '@/core/csv';
import { visibleState } from '@/core/visibility';
import { currentAccount } from '@/server/auth';
import { withDb } from '@/server/db';
import { viewerOf } from '@/server/host';
import { loadState } from '@/server/load';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await currentAccount();
  if (!account) return new Response('Please log in', { status: 401 });
  const viewer = await viewerOf(account.id, id);
  if (!viewer) return new Response('Not found', { status: 404 });
  const type = new URL(req.url).searchParams.get('type') === 'headcounts' ? 'headcounts' : 'answers';

  let csv: string;
  let couple: string;
  if (type === 'answers') {
    const state = await withDb({ kind: 'account', accountId: account.id }, (tx) => loadState(tx, id));
    if (!state) return new Response('Not found', { status: 404 });
    csv = answersCsv(visibleState(state, viewer));
    couple = state.wedding.couple;
  } else {
    // Numbers only, which every host may see for every side.
    const state = await withDb({ kind: 'system' }, (tx) => loadState(tx, id));
    if (!state) return new Response('Not found', { status: 404 });
    csv = headcountsCsv(state);
    couple = state.wedding.couple;
  }
  const name = `${couple.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'wedding'}-${type}.csv`;
  return new Response('﻿' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
