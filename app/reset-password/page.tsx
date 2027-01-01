import { AccountFrame } from '@/app/_components/account-frame';
import Link from 'next/link';
import { ResetPasswordForm } from './_components/reset-password-form';

export default async function ResetPasswordPage(
  props: {
    searchParams?: Promise<{ token?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  return (
    <AccountFrame title="Choose a new password" note="You'll be logged in with it right away."
      foot={<Link href="/login">Back to log in</Link>}>
      <ResetPasswordForm token={searchParams?.token} />
    </AccountFrame>
  );
}
