import { AccountFrame } from '@/app/_components/account-frame';
import Link from 'next/link';
import { ForgotPasswordForm } from './_components/forgot-password-form';

export default function ForgotPasswordPage() {
  return (
    <AccountFrame title="Forgot your password?" note="Enter your email and we'll send you a link to choose a new one."
      foot={<>Remembered it? <Link href="/login">Log in</Link></>}>
      <ForgotPasswordForm />
    </AccountFrame>
  );
}
