'use client';
import { createElement, Fragment, useState, useTransition } from 'react';
import type { Result } from '@/server/actions';

/** Call a server action with a pending state, an error message and an optional notice. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  function run<T extends object>(fn: () => Promise<Result<T>>, onOk?: (r: { ok: true } & T) => void) {
    start(async () => {
      setError(null);
      setNotice(null);
      const r = await fn();
      if (!r.ok) setError(r.error);
      else onOk?.(r);
    });
  }
  return { pending, error, notice, setError, setNotice, run };
}

export function Feedback({ error, notice }: { error: string | null; notice?: string | null }) {
  return createElement(
    Fragment,
    null,
    error ? createElement('div', { className: 'err', role: 'alert' }, error) : null,
    notice ? createElement('div', { className: 'notice', role: 'status' }, notice) : null,
  );
}
