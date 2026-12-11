import Link from 'next/link';
import { longDate } from '@/core/dates';
import { displayPhone } from '@/core/phone';
import { logoutAction } from '@/server/actions';
import { withDb } from '@/server/db';
import { requireAccount } from '@/server/host';
import { weddingsFor } from '@/server/load';
import { CreateWeddingForm } from '@/ui/setup';

export default async function Home() {
  const account = await requireAccount();
  const weddings = await withDb({ kind: 'system' }, (tx) => weddingsFor(tx, account.id));
  return (
    <>
      <header className="host">
        <div className="wrap">
          <div className="top" style={{ paddingBottom: 18 }}>
            <div>
              <h1>Wedding Week Invites</h1>
              <div className="sub">
                Logged in as {displayPhone(account.phone)} ·{' '}
                <form action={logoutAction}>
                  <button>Log out</button>
                </form>
                {account.isOperator && (
                  <>
                    {' · '}
                    <Link href="/operator">Operator</Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>
      <main className="wrap">
        <h2 className="section" style={{ marginTop: 0 }}>
          Your weddings
        </h2>
        {weddings.length ? (
          weddings.map((w) => (
            <Link key={w.id} href={`/w/${w.id}/guests`} className="card" style={{ display: 'block', textDecoration: 'none' }}>
              <div className="g-name">{w.couple}</div>
              <div className="small">
                {w.owner ? 'Owner' : 'Side admin'} · RSVPs close {longDate(w.rsvp_deadline)}
              </div>
            </Link>
          ))
        ) : (
          <p className="small">
            No weddings yet. If a family member added you as a side admin, ask them to check they used this number.
          </p>
        )}
        <h2 className="section">Start a new wedding</h2>
        <CreateWeddingForm />
      </main>
    </>
  );
}
