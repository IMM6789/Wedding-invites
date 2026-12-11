'use client';
import { useState } from 'react';
import { processQueueNow, sendInvites, sendReminders } from '@/server/actions';
import { Feedback, useAction } from './use-action';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function SendAll({ weddingId, sideId, count }: { weddingId: string; sideId: string; count: number }) {
  const { pending, error, notice, setNotice, run } = useAction();
  const [armed, setArmed] = useState(false);
  return (
    <div>
      <button
        className="btn gold"
        disabled={pending || count === 0}
        onClick={() => {
          if (!armed) return setArmed(true);
          setArmed(false);
          run(() => sendInvites(weddingId, { sideId }), (r) => setNotice(`${plural(r.queued, 'invite')} on the way.`));
        }}
      >
        {count === 0 ? 'Everyone has their invite' : armed ? `Tap again to send ${plural(count, 'invite')}` : `Send to all ${plural(count, 'household')}`}
      </button>
      <Feedback error={error} notice={notice} />
    </div>
  );
}

export function RemindAll({ weddingId, sideId, total, functions }: { weddingId: string; sideId: string; total: number; functions: { id: string; name: string; count: number }[] }) {
  const { pending, error, notice, setNotice, run } = useAction();
  const [fn, setFn] = useState('');
  const count = fn ? functions.find((f) => f.id === fn)?.count ?? 0 : total;
  return (
    <div>
      <div className="bar" style={{ marginBottom: 0 }}>
        <select className="in" value={fn} onChange={(e) => setFn(e.target.value)} aria-label="Which function to remind about">
          <option value="">Any function</option>
          {functions.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.count})
            </option>
          ))}
        </select>
        <button
          className="btn alt"
          disabled={pending || count === 0}
          onClick={() => run(() => sendReminders(weddingId, { sideId, functionId: fn || undefined }), (r) => setNotice(`${plural(r.queued, 'reminder')} on the way.`))}
        >
          Remind {plural(count, 'household')} who haven&rsquo;t replied
        </button>
      </div>
      <Feedback error={error} notice={notice} />
    </div>
  );
}

export function SendOne({ weddingId, householdId, label, kind }: { weddingId: string; householdId: string; label: string; kind: 'invite' | 'reminder' }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <button
        className={kind === 'invite' ? 'btn' : 'btn alt'}
        disabled={pending}
        onClick={() => run(() => (kind === 'invite' ? sendInvites(weddingId, { householdId }) : sendReminders(weddingId, { householdId })))}
      >
        {pending ? 'Sending…' : label}
      </button>
      <Feedback error={error} />
    </>
  );
}

export function RetryQueue({ weddingId }: { weddingId: string }) {
  const { pending, error, notice, setNotice, run } = useAction();
  return (
    <>
      <button className="btn alt sm" disabled={pending} onClick={() => run(() => processQueueNow(weddingId), (r) => setNotice(r.deferred ? `${r.sent} sent; ${r.deferred} still waiting for the daily limit.` : `${r.sent} sent.`))}>
        Try sending now
      </button>
      <Feedback error={error} notice={notice} />
    </>
  );
}
