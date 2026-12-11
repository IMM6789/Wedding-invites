'use client';
import { useState } from 'react';
import { requestCodeAction, verifyCodeAction } from '@/server/actions';
import { Feedback, useAction } from './use-action';

export function LoginForm({ next }: { next?: string }) {
  const { pending, error, run } = useAction();
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState('');

  if (!sentTo)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => requestCodeAction(phone), (r) => {
            setSentTo(r.phone);
            setDevCode(r.devCode ?? null);
          });
        }}
        style={{ display: 'grid', gap: 12 }}
      >
        <label className="field">
          Your WhatsApp number
          <input className="in" inputMode="tel" autoComplete="tel" required placeholder="082 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <Feedback error={error} />
        <button className="btn gold" disabled={pending}>
          {pending ? 'Sending…' : 'Send me a code'}
        </button>
      </form>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => verifyCodeAction(sentTo, code, next));
      }}
      style={{ display: 'grid', gap: 12 }}
    >
      <p className="small">We sent a 6-digit code to {sentTo} on WhatsApp.</p>
      {devCode && (
        <div className="notice">
          Development mode (no WhatsApp connected): your code is <b>{devCode}</b>
        </div>
      )}
      <label className="field">
        Code
        <input
          className="in"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          pattern="\d{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          autoFocus
        />
      </label>
      <Feedback error={error} />
      <button className="btn gold" disabled={pending}>
        {pending ? 'Checking…' : 'Log in'}
      </button>
      <button type="button" className="btn alt" onClick={() => setSentTo(null)}>
        Use a different number
      </button>
    </form>
  );
}
