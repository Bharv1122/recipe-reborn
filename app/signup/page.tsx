import { AccountFrame } from '@/app/_components/account-frame';
import { SignupForm } from './_components/signup-form';
import Link from 'next/link';

export default async function SignupPage(
  props: {
    searchParams?: Promise<{ unlock?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const fromUnlock = Boolean(searchParams?.unlock);

  return (
    <AccountFrame title={fromUnlock ? 'Create your free account' : 'Create your account'} note={fromUnlock ? 'Keep your recipes, set your food preferences and get 3 free recipes a month.' : 'Save your fresh recipes and cook real food.'} small="Free to start · 3 recipes a month · no card required"
      foot={<>Already have an account? <Link href="/login">Log in</Link></>}>
      <SignupForm />
    </AccountFrame>
  );
}
