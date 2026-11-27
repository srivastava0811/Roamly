'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { User as RoamlyUser } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { CreateTripWizard } from '@/components/trips/create-trip-wizard';
import { ArrowLeft } from 'lucide-react';

function NewTripWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCity = searchParams.get('city') || undefined;
  const initialCountry = searchParams.get('country') || undefined;
  const daysRaw = Number(searchParams.get('days'));
  const budgetRaw = Number(searchParams.get('budget'));
  const initialDays = Number.isFinite(daysRaw) && daysRaw > 0 ? daysRaw : undefined;
  const initialBudgetUsd = Number.isFinite(budgetRaw) && budgetRaw > 0 ? budgetRaw : undefined;

  const [ready, setReady] = useState(false);
  const [userProfile, setUserProfile] = useState<RoamlyUser | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace('/login');
        return;
      }
      try {
        const meRes = await apiClient.getMe();
        if (!active) return;
        if (!meRes.data.onboardingCompleted) {
          router.replace('/onboarding');
          return;
        }
        setUserProfile(meRes.data);
      } catch {
        // Proceed gracefully even if profile pre-fill fails
      } finally {
        if (active) setReady(true);
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  if (!ready) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12 text-sm text-neutral-500">
        Preparing trip creation wizard...
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-emerald-700 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight">
            Create a New Trip
          </h1>
        </div>
      </div>

      <CreateTripWizard
        userProfile={userProfile}
        initialCity={initialCity}
        initialCountry={initialCountry}
        initialDays={initialDays}
        initialBudgetUsd={initialBudgetUsd}
        onCancel={() => router.push('/dashboard')}
      />
    </div>
  );
}

export default function NewTripPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 sm:px-6 py-12 text-sm text-neutral-500">
          Loading trip wizard...
        </div>
      }
    >
      <NewTripWizardContent />
    </Suspense>
  );
}
