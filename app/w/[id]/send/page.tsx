import Link from 'next/link';
import { compose, rsvpLink } from '@/core/compose';
import { displayPhone } from '@/core/phone';
import { inviteFunctions } from '@/core/seats';
import { inviteStatus, reminderTargets, sendNeeded } from '@/core/sending';
import { config } from '@/server/config';
import { hostPage, mySides } from '@/server/host';
import { queueSummary } from '@/server/messaging';
import { RemindAll, RetryQueue, SendAll, SendOne } from '@/ui/send';
import { pickSide, SidePicker } from '@/ui/side-picker';
import { statusLabel } from '@/ui/status';

export const metadata = { title: 'Send' };

export default async function SendPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ side?: string; show?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const p = await hostPage(id);
  const { state } = p;
  const sides = mySides(p);
  const side = pickSide(sides, sp.side);
  if (!side) return <p className="empty">You don&rsquo;t manage any side of this wedding.</p>;
  const show = sp.show === 'all' || sp.show === 'failed' ? sp.show : 'todo';
  const linkBase = config.appUrl();
  const onSide = state.households.filter((h) => h.sideId === side.id || h.alsoListedBy.includes(side.id));
  const withInvites = onSide.filter((h) => state.invitations.some((i) => i.householdId === h.id));
  const todo = withInvites.filter((h) => sendNeeded(state, h.id));
  const failed = withInvites.filter((h) => inviteStatus(state, h.id)?.status === 'failed');
  const list = show === 'todo' ? todo : show === 'failed' ? failed : withInvites;
  const ids = withInvites.map((h) => h.id);
  const remind = reminderTargets(state, ids);
  const q = await queueSummary(id);
  const href = (s: Record<string, string>) => `/w/${id}/send?${new URLSearchParams({ side: side.id, ...s })}`;

  return (
    <>
      <SidePicker sides={sides} current={side.id} href={(s) => `/w/${id}/send?side=${s}`} />
      <div className="card">
        <div className="g-head" style={{ flexWrap: 'wrap' }}>
          <SendAll weddingId={id} sideId={side.id} count={todo.length} />
          <RemindAll
            weddingId={id}
            sideId={side.id}
            total={remind.length}
            functions={inviteFunctions(state).map((f) => ({ id: f.id, name: f.name, count: reminderTargets(state, ids, f.id).length }))}
          />
        </div>
        <p className="small" style={{ marginBottom: 0 }}>
          Each household gets one WhatsApp listing only their functions, plus the announcements and their own RSVP link. Households invited to more
          functions later get a short update about just the new ones.
        </p>
        <p className="small" style={{ marginBottom: 0 }}>
          WhatsApp limit: {q.usedToday} of {q.limit} people messaged in the last 24 hours.
          {q.queued > 0 && <> {q.queued} message{q.queued === 1 ? ' is' : 's are'} waiting and will go out automatically when the limit allows. </>}
        </p>
        {q.queued > 0 && <RetryQueue weddingId={id} />}
      </div>

      <div className="bar">
        <Link className="chip" href={href({})} aria-current={show === 'todo' ? 'true' : undefined}>
          To send ({todo.length})
        </Link>
        <Link className="chip" href={href({ show: 'failed' })} aria-current={show === 'failed' ? 'true' : undefined}>
          Failed ({failed.length})
        </Link>
        <Link className="chip" href={href({ show: 'all' })} aria-current={show === 'all' ? 'true' : undefined}>
          Everyone ({withInvites.length})
        </Link>
      </div>

      {list.map((h) => {
        const need = sendNeeded(state, h.id);
        const preview = compose(state, h.id, need ?? 'invite', { linkBase });
        const st = statusLabel(state, h.id);
        const canRemind = remind.includes(h.id);
        return (
          <div className="card" key={h.id}>
            <div className="g-head">
              <div>
                <div className="g-name">{h.name}</div>
                <div className="small">
                  {displayPhone(h.phone)} · household of {h.size}
                </div>
              </div>
              <span className={`tag ${st.tone}`}>{st.text}</span>
            </div>
            {st.detail && <div className="err">{st.detail}. Contact them another way, or check the number.</div>}
            {preview.ok && (
              <>
                <div className="small" style={{ marginTop: 8 }}>
                  {need === 'invite_update' ? 'Update they will get:' : need ? 'Message they will get:' : 'Their invite:'}
                </div>
                <div className="msg">{preview.message.text}</div>
              </>
            )}
            <div className="bar" style={{ marginBottom: 0 }}>
              {need && <SendOne weddingId={id} householdId={h.id} kind="invite" label={need === 'invite_update' ? 'Send update' : st.tone === 'no' ? 'Try again' : 'Send invite'} />}
              {canRemind && <SendOne weddingId={id} householdId={h.id} kind="reminder" label="Send reminder" />}
              <a className="btn alt" href={rsvpLink('', h.token)} target="_blank" rel="noopener">
                Their RSVP page
              </a>
            </div>
          </div>
        );
      })}
      {!list.length && (
        <div className="empty">
          {show === 'todo' ? (withInvites.length ? 'Everyone has their invite. 🎉' : 'Tick some functions for your guests first.') : 'Nothing here.'}
        </div>
      )}
    </>
  );
}
