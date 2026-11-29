'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setHasSession(true);
        setCheckingSession(false);
      }
    });

    const verifyRecoverySession = async () => {
      const code = searchParams.get('code');
      if (code) {
        try {
          await supabase.auth.exchangeCodeForSession(code);
        } catch {
          // Non-fatal if PKCE code was already exchanged or invalid; getSession determines final state.
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (data.session) {
        setHasSession(true);
        setCheckingSession(false);
        return;
      }

      const hasHashToken =
        typeof window !== 'undefined' && window.location.hash.includes('access_token');
      if (hasHashToken) {
        fallbackTimer = setTimeout(async () => {
          const retry = await supabase.auth.getSession();
          if (!active) return;
          setHasSession(Boolean(retry.data.session));
          setCheckingSession(false);
        }, 600);
      } else {
        setCheckingSession(false);
      }
    };

    void verifyRecoverySession();

    return () => {
      active = false;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      listener.subscription.unsubscribe();
    };
  }, [searchParams]);

  useEffect(() => {
    if (!completed) return;
    const redirectTimer = setTimeout(() => {
      router.push('/dashboard');
    }, 1500);
    return () => clearTimeout(redirectTimer);
  }, [completed, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      setCompleted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-12 sm:py-20 max-w-md">
      <Card className="border-[#E8E4DD] bg-white shadow-sm rounded-3xl overflow-hidden">
        {checkingSession ? (
          <CardContent className="py-12 px-6 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F5C43] mx-auto" />
            <p className="text-sm font-medium text-[#16181D]">Verifying your recovery link...</p>
            <p className="text-xs text-[#5C616B]">Just a moment while we check your reset token.</p>
          </CardContent>
        ) : !hasSession ? (
          <>
            <CardHeader className="space-y-1.5 pb-4">
              <div className="h-10 w-10 rounded-xl bg-[#F3EFE9] text-[#5C616B] flex items-center justify-center mb-1">
                <KeyRound className="w-5 h-5" />
              </div>
              <CardTitle className="font-display text-2xl">Reset link expired or invalid</CardTitle>
              <CardDescription>
                This password recovery link has expired or has already been used. Request a fresh one-time link to continue.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link href="/login?mode=forgot" className="block">
                <Button className="w-full rounded-xl">Request a New Reset Link</Button>
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center w-full gap-1.5 text-xs font-medium text-[#5C616B] hover:text-[#16181D] py-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </Link>
            </CardContent>
          </>
        ) : completed ? (
          <CardContent className="py-10 px-6 space-y-5">
            <div className="rounded-2xl border border-[#D1EBDF] bg-[#EAF5F0] p-4 flex items-start gap-3 text-[#0B4633]">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#0F5C43]" />
              <div className="space-y-1">
                <div className="text-sm font-semibold">Password updated!</div>
                <p className="text-xs leading-relaxed">
                  Redirecting you to your workspace...
                </p>
              </div>
            </div>
            <Link href="/dashboard" className="block">
              <Button className="w-full rounded-xl">Continue to Roamly</Button>
            </Link>
          </CardContent>
        ) : (
          <>
            <CardHeader className="space-y-1.5">
              <div className="h-10 w-10 rounded-xl bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center mb-1">
                <KeyRound className="w-5 h-5" />
              </div>
              <CardTitle className="font-display text-2xl">Choose a new password</CardTitle>
              <CardDescription>
                Enter a strong password of at least 8 characters for your Roamly account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="newPassword" className="block text-xs font-medium text-[#16181D]">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="newPassword"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full h-10 rounded-lg border border-[#DDD7CE] bg-white pl-3.5 pr-10 py-2 text-sm text-[#16181D] placeholder:text-[#8E939D] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 text-[#5C616B] hover:text-[#16181D]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="confirmPassword"
                    className="block text-xs font-medium text-[#16181D]"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full h-10 rounded-lg border border-[#DDD7CE] bg-white px-3.5 py-2 text-sm text-[#16181D] placeholder:text-[#8E939D] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43]"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#F2CACA] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#913030]"
                  >
                    {error}
                  </div>
                )}

                <Button type="submit" size="lg" className="w-full rounded-xl" disabled={submitting}>
                  {submitting ? 'Updating password...' : 'Update Password'}
                </Button>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#5C616B]">
          Loading password reset...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
