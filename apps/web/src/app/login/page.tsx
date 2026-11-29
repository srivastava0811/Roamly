'use client';

import { FormEvent, Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocationImage } from '@/components/ui/location-image';
import { ArrowLeft, Compass, Eye, EyeOff } from 'lucide-react';

type AuthMode = 'signin' | 'signup' | 'forgot';

function resolveModeParam(modeParam: string | null): AuthMode {
  if (modeParam === 'signup') return 'signup';
  if (modeParam === 'forgot') return 'forgot';
  return 'signin';
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = resolveModeParam(searchParams.get('mode'));

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(resolveModeParam(searchParams.get('mode')));
  }, [searchParams]);

  const routeAuthenticatedUser = useCallback(async () => {
    try {
      const res = await apiClient.getMe();
      router.push(res.data.onboardingCompleted ? '/dashboard' : '/onboarding');
    } catch {
      router.push('/dashboard');
    }
  }, [router]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      router.replace('/reset-password');
      return;
    }
    if (searchParams.get('type') === 'recovery') {
      router.replace('/reset-password');
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        routeAuthenticatedUser();
      }
    });
  }, [routeAuthenticatedUser, router, searchParams]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === 'forgot') {
        const redirectTo = `${window.location.origin}/reset-password`;
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo,
        });
        if (resetError) {
          setError(resetError.message);
          return;
        }
        setMessage(
          `If an account exists for ${email.trim()}, we've sent a password reset link. Open the link from your email to choose a new password.`
        );
      } else if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        await routeAuthenticatedUser();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || undefined,
            },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          await routeAuthenticatedUser();
        } else {
          setMessage(
            'Account created. Please check your inbox to confirm your email before signing in.'
          );
          setMode('signin');
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-14 max-w-5xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-[#E8E4DD] bg-white overflow-hidden shadow-sm">
        {/* Left Visual Editorial Panel */}
        <div className="hidden lg:block lg:col-span-6 relative min-h-[540px]">
          <LocationImage
            query={{
              name: 'Santorini',
              city: 'Santorini',
              country: 'Greece',
              isDestinationLevel: true,
              allowDestinationContext: true,
            }}
            aspectClassName="h-full w-full"
            className="h-full"
            priority
            showAttribution
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/10" />
            <div className="absolute bottom-8 left-8 right-8 text-white space-y-2">
              <div className="inline-flex items-center gap-1.5 glass-dark rounded-full px-3 py-1 text-xs">
                <Compass className="w-3.5 h-3.5" />
                Roamly Travel Journal
              </div>
              <h2 className="font-display text-2xl font-semibold leading-snug">
                Every great journey starts with a calm, clear plan.
              </h2>
              <p className="text-xs text-white/85 leading-relaxed">
                Save destinations you love, bring in YouTube discoveries, and organize realistic daily schedules.
              </p>
            </div>
          </LocationImage>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
          <div className="space-y-6 max-w-sm mx-auto w-full">
            {mode === 'forgot' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setMessage(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C616B] hover:text-[#16181D] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
            ) : (
              <div className="flex rounded-xl bg-[#F3EFE9] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setMessage(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${
                    mode === 'signin'
                      ? 'bg-white text-[#16181D] shadow-xs'
                      : 'text-[#5C616B] hover:text-[#16181D]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                    setMessage(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${
                    mode === 'signup'
                      ? 'bg-white text-[#16181D] shadow-xs'
                      : 'text-[#5C616B] hover:text-[#16181D]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <div className="space-y-1">
              <h1 className="font-display text-2xl font-semibold text-[#16181D]">
                {mode === 'forgot'
                  ? 'Reset your password'
                  : mode === 'signin'
                  ? 'Welcome back'
                  : 'Create your Roamly account'}
              </h1>
              <p className="text-sm text-[#5C616B]">
                {mode === 'forgot'
                  ? "Enter the email address on your account and we'll send a secure one-time link to set a new password."
                  : mode === 'signin'
                  ? 'Sign in to continue planning your upcoming trips.'
                  : 'Start with a quick taste quiz tailored to your travel style.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <Input
                  id="fullName"
                  label="Full Name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Morgan"
                />
              )}

              <Input
                id="email"
                label="Email Address"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />

              {mode !== 'forgot' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="password" className="block text-xs font-medium text-[#16181D]">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setError(null);
                          setMessage(null);
                        }}
                        className="text-xs font-medium text-[#0F5C43] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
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
              )}

              {error && (
                <div role="alert" className="rounded-xl border border-[#F2CACA] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#913030]">
                  {error}
                </div>
              )}

              {message && (
                <div className="rounded-xl border border-[#D1EBDF] bg-[#EAF5F0] px-3.5 py-2.5 text-xs text-[#0B4633]">
                  {message}
                </div>
              )}

              <Button type="submit" size="lg" className="w-full rounded-xl" disabled={loading}>
                {mode === 'forgot'
                  ? loading
                    ? 'Sending link...'
                    : 'Send Reset Link'
                  : loading
                  ? 'Please wait...'
                  : mode === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#5C616B]">
          Loading authentication...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
