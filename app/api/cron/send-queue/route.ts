// Sends messages that were held back by the daily WhatsApp limit. Called by Vercel Cron (see vercel.json).
import { drainQueue } from '@/server/messaging';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
  const run = await drainQueue();
  return Response.json(run ?? { skipped: 'another run is in progress' });
}
