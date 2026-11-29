'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User as RoamlyUser } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/empty-state';
import { ThemeSegmentedControl } from '@/components/theme/theme-toggle';
import { useTheme } from '@/components/theme/theme-provider';
import { Eye, EyeOff, KeyRound, LogOut, Mail, Palette, SlidersHorizontal, UserCheck } from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  const { theme, resolvedTheme } = useTheme();
  const [profile, setProfile] = useState<RoamlyUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace('/login');
        return;
      }
      try {
        const res = await apiClient.getMe();
        if (active) setProfile(res.data);
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load account settings.');
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) {
        setPasswordError(updateErr.message);
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordSuccess('Your password has been updated.');
    } catch (err: unknown) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-10 max-w-3xl space-y-5">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-3xl space-y-6">
      <div className="border-b border-[#E8E4DD] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#16181D]">
          Account &amp; Settings
        </h1>
        <p className="text-sm text-[#5C616B] mt-1">
          Manage your profile details, preferred currency, and default trip preferences.
        </p>
      </div>

      {error && <ErrorState message={error} />}

      {profile && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#0F5C43]" />
                Profile &amp; Account
              </CardTitle>
              <CardDescription>Connected Supabase traveler profile.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                  <div className="text-xs text-[#5C616B]">Name</div>
                  <div className="font-medium text-[#16181D] mt-0.5">
                    {profile.fullName || 'Traveler'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                  <div className="text-xs text-[#5C616B] flex items-center gap-1">
                    <Mail className="w-3 h-3" /> Email
                  </div>
                  <div className="font-medium text-[#16181D] mt-0.5 truncate">{profile.email}</div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                  <div className="text-xs text-[#5C616B]">Preferred Currency</div>
                  <div className="font-medium text-[#16181D] mt-0.5">{profile.preferredCurrency}</div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                  <div className="text-xs text-[#5C616B]">Locale</div>
                  <div className="font-medium text-[#16181D] mt-0.5">{profile.locale}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#0F5C43]" />
                    Default Travel Preferences
                  </CardTitle>
                  <CardDescription>
                    Applied automatically when creating trips or discovering curated destinations.
                  </CardDescription>
                </div>
                <Link href="/settings/preferences">
                  <Button size="sm" variant="outline" className="gap-1.5">
                    Edit Preferences
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {profile.preferences ? (
                <div className="space-y-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="success">
                      Pace: {profile.preferences.travelPace.replace('_', ' ')}
                    </Badge>
                    <Badge variant="secondary">
                      Tier: {profile.preferences.budgetTier.replace('_', ' ')}
                    </Badge>
                    {profile.preferences.dietaryPreferences.map((d) => (
                      <Badge key={d} variant="terracotta">
                        {d}
                      </Badge>
                    ))}
                    {profile.preferences.accessibilityNeeds.map((a) => (
                      <Badge key={a} variant="outline">
                        {a}
                      </Badge>
                    ))}
                  </div>
                  {profile.preferences.interests.length > 0 && (
                    <p className="text-xs text-[#5C616B]">
                      <strong>Interests:</strong> {profile.preferences.interests.join(', ')}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#5C616B]">
                  No custom travel preferences saved yet. Customize your style anytime.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#0F5C43]" />
                Appearance
              </CardTitle>
              <CardDescription>
                Choose Light, Dark, or follow your device&apos;s system setting.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="max-w-sm">
                <ThemeSegmentedControl />
              </div>
              <p className="text-xs text-[#5C616B]">
                Active mode: <span className="font-medium text-[#16181D] capitalize">{theme}</span>
                {theme === 'system' ? ` (currently ${resolvedTheme})` : ''}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0F5C43]" />
                Password &amp; Security
              </CardTitle>
              <CardDescription>
                Update the password used to sign in with your email address.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleUpdatePassword} className="space-y-4 max-w-md">
                <div className="space-y-1.5">
                  <label htmlFor="settingsNewPassword" className="block text-xs font-medium text-[#16181D]">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="settingsNewPassword"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full h-10 rounded-lg border border-[#DDD7CE] bg-white pl-3.5 pr-10 py-2 text-sm text-[#16181D] placeholder:text-[#8E939D] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 text-[#5C616B] hover:text-[#16181D]"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="settingsConfirmPassword" className="block text-xs font-medium text-[#16181D]">
                    Confirm New Password
                  </label>
                  <input
                    id="settingsConfirmPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full h-10 rounded-lg border border-[#DDD7CE] bg-white px-3.5 py-2 text-sm text-[#16181D] placeholder:text-[#8E939D] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43]"
                  />
                </div>

                {passwordError && (
                  <div role="alert" className="rounded-xl border border-[#F2CACA] bg-[#FDF4F4] px-3.5 py-2.5 text-xs text-[#913030]">
                    {passwordError}
                  </div>
                )}

                {passwordSuccess && (
                  <div className="rounded-xl border border-[#D1EBDF] bg-[#EAF5F0] px-3.5 py-2.5 text-xs text-[#0B4633]">
                    {passwordSuccess}
                  </div>
                )}

                <Button type="submit" size="sm" disabled={updatingPassword}>
                  {updatingPassword ? 'Updating...' : 'Update Password'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[#16181D]">Session</div>
                <p className="text-xs text-[#5C616B]">Sign out of your account on this browser.</p>
              </div>
              <Button variant="outline" size="sm" onClick={handleSignOut} className="gap-1.5 text-[#C93B3B] hover:text-[#AA2B2B]">
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
