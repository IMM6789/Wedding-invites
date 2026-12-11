'use client';
import { useState } from 'react';
import { addHousehold, importHouseholds, removeHousehold, setInvited, setSeats, setSideInvited, updateHousehold } from '@/server/actions';
import type { StatusLabel } from './status';
import { Feedback, useAction } from './use-action';

export function SideBulk({ weddingId, sideId, functionId, name }: { weddingId: string; sideId: string; functionId: string; name: string }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <button className="btn alt sm" disabled={pending} onClick={() => run(() => setSideInvited(weddingId, sideId, functionId, true))} aria-label={`Invite everyone on this side to the ${name}`}>
          All
        </button>
        <button className="btn alt sm" disabled={pending} onClick={() => run(() => setSideInvited(weddingId, sideId, functionId, false))} aria-label={`Uninvite everyone on this side from the ${name}`}>
          None
        </button>
      </div>
      <Feedback error={error} />
    </>
  );
}

export function AddHousehold({ weddingId, sideId }: { weddingId: string; sideId: string }) {
  const { pending, error, notice, setNotice, run } = useAction();
  const [form, setForm] = useState({ name: '', phone: '', size: '2' });
  const [dup, setDup] = useState<string | null>(null);

  const submit = (linkDuplicate: boolean) =>
    run(
      () => addHousehold(weddingId, { sideId, name: form.name, phone: form.phone, size: parseInt(form.size, 10) || 1, linkDuplicate }),
      (r) => {
        if (r.duplicateOf) return setDup(r.duplicateOf);
        setDup(null);
        setNotice(r.linked ? `${form.name} is on your list now, combined with ${dup}'s invite.` : `${form.name} added.`);
        setForm({ name: '', phone: '', size: form.size });
      },
    );

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <div className="fgrid">
        <label>
          Guest or household
          <input className="in" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. The Dawood family" />
        </label>
        <label>
          WhatsApp number
          <input
            className="in"
            required
            inputMode="tel"
            value={form.phone}
            onChange={(e) => {
              setDup(null);
              setForm({ ...form, phone: e.target.value });
            }}
            placeholder="082 123 4567"
          />
        </label>
        <label>
          Household size
          <input className="in" type="number" min={1} max={30} value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} />
        </label>
        <label>
          &nbsp;
          <button className="btn" disabled={pending}>
            Add guest
          </button>
        </label>
      </div>
      {dup && (
        <div className="warn" style={{ marginTop: 10, marginBottom: 0 }}>
          This number is already on <b>{dup}</b>&rsquo;s list. They&rsquo;ll get one combined invite, and their seats stay counted against {dup}.
          <div className="bar" style={{ marginTop: 8, marginBottom: 0 }}>
            <button type="button" className="btn gold sm" disabled={pending} onClick={() => submit(true)}>
              Add to our list anyway
            </button>
            <button type="button" className="btn alt sm" onClick={() => setDup(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <Feedback error={error} notice={notice} />
    </form>
  );
}

export function ImportHouseholds({ weddingId, sideId }: { weddingId: string; sideId: string }) {
  const { pending, error, run } = useAction();
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ added: number; linked: string[]; problems: { line: number; name: string; error: string }[] } | null>(null);
  return (
    <details className="card">
      <summary>Import a list</summary>
      <p className="small">
        One household per line: name, phone, household size. Paste from Excel, Google Sheets or your contacts. Numbers like 082…, +27… or with spaces are fine.
      </p>
      <textarea className="in" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Hassan Cassim, 082 111 2222, 3\nThe Dawood family, +27 72 333 4444, 5'} />
      <div className="bar" style={{ marginTop: 8 }}>
        <button
          className="btn"
          disabled={pending || !text.trim()}
          onClick={() =>
            run(
              () => importHouseholds(weddingId, sideId, text),
              (r) => {
                setResult(r);
                if (!r.problems.length) setText('');
              },
            )
          }
        >
          {pending ? 'Importing…' : 'Import'}
        </button>
      </div>
      <Feedback error={error} />
      {result && (
        <div className="notice">
          <b>
            {result.added} household{result.added === 1 ? '' : 's'} added.
          </b>
          {result.linked.length > 0 && (
            <div>
              Combined with another side&rsquo;s invite:
              <ul>
                {result.linked.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
          {result.problems.length > 0 && (
            <div className="err">
              Not imported, please fix and paste again:
              <ul>
                {result.problems.map((p) => (
                  <li key={p.line}>
                    Line {p.line} ({p.name || 'blank'}): {p.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </details>
  );
}

function Stepper({ value, min, max, label, onChange, disabled }: { value: number; min: number; max: number; label: string; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <span className="step">
      <button type="button" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer: ${label}`}>
        −
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label={`More: ${label}`}>
        +
      </button>
    </span>
  );
}

export function HouseholdCard({
  weddingId,
  household: h,
  functions,
  invited,
  status,
  shared,
  removeLabel,
}: {
  weddingId: string;
  household: { id: string; name: string; phone: string; size: number };
  functions: { id: string; name: string }[];
  invited: Record<string, number>;
  status: StatusLabel;
  shared: string | null;
  removeLabel: string;
}) {
  const { pending, error, run } = useAction();
  const [armed, setArmed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(h.name);
  const invitedFns = functions.filter((f) => invited[f.id]);
  return (
    <div className="card" aria-busy={pending}>
      <div className="g-head">
        <div>
          {editing ? (
            <form
              className="bar"
              style={{ margin: 0 }}
              onSubmit={(e) => {
                e.preventDefault();
                run(() => updateHousehold(weddingId, h.id, { name }), () => setEditing(false));
              }}
            >
              <input className="in" value={name} onChange={(e) => setName(e.target.value)} aria-label="Household name" autoFocus style={{ width: 'auto' }} />
              <button className="btn sm">Save</button>
            </form>
          ) : (
            <button className="g-name" onClick={() => setEditing(true)} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} title="Rename">
              {h.name}
            </button>
          )}
          <div className="small">
            {h.phone} · household of {h.size} · <span className={`tag ${status.tone}`}>{status.text}</span>
            {status.detail && <span> · {status.detail}</span>}
          </div>
          {shared && <div className="small">{shared}</div>}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <Stepper value={h.size} min={1} max={30} label="household size" disabled={pending} onChange={(size) => run(() => updateHousehold(weddingId, h.id, { size }))} />
          <button
            className={`x${armed ? ' arm' : ''}`}
            disabled={pending}
            onClick={() => (armed ? run(() => removeHousehold(weddingId, h.id)) : setArmed(true))}
            onBlur={() => setArmed(false)}
            aria-label={`${removeLabel}: ${h.name}`}
          >
            {armed ? 'Sure?' : '✕'}
          </button>
        </div>
      </div>
      <div className="chips">
        {functions.map((f) => (
          <button key={f.id} className="chip" aria-pressed={!!invited[f.id]} disabled={pending} onClick={() => run(() => setInvited(weddingId, h.id, f.id, !invited[f.id]))}>
            {f.name}
            {invited[f.id] ? ` · ${invited[f.id]}` : ''}
          </button>
        ))}
      </div>
      {invitedFns.length > 0 && h.size > 1 && (
        <div className="split">
          {invitedFns.map((f) => (
            <span key={f.id}>
              {f.name} seats{' '}
              <Stepper value={invited[f.id]} min={1} max={h.size} label={`${f.name} seats`} disabled={pending} onChange={(n) => run(() => setSeats(weddingId, h.id, f.id, n))} />
            </span>
          ))}
        </div>
      )}
      <Feedback error={error} />
    </div>
  );
}
