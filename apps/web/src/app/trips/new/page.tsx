'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { User as RoamlyUser } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { CreateTripWizard } from '@/components/trips/create-trip-wizard';
import { Skeleton } from '@/components/ui/skeleton';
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
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <Skeleton className="h-8 w-52 rounded-lg" />
        <Skeleton className="h-[520px] w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="space-y-1.5">
        <Link
          href="/trips"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C616B] hover:text-[#16181D] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to My Trips
        </Link>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#16181D] tracking-tight">
          Plan a New Trip
        </h1>
        <p className="text-sm text-[#5C616B]">
          Shape your destination, dates, party, and optional inspiration videos into a living workspace.
        </p>
      </div>

      <CreateTripWizard
        userProfile={userProfile}
        initialCity={initialCity}
        initialCountry={initialCountry}
        initialDays={initialDays}
        initialBudgetUsd={initialBudgetUsd}
        onCancel={() => router.push('/trips')}
      />
    </div>
  );
}

export default function NewTripPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <Skeleton className="h-[520px] w-full rounded-2xl" />
        </div>
      }
    >
      <NewTripWizardContent />
    </Suspense>
  );
}
