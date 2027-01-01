import { AccountFrame } from '@/app/_components/account-frame';
import { LoginForm } from './_components/login-form';
import Link from 'next/link';

export default async function LoginPage(
  props: {
    searchParams?: Promise<{ callbackUrl?: string; error?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  return (
    <AccountFrame title="Welcome back" note="Log in to get back to your recipes."
      foot={<>Don't have an account? <Link href="/signup">Sign up</Link></>}>
      {searchParams?.error === 'SessionExpired' && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-center text-base font-medium text-amber-900">
          Your previous session is no longer available. Log in again to continue.
        </p>
      )}
      <LoginForm callbackUrl={searchParams?.callbackUrl} />
    </AccountFrame>
  );
}
