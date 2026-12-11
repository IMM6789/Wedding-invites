import { redirect } from 'next/navigation';
import { currentAccount } from '@/server/auth';
import { LoginForm } from '@/ui/login-form';

export const metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await currentAccount()) redirect(next?.startsWith('/') && !next.startsWith('//') ? next : '/');
  return (
    <div className="guest">
      <div className="inv login">
        <p className="small" style={{ textAlign: 'center' }}>
          Wedding Week Invites
        </p>
        <h1>Log in</h1>
        <p className="lead">We&rsquo;ll send a code to your WhatsApp. No password needed.</p>
        <LoginForm next={next} />
      </div>
    </div>
  );
}
