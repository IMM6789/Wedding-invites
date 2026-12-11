'use client';
import { useState } from 'react';
import { saveHostRsvp, submitGuestRsvp } from '@/server/actions';
import { Feedback, useAction } from './use-action';

export interface RsvpFunction {
  id: string;
  name: string;
  when: string;
  time: string;
  venue: string;
  dressCode: string;
  announcement: boolean;
  seats: number;
}

type Answer = { attending: boolean; count: number };

export function RsvpForm({
  target,
  functions,
  initial,
  note: initialNote,
  canEdit,
  submitted,
}: {
  target: { kind: 'guest'; token: string } | { kind: 'host'; weddingId: string; householdId: string };
  functions: RsvpFunction[];
  initial: Record<string, Answer>;
  note: string;
  canEdit: boolean;
  submitted: boolean;
}) {
  const { pending, error, setError, run } = useAction();
  const [answers, setAnswers] = useState<Record<string, Answer>>(initial);
  const [note, setNote] = useState(initialNote);
  const [done, setDone] = useState(false);
  const invite = functions.filter((f) => !f.announcement);

  const set = (id: string, a: Answer) => {
    setDone(false);
    setAnswers((x) => ({ ...x, [id]: a }));
  };

  const submit = () => {
    if (invite.some((f) => !answers[f.id])) return setError('Please answer each function.');
    const list = invite.map((f) => ({ functionId: f.id, attending: answers[f.id].attending, count: answers[f.id].attending ? answers[f.id].count : 0 }));
    run(
      () => (target.kind === 'guest' ? submitGuestRsvp(target.token, list, note) : saveHostRsvp(target.weddingId, target.householdId, list, note)),
      () => setDone(true),
    );
  };

  return (
    <>
      {functions.map((f) =>
        f.announcement ? (
          <div className="card ev" key={f.id} style={{ gridTemplateColumns: '90px 1fr', borderStyle: 'dashed' }}>
            <div className="when" style={{ fontSize: 22 }}>
              {f.when}
              <small>{f.time}</small>
            </div>
            <div>
              <h3 style={{ fontSize: 26 }}>{f.name}</h3>
              <div className="small">{f.venue}</div>
              <div className="small" style={{ marginTop: 6 }}>
                Announcement · no reply needed
              </div>
            </div>
          </div>
        ) : (
          <div className="card" key={f.id}>
            <div className="ev" style={{ gridTemplateColumns: '90px 1fr' }}>
              <div className="when" style={{ fontSize: 22 }}>
                {f.when}
                <small>{f.time}</small>
              </div>
              <div>
                <h3 style={{ fontSize: 26 }}>{f.name}</h3>
                <div className="small">
                  {f.venue}
                  {f.dressCode ? ` · Dress: ${f.dressCode}` : ''}
                </div>
                <div className="small" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                  {f.seats} seat{f.seats === 1 ? '' : 's'} reserved
                </div>
                {canEdit ? (
                  <div className="bar" style={{ margin: '10px 0 0' }}>
                    <span className="seg" role="group" aria-label={`${f.name}: are you coming?`}>
                      <button type="button" aria-pressed={answers[f.id]?.attending === true} onClick={() => set(f.id, { attending: true, count: answers[f.id]?.count || f.seats })}>
                        Attending
                      </button>
                      <button type="button" className="n" aria-pressed={answers[f.id]?.attending === false} onClick={() => set(f.id, { attending: false, count: 0 })}>
                        Can&rsquo;t make it
                      </button>
                    </span>
                    {answers[f.id]?.attending && f.seats > 1 && (
                      <span className="step" aria-label="How many people are coming">
                        <button type="button" disabled={answers[f.id].count <= 1} onClick={() => set(f.id, { attending: true, count: answers[f.id].count - 1 })} aria-label={`Fewer people for the ${f.name}`}>
                          −
                        </button>
                        <span aria-live="polite">{answers[f.id].count}</span>
                        <button type="button" disabled={answers[f.id].count >= f.seats} onClick={() => set(f.id, { attending: true, count: answers[f.id].count + 1 })} aria-label={`More people for the ${f.name}`}>
                          +
                        </button>
                      </span>
                    )}
                  </div>
                ) : (
                  <div style={{ marginTop: 8 }}>
                    {answers[f.id] ? (
                      answers[f.id].attending ? (
                        <span className="tag ok">Attending · {answers[f.id].count}</span>
                      ) : (
                        <span className="tag no">Can&rsquo;t make it</span>
                      )
                    ) : (
                      <span className="tag">No reply</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ),
      )}
      {canEdit ? (
        <>
          <label className="field" style={{ margin: '6px 0 14px' }}>
            Dietary needs or a note for the couple
            <textarea className="in" style={{ minHeight: 70 }} maxLength={500} value={note} onChange={(e) => (setDone(false), setNote(e.target.value))} />
          </label>
          <Feedback error={error} />
          <button className="btn gold" style={{ width: '100%' }} disabled={pending || !invite.length} onClick={submit}>
            {pending ? 'Saving…' : submitted || done ? 'Update my RSVP' : 'Send my RSVP'}
          </button>
          {done && (
            <p className="notice" role="status" style={{ textAlign: 'center', fontWeight: 600 }}>
              Thank you, your reply has been saved. You can change it here until the deadline.
            </p>
          )}
        </>
      ) : (
        note && <p className="small">Your note: {note}</p>
      )}
    </>
  );
}
