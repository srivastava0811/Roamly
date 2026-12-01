'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { formatMoney, calculateDaysBetween } from '@roamly/shared-utils';
import { CuratedDestinationSummary, Trip, User as RoamlyUser } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { LocationImage } from '@/components/ui/location-image';
import {
  ArrowRight,
  Bookmark,
  Calendar,
  Compass,
  Luggage,
  Plus,
  SlidersHorizontal,
  Users,
} from 'lucide-react';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<RoamlyUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [trips, setTrips] = useState<Trip[]>([]);
  const [recommended, setRecommended] = useState<CuratedDestinationSummary[]>([]);
  const [savedDestinations, setSavedDestinations] = useState<CuratedDestinationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  const loadDashboardData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const [profileRes, tripsRes, savedRes, exploreRes] = await Promise.all([
          apiClient.getMe(),
          apiClient.getTrips(),
          apiClient.getSavedDestinations().catch(() => ({ data: [] as CuratedDestinationSummary[] })),
          apiClient
            .getExploreDestinations({ match_my_preferences: true })
            .catch(() => ({ data: [] as CuratedDestinationSummary[] })),
        ]);

        if (!profileRes.data.onboardingCompleted) {
          router.replace('/onboarding');
          return;
        }

        setUserProfile(profileRes.data);
        setTrips(tripsRes.data);
        setSavedDestinations(savedRes.data);
        setRecommended(exploreRes.data.slice(0, 4));
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to load your travel home.');
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    let active = true;

    const syncAuthAndDashboard = (nextUser: User | null) => {
      if (!active) return;
      setUser((prev) => (prev?.id === nextUser?.id ? prev : nextUser));
      setAuthReady(true);

      if (nextUser) {
        if (loadedUserIdRef.current !== nextUser.id) {
          loadedUserIdRef.current = nextUser.id;
          void loadDashboardData();
        }
      } else {
        loadedUserIdRef.current = null;
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      syncAuthAndDashboard(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      syncAuthAndDashboard(session?.user ?? null);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadDashboardData]);

  const handleToggleSaveDestination = async (dest: CuratedDestinationSummary) => {
    setTogglingSlug(dest.slug);
    const nextSaved = !dest.isSaved;
    setRecommended((prev) =>
      prev.map((d) => (d.slug === dest.slug ? { ...d, isSaved: nextSaved } : d))
    );
    try {
      if (dest.isSaved) {
        await apiClient.unsaveDestination(dest.slug);
        setSavedDestinations((prev) => prev.filter((s) => s.slug !== dest.slug));
      } else {
        await apiClient.saveDestination(dest.slug);
        setSavedDestinations((prev) => [{ ...dest, isSaved: true }, ...prev]);
      }
    } catch {
      // Roll back optimistic state cleanly
      setRecommended((prev) =>
        prev.map((d) => (d.slug === dest.slug ? { ...d, isSaved: dest.isSaved } : d))
      );
    } finally {
      setTogglingSlug(null);
    }
  };

  if (authReady && !user) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-16 max-w-xl">
        <EmptyState
          icon={<Compass className="w-5 h-5" />}
          title="Sign in to view your travel home"
          description="Your upcoming trips, saved destinations, and personal recommendations await."
          action={
            <Link href="/login">
              <Button>Sign In</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const firstName =
    userProfile?.fullName?.split(' ')[0] || user?.email?.split('@')[0] || 'Traveler';

  const upcomingTrip = trips[0] ?? null;
  const secondaryTrips = trips.slice(1, 4);

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-6xl space-y-10">
      {/* Personal Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E8E4DD]">
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#0F5C43]">Personal Travel Home</div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#16181D]">
            Welcome back, {firstName}
          </h1>
          {userProfile?.preferences && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="success">
                {userProfile.preferences.travelPace.replace('_', ' ')} pace
              </Badge>
              <Badge variant="secondary">
                {userProfile.preferences.budgetTier.replace('_', ' ')} comfort
              </Badge>
              <Badge variant="outline">{userProfile.preferredCurrency}</Badge>
              <Link
                href="/settings/preferences"
                className="inline-flex items-center gap-1 text-xs text-[#5C616B] hover:text-[#0F5C43] ml-1"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Refine style
              </Link>
            </div>
          )}
        </div>

        <Link href="/trips/new" className="shrink-0">
          <Button size="lg" className="gap-2 rounded-xl shadow-sm">
            <Plus className="w-4 h-4" />
            Plan a New Trip
          </Button>
        </Link>
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadDashboardData()} />}

      {loading ? (
        <div className="space-y-8">
          <Skeleton className="h-64 w-full rounded-3xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-60 rounded-2xl" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Continue Planning / Next Trip Spotlight */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#16181D]">
                {upcomingTrip ? 'Continue your plans' : 'Start your first itinerary'}
              </h2>
              {trips.length > 1 && (
                <Link
                  href="/trips"
                  className="text-xs font-medium text-[#0F5C43] hover:underline inline-flex items-center gap-1"
                >
                  All trips ({trips.length})
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            {upcomingTrip ? (
              <div className="space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-[#E8E4DD] bg-white overflow-hidden shadow-xs">
                  <div className="lg:col-span-5 relative">
                    <LocationImage
                      query={{
                        name: upcomingTrip.destination.name,
                        city: upcomingTrip.destination.name,
                        country: upcomingTrip.destination.country,
                        latitude: upcomingTrip.destination.coordinates.latitude,
                        longitude: upcomingTrip.destination.coordinates.longitude,
                        isDestinationLevel: true,
                        allowDestinationContext: true,
                      }}
                      aspectClassName="aspect-[16/10] lg:aspect-auto lg:h-full"
                      className="min-h-[220px]"
                      priority
                    >
                      <div className="absolute top-3 left-3">
                        <Badge variant="glass" className="capitalize">
                          {upcomingTrip.status}
                        </Badge>
                      </div>
                    </LocationImage>
                  </div>

                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-2.5">
                      <div className="text-xs font-medium text-[#0F5C43]">
                        {upcomingTrip.origin?.city
                          ? `${upcomingTrip.origin.city} → ${upcomingTrip.destination.name}, ${upcomingTrip.destination.country}`
                          : `${upcomingTrip.destination.name}, ${upcomingTrip.destination.country}`}
                      </div>
                      <h3 className="font-display text-2xl font-semibold text-[#16181D]">
                        {upcomingTrip.title}
                      </h3>
                      {upcomingTrip.description && (
                        <p className="text-sm text-[#5C616B] line-clamp-2 leading-relaxed">
                          {upcomingTrip.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#5C616B]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#0F5C43]" />
                          {calculateDaysBetween(upcomingTrip.startDate, upcomingTrip.endDate)} days ·{' '}
                          {upcomingTrip.startDate} – {upcomingTrip.endDate}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#0F5C43]" />
                          {upcomingTrip.partySize}{' '}
                          {upcomingTrip.partySize === 1 ? 'traveler' : 'travelers'}
                        </span>
                        {upcomingTrip.totalBudget && (
                          <span className="font-semibold text-[#16181D] tabular-nums">
                            Target: {formatMoney(upcomingTrip.totalBudget)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <Link href={`/trips/${upcomingTrip.id}`}>
                        <Button className="gap-2 rounded-xl">
                          Open Trip Workspace
                          <ArrowRight className="w-4 h-4" />
                        </Button>
                      </Link>
                      <Link href="/trips">
                        <Button variant="outline" className="rounded-xl">
                          Manage All Trips
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>

                {secondaryTrips.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {secondaryTrips.map((trip) => (
                      <Link
                        key={trip.id}
                        href={`/trips/${trip.id}`}
                        className="group rounded-2xl border border-[#E8E4DD] bg-white overflow-hidden hover:shadow-sm transition-all flex items-center gap-3.5 p-3"
                      >
                        <LocationImage
                          query={{
                            name: trip.destination.name,
                            city: trip.destination.name,
                            country: trip.destination.country,
                            latitude: trip.destination.coordinates.latitude,
                            longitude: trip.destination.coordinates.longitude,
                            isDestinationLevel: true,
                            allowDestinationContext: true,
                          }}
                          aspectClassName="w-20 h-20 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-medium text-[#0F5C43] truncate">
                            {trip.destination.name}
                          </div>
                          <div className="font-display text-sm font-semibold text-[#16181D] truncate group-hover:text-[#0F5C43]">
                            {trip.title}
                          </div>
                          <div className="text-[11px] text-[#5C616B]">
                            {trip.startDate} · {trip.partySize}{' '}
                            {trip.partySize === 1 ? 'guest' : 'guests'}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                icon={<Luggage className="w-5 h-5" />}
                title="No trips planned yet"
                description="Tell Roamly where you are heading, your dates, and any favorite YouTube travel links—we will map out a balanced daily plan."
                action={
                  <Link href="/trips/new">
                    <Button size="lg" className="gap-2 rounded-xl">
                      <Plus className="w-4 h-4" />
                      Plan Your First Trip
                    </Button>
                  </Link>
                }
              />
            )}
          </section>

          {/* Personalized Destination Inspiration */}
          {recommended.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#16181D]">
                    Picked for your style
                  </h2>
                  <p className="text-xs text-[#5C616B]">
                    Destinations matched to your saved travel pace and interests.
                  </p>
                </div>
                <Link
                  href="/explore"
                  className="text-xs font-medium text-[#0F5C43] hover:underline inline-flex items-center gap-1"
                >
                  Explore all
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {recommended.map((dest) => {
                  const totalEst = dest.estimatedDailyCostUsd * dest.suggestedDays;
                  return (
                    <div
                      key={dest.slug}
                      className="group rounded-2xl border border-[#E8E4DD] bg-white overflow-hidden flex flex-col justify-between transition-all hover:shadow-md"
                    >
                      <div>
                        <div className="relative">
                          <Link href={`/explore/${dest.slug}`}>
                            <LocationImage
                              query={{
                                name: dest.name,
                                city: dest.name,
                                country: dest.country,
                                latitude: dest.coordinates.latitude,
                                longitude: dest.coordinates.longitude,
                                isDestinationLevel: true,
                                allowDestinationContext: true,
                                knownImageUrl: dest.heroImageUrl,
                                knownAttribution: dest.imageAttribution,
                              }}
                              aspectClassName="aspect-[16/10]"
                              imgClassName="group-hover:scale-105 transition-transform duration-500"
                            />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleToggleSaveDestination(dest)}
                            disabled={togglingSlug === dest.slug}
                            aria-label={dest.isSaved ? `Remove ${dest.name} from saved` : `Save ${dest.name}`}
                            className={`absolute top-2.5 right-2.5 h-8 w-8 rounded-full flex items-center justify-center transition-colors ${
                              dest.isSaved
                                ? 'bg-[#C86D3B] text-white shadow-sm'
                                : 'glass-dark hover:bg-black/65'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="p-4 space-y-2">
                          <Link href={`/explore/${dest.slug}`} className="block">
                            <div className="flex items-baseline justify-between gap-2">
                              <h3 className="font-display text-base font-semibold text-[#16181D] group-hover:text-[#0F5C43]">
                                {dest.name}
                              </h3>
                              <span className="text-[11px] text-[#5C616B]">{dest.country}</span>
                            </div>
                          </Link>
                          <p className="text-xs text-[#5C616B] line-clamp-2 leading-relaxed">
                            {dest.tagline}
                          </p>
                          {dest.matchedInterests.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {dest.matchedInterests.slice(0, 2).map((tag) => (
                                <Badge key={tag} variant="success" className="text-[10px]">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="px-4 pb-4 pt-2 border-t border-[#F3EFE9] flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F5C43] tabular-nums">
                          ~${dest.estimatedDailyCostUsd}/day
                        </span>
                        <Link
                          href={`/trips/new?city=${encodeURIComponent(dest.name)}&country=${encodeURIComponent(
                            dest.country
                          )}&days=${dest.suggestedDays}&budget=${totalEst}`}
                        >
                          <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs">
                            Plan Trip
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Recently Saved Destinations */}
          {savedDestinations.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-xl font-semibold text-[#16181D] flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[#C86D3B]" />
                  Recently Saved
                </h2>
                <Link
                  href="/saved"
                  className="text-xs font-medium text-[#0F5C43] hover:underline inline-flex items-center gap-1"
                >
                  Open Saved collection
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {savedDestinations.slice(0, 4).map((dest) => (
                  <Link
                    key={dest.slug}
                    href={`/explore/${dest.slug}`}
                    className="rounded-2xl border border-[#E8E4DD] bg-white p-3 flex items-center gap-3 hover:shadow-xs transition-all"
                  >
                    <LocationImage
                      query={{
                        name: dest.name,
                        city: dest.name,
                        country: dest.country,
                        latitude: dest.coordinates.latitude,
                        longitude: dest.coordinates.longitude,
                        isDestinationLevel: true,
                        allowDestinationContext: true,
                        knownImageUrl: dest.heroImageUrl,
                      }}
                      aspectClassName="w-16 h-16 rounded-xl shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-sm font-semibold text-[#16181D] truncate">
                        {dest.name}
                      </div>
                      <div className="text-xs text-[#5C616B] truncate">
                        {dest.country} · ~${dest.estimatedDailyCostUsd}/day
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
