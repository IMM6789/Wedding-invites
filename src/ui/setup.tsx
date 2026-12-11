'use client';
import { useState } from 'react';
import {
  addAdmin,
  addFunction,
  addSide,
  createWedding,
  notifyFunctionChange,
  removeAdmin,
  removeFunction,
  removeSide,
  renameSide,
  setQuota,
  updateFunction,
  updateWedding,
  type FunctionInput,
} from '@/server/actions';
import { STYLE_LABEL, STYLES, type Style } from '@/core/types';
import { Feedback, useAction } from './use-action';

function StyleSelect({ value, onChange, label }: { value: Style; onChange: (s: Style) => void; label: string }) {
  return (
    <label>
      {label}
      <select className="in" value={value} onChange={(e) => onChange(e.target.value as Style)} style={{ width: '100%' }}>
        {STYLES.map((s) => (
          <option key={s} value={s}>
            {STYLE_LABEL[s]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CreateWeddingForm() {
  const { pending, error, run } = useAction();
  const [f, setF] = useState({ couple: '', deadline: '', style: 'warm' as Style });
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createWedding(f));
      }}
    >
      <div className="fgrid">
        <label>
          Couple
          <input className="in" required value={f.couple} onChange={(e) => setF({ ...f, couple: e.target.value })} placeholder="Aisha & Yusuf" />
        </label>
        <label>
          RSVP deadline
          <input className="in" required type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} />
        </label>
        <StyleSelect label="Greeting style" value={f.style} onChange={(style) => setF({ ...f, style })} />
        <label>
          &nbsp;
          <button className="btn gold" disabled={pending}>
            Create wedding
          </button>
        </label>
      </div>
      <p className="small" style={{ marginBottom: 0 }}>
        Free during the pilot. The bride&rsquo;s side and groom&rsquo;s side are created for you.
      </p>
      <Feedback error={error} />
    </form>
  );
}

export function WeddingForm({ weddingId, initial }: { weddingId: string; initial: { couple: string; deadline: string; style: Style } }) {
  const { pending, error, notice, setNotice, run } = useAction();
  const [f, setF] = useState(initial);
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateWedding(weddingId, f), () => setNotice('Saved.'));
      }}
    >
      <div className="fgrid">
        <label>
          Couple
          <input className="in" required value={f.couple} onChange={(e) => setF({ ...f, couple: e.target.value })} />
        </label>
        <label>
          RSVP deadline
          <input className="in" required type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} />
        </label>
        <StyleSelect label="Greeting style (top of every invite)" value={f.style} onChange={(style) => setF({ ...f, style })} />
        <label>
          &nbsp;
          <button className="btn" disabled={pending}>
            Save
          </button>
        </label>
      </div>
      <Feedback error={error} notice={notice} />
    </form>
  );
}

const blank: FunctionInput = { name: '', date: '', time: '18:00', venue: '', dressCode: '', kind: 'invite', tone: 'warm' };

function FunctionFields({ f, setF }: { f: FunctionInput; setF: (f: FunctionInput) => void }) {
  return (
    <div className="fgrid">
      <label>
        Function
        <input className="in" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Mehndi" />
      </label>
      <label>
        Date
        <input className="in" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
      </label>
      <label>
        Time
        <input className="in" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} />
      </label>
      <label>
        Venue
        <input className="in" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} />
      </label>
      <label>
        Dress code
        <input className="in" value={f.dressCode} onChange={(e) => setF({ ...f, dressCode: e.target.value })} />
      </label>
      <StyleSelect label="Tone in the invite" value={f.tone} onChange={(tone) => setF({ ...f, tone })} />
      <label className="tick">
        <input type="checkbox" checked={f.kind === 'announcement'} onChange={(e) => setF({ ...f, kind: e.target.checked ? 'announcement' : 'invite' })} />
        Announcement only: in every invite, no RSVP and no seats (e.g. the nikah)
      </label>
    </div>
  );
}

export function AddFunctionForm({ weddingId }: { weddingId: string }) {
  const { pending, error, run } = useAction();
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button className="btn gold" onClick={() => setOpen(true)}>
        Add a function
      </button>
    );
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addFunction(weddingId, f), () => {
          setF(blank);
          setOpen(false);
        });
      }}
    >
      <FunctionFields f={f} setF={setF} />
      <div className="bar" style={{ marginTop: 10, marginBottom: 0 }}>
        <button className="btn" disabled={pending}>
          Add function
        </button>
        <button type="button" className="btn alt" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      <Feedback error={error} />
    </form>
  );
}

export function FunctionEditor({ weddingId, id, initial }: { weddingId: string; id: string; initial: FunctionInput }) {
  const { pending, error, notice, setNotice, run } = useAction();
  const [f, setF] = useState(initial);
  const [notify, setNotify] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState<{ invited: number; told: number } | null>(null);
  const changed = JSON.stringify(f) !== JSON.stringify(initial);
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (initial.kind === 'invite' && f.kind === 'announcement' && !confirm(`Make the ${f.name} an announcement? Its seats, quotas and RSVPs will be removed.`)) return;
        run(() => updateFunction(weddingId, id, f), (r) => {
          setNotify(r.notify);
          setNotice(r.notify ? null : 'Saved.');
        });
      }}
    >
      <FunctionFields f={f} setF={setF} />
      <div className="bar" style={{ marginTop: 10, marginBottom: 0 }}>
        <button className="btn" disabled={pending || !changed}>
          Save
        </button>
        <button
          type="button"
          className={`btn alt${confirmRemove ? ' rose' : ''}`}
          disabled={pending}
          onClick={() =>
            run(
              () => removeFunction(weddingId, id, !!confirmRemove),
              (r) => setConfirmRemove(r.confirm ?? null),
            )
          }
        >
          {confirmRemove ? 'Remove anyway' : 'Remove'}
        </button>
      </div>
      {confirmRemove && (
        <div className="warn" style={{ marginTop: 10, marginBottom: 0 }}>
          {confirmRemove.invited} household{confirmRemove.invited === 1 ? ' is' : 's are'} invited to the {initial.name}
          {confirmRemove.told ? `, and ${confirmRemove.told} already got an invite that mentions it` : ''}. Removing it deletes their seats and answers for it. Let
          them know yourself if it&rsquo;s cancelled.{' '}
          <button type="button" className="btn alt sm" onClick={() => setConfirmRemove(null)}>
            Keep it
          </button>
        </div>
      )}
      {notify > 0 && (
        <div className="warn" style={{ marginTop: 10, marginBottom: 0 }}>
          Saved. {notify} household{notify === 1 ? ' has' : 's have'} already been told about the {f.name}. Send them the new details?
          <div className="bar" style={{ marginTop: 8, marginBottom: 0 }}>
            <button
              type="button"
              className="btn gold sm"
              disabled={pending}
              onClick={() =>
                run(
                  () => notifyFunctionChange(weddingId, id),
                  (r) => {
                    setNotify(0);
                    setNotice(`${r.queued} update${r.queued === 1 ? '' : 's'} on the way.`);
                  },
                )
              }
            >
              Notify {notify} household{notify === 1 ? '' : 's'}
            </button>
            <button type="button" className="btn alt sm" onClick={() => setNotify(0)}>
              Not now
            </button>
          </div>
        </div>
      )}
      <Feedback error={error} notice={notice} />
    </form>
  );
}

export function SideRow({ weddingId, id, name, guests }: { weddingId: string; id: string; name: string; guests: number }) {
  const { pending, error, run } = useAction();
  const [n, setN] = useState(name);
  return (
    <div>
      <div className="bar" style={{ marginBottom: 0 }}>
        <input className="in" value={n} onChange={(e) => setN(e.target.value)} aria-label="Side name" style={{ flex: '1 1 200px', width: 'auto' }} />
        <button className="btn alt sm" disabled={pending || n === name || !n.trim()} onClick={() => run(() => renameSide(weddingId, id, n))}>
          Rename
        </button>
        <button
          className="btn alt sm"
          disabled={pending || guests > 0}
          title={guests ? 'Sides with guests can’t be removed' : undefined}
          onClick={() => confirm(`Remove ${name}?`) && run(() => removeSide(weddingId, id))}
        >
          Remove
        </button>
        <span className="small">{guests} households</span>
      </div>
      <Feedback error={error} />
    </div>
  );
}

export function AddSideForm({ weddingId }: { weddingId: string }) {
  const { pending, error, run } = useAction();
  const [n, setN] = useState('');
  return (
    <form
      className="bar"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addSide(weddingId, n), () => setN(''));
      }}
    >
      <input className="in" value={n} onChange={(e) => setN(e.target.value)} placeholder="e.g. Couple's friends" style={{ flex: '1 1 200px', width: 'auto' }} />
      <button className="btn" disabled={pending || !n.trim()}>
        Add side
      </button>
      <Feedback error={error} />
    </form>
  );
}

export function QuotaCell({ weddingId, sideId, functionId, value, used }: { weddingId: string; sideId: string; functionId: string; value: number | null; used: number }) {
  const { pending, error, run } = useAction();
  const [v, setV] = useState(value === null ? '' : String(value));
  const save = () => {
    const next = v.trim() === '' ? null : parseInt(v, 10);
    if (next === value || (next !== null && Number.isNaN(next))) return;
    run(() => setQuota(weddingId, sideId, functionId, next));
  };
  return (
    <>
      <input
        className="in"
        type="number"
        min={0}
        inputMode="numeric"
        value={v}
        disabled={pending}
        onChange={(e) => setV(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), save())}
        placeholder="None"
        aria-label="Seat quota"
      />
      <div className="small" style={{ color: value !== null && used > value ? 'var(--rose)' : undefined }}>
        {used} used
      </div>
      {error && <div className="small" style={{ color: 'var(--rose)' }}>{error}</div>}
    </>
  );
}

export function AdminsEditor({ weddingId, sideId, phones }: { weddingId: string; sideId: string; phones: { e164: string; display: string }[] }) {
  const { pending, error, run } = useAction();
  const [p, setP] = useState('');
  return (
    <div>
      {phones.map((x) => (
        <div className="bar" key={x.e164} style={{ marginBottom: 4 }}>
          <span>{x.display}</span>
          <button className="btn alt sm" disabled={pending} onClick={() => confirm(`Remove ${x.display} as an admin?`) && run(() => removeAdmin(weddingId, sideId, x.e164))}>
            Remove
          </button>
        </div>
      ))}
      <form
        className="bar"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addAdmin(weddingId, sideId, p), () => setP(''));
        }}
      >
        <input className="in" inputMode="tel" value={p} onChange={(e) => setP(e.target.value)} placeholder="Admin's WhatsApp number" style={{ flex: '1 1 200px', width: 'auto' }} />
        <button className="btn sm" disabled={pending || !p.trim()}>
          Add admin
        </button>
      </form>
      <Feedback error={error} />
    </div>
  );
}
