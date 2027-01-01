'use client';

import { useEffect, useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Mail, Lock, Eye, EyeOff, Ticket } from 'lucide-react';
import toast from 'react-hot-toast';
import { trackFunnelEvent } from '@/lib/funnel-analytics';

export function SignupForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showCommunityCode, setShowCommunityCode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    void trackFunnelEvent('signup_viewed');
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!adultConfirmed) {
      toast.error('Confirm that you are 18 or older to create an account.');
      return;
    }

    if (password?.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setIsLoading(true);

    // First-touch attribution captured by SrcCapture (?src= on any landing URL)
    let src: string | null = null;
    try {
      src = localStorage.getItem('rr_src');
    } catch {
      // localStorage unavailable — attribution is best-effort
    }

    try {
      const response = await fetch('/api/signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password,
          // The confirm-password field was removed from the form (it depresses
          // signup conversion); the API still validates it, so mirror password.
          confirmPassword: password,
          adultConfirmed,
          ...(src ? { src } : {}),
          ...(code.trim() ? { code: code.trim() } : {}),
        }),
      });

      const data = await response.json();

      if (!response?.ok) {
        toast.error(data?.error ?? 'Something went wrong');
        return;
      }

      // Optional analytics must not delay sign-in after the account is created.
      void trackFunnelEvent('signup_completed');

      toast.success('Account created successfully!');

      // Sign in the user after successful signup
      const signInResult = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (signInResult?.error) {
        toast.error('Please login with your credentials');
        router.push('/login');
      } else {
        router.replace('/generator');
        router.refresh();
      }
    } catch (error) {
      console.error('Signup error:', error);
      toast.error('Something went wrong');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="border-0 shadow-xl">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e?.target?.value ?? '')}
                required
                className="pl-10"
                disabled={isLoading}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e?.target?.value ?? '')}
                required
                className="pl-10 pr-10"
                disabled={isLoading}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                disabled={isLoading}
                onMouseDown={event => event.preventDefault()}
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCommunityCode((current) => !current)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
            aria-expanded={showCommunityCode}
          >
            <Ticket className="h-4 w-4" />
            Have a community code?
          </button>
          {showCommunityCode && (
            <div className="space-y-2">
              <Label htmlFor="code">Community code</Label>
              <Input
                id="code"
                value={code}
                onChange={(e) => setCode(e?.target?.value ?? '')}
                placeholder="Enter community code"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={isLoading}
              />
            </div>
          )}
          <div className="flex min-h-11 items-center gap-3">
            <input
              id="adult-confirmed"
              type="checkbox"
              checked={adultConfirmed}
              onChange={(event) => setAdultConfirmed(event.target.checked)}
              required
              disabled={isLoading}
              className="h-5 w-5 accent-emerald-700"
            />
            <Label htmlFor="adult-confirmed" className="cursor-pointer leading-5">
              I confirm I am 18 or older.
            </Label>
          </div>
          <Button
            type="submit"
            className="h-14 w-full rounded-[14px] bg-emerald-800 text-lg font-bold text-white hover:bg-emerald-700"
            disabled={isLoading || !adultConfirmed}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              'Sign up'
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
