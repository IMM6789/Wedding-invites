import Link from 'next/link';
import { shortDate } from '@/core/dates';
import { sortedFunctions } from '@/core/seats';
import { logoutAction } from '@/server/actions';
import { hostPage, mySides } from '@/server/host';
import { Tabs } from '@/ui/tabs';

export default async function WeddingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await hostPage(id);
  const fns = sortedFunctions(p.state.functions);
  const role = p.viewer.kind === 'owner' ? 'Owner' : `${mySides(p).map((s) => s.name).join(', ')} admin`;
  const span = fns.length
    ? `${fns.length} function${fns.length === 1 ? '' : 's'} · ${shortDate(fns[0].date)} – ${shortDate(fns[fns.length - 1].date)}`
    : 'No functions yet';
  return (
    <>
      <header className="host">
        <div className="wrap">
          <div className="top">
            <div>
              <h1>
                <Link href={`/w/${id}/guests`}>{p.state.wedding.couple}</Link>
              </h1>
              <div className="sub">{span}</div>
            </div>
            <div className="sub">
              {role} · <Link href="/">All weddings</Link> ·{' '}
              <form action={logoutAction}>
                <button>Log out</button>
              </form>
            </div>
          </div>
          <Tabs
            base={`/w/${id}`}
            tabs={[
              ['guests', 'Guests'],
              ['send', 'Send'],
              ['responses', 'Responses'],
              ['setup', p.viewer.kind === 'owner' ? 'Setup' : 'Functions'],
            ]}
          />
        </div>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
