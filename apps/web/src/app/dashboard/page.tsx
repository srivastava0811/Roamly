'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatMoney, calculateDaysBetween } from '@roamly/shared-utils';
import { CuratedDestinationSummary, Trip, User as RoamlyUser } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { CreateTripWizard } from '@/components/trips/create-trip-wizard';
import { getDestinationImage } from '@/lib/images';
import {
  Plus,
  Calendar,
  MapPin,
  Users,
  ArrowUpRight,
  CheckCircle,
  Trash2,
  SlidersHorizontal,
  Sparkles,
  Compass,
  Bookmark,
} from 'lucide-react';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<RoamlyUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [savedDestinations, setSavedDestinations] = useState<CuratedDestinationSummary[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreateWizard, setShowCreateWizard] = useState(false);

  const loadDashboardData = useCallback(async () => {
    setLoadingTrips(true);
    setError(null);
    try {
      const [profileRes, tripsRes, savedRes] = await Promise.all([
        apiClient.getMe(),
        apiClient.getTrips(),
        apiClient.getSavedDestinations().catch(() => ({ data: [] as CuratedDestinationSummary[] })),
      ]);
      if (!profileRes.data.onboardingCompleted) {
        router.replace('/onboarding');
        return;
      }
      setUserProfile(profileRes.data);
      setTrips(tripsRes.data);
      setSavedDestinations(savedRes.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load trips');
    } finally {
      setLoadingTrips(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        loadDashboardData();
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        loadDashboardData();
      } else {
        setUserProfile(null);
        setTrips([]);
        setSavedDestinations([]);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadDashboardData]);

  const handleUnsaveDestination = async (slug: string) => {
    try {
      await apiClient.unsaveDestination(slug);
      setSavedDestinations((prev) => prev.filter((d) => d.slug !== slug));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove saved destination');
    }
  };

  const handleTripCreated = (newTrip: Trip) => {
    setTrips((prev) => [newTrip, ...prev]);
    setShowCreateWizard(false);
    router.push(`/trips/${newTrip.id}`);
  };

  const handleDeleteTrip = async (tripId: string) => {
    setError(null);
    try {
      await apiClient.deleteTrip(tripId);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete trip');
    }
  };

  const totalAllocatedAmount = trips.reduce((acc, trip) => acc + (trip.totalBudget?.amount ?? 0), 0);
  const primaryCurrency = trips[0]?.totalBudget?.currency || 'USD';

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-neutral-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight">
            Trip Planning Dashboard
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Option-based autonomous travel planning, budget validation, and real-time itinerary generation.
          </p>
        </div>
        {user ? (
          <Button
            className="gap-2 font-semibold shadow-sm"
            onClick={() => setShowCreateWizard((prev) => !prev)}
          >
            {showCreateWizard ? (
              'Close Wizard'
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Create Trip (Option Quiz)
              </>
            )}
          </Button>
        ) : (
          <Link href="/login">
            <Button className="gap-2">Sign In to Create Trip</Button>
          </Link>
        )}
      </div>

      {/* Sign-in Prompt when unauthenticated */}
      {authReady && !user && (
        <Card className="mt-6 border-emerald-200 bg-emerald-50/50">
          <CardContent className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900">
                Sign in with your Supabase account to create trips and generate AI itineraries.
              </p>
              <p className="text-xs text-neutral-600 mt-1">
                Your trips are saved securely to PostgreSQL and authorized per user.
              </p>
            </div>
            <Link href="/login">
              <Button size="sm">Sign In to Manage Trips</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Error Notice */}
      {error && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Option-Based Create Trip Wizard */}
      {user && showCreateWizard && (
        <div className="mt-6">
          <CreateTripWizard
            userProfile={userProfile}
            onTripCreated={handleTripCreated}
            onCancel={() => setShowCreateWizard(false)}
          />
        </div>
      )}

      {/* Stats Quick View */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Active Trips</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600">{trips.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-neutral-500">
            {trips.filter((t) => t.status === 'planned').length} AI-planned itineraries
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Allocated Budget</CardDescription>
            <CardTitle className="text-2xl font-bold text-neutral-900">
              {formatMoney({ amount: totalAllocatedAmount, currency: primaryCurrency })}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-neutral-500">
            Validated by deterministic arithmetic engine
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold">Agent Status</CardDescription>
            <CardTitle className="text-2xl font-bold text-blue-600 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-blue-500" />
              Ready
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-neutral-500">
            8 specialized agent roles registered
          </CardContent>
        </Card>
      </div>

      {/* Saved Travel Preferences Banner */}
      {user && userProfile && (
        <Card className="mt-6">
          <CardContent className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-neutral-900">Your Travel Style</span>
                {userProfile.preferences ? (
                  <>
                    <Badge variant="success">
                      Pace: {userProfile.preferences.travelPace.replace('_', ' ')}
                    </Badge>
                    <Badge variant="outline">
                      Budget: {userProfile.preferences.budgetTier.replace('_', ' ')}
                    </Badge>
                    <Badge variant="secondary">{userProfile.preferredCurrency}</Badge>
                  </>
                ) : (
                  <Badge variant="outline">Default settings</Badge>
                )}
              </div>
              {userProfile.preferences ? (
                <p className="text-xs text-neutral-600">
                  {userProfile.preferences.interests.length > 0
                    ? `Interests: ${userProfile.preferences.interests.slice(0, 5).join(', ')}`
                    : 'No specific interests selected yet.'}
                  {userProfile.preferences.dietaryPreferences.length > 0
                    ? ` • Dietary: ${userProfile.preferences.dietaryPreferences.join(', ')}`
                    : ''}
                  {userProfile.preferences.accessibilityNeeds.length > 0
                    ? ` • Accessibility: ${userProfile.preferences.accessibilityNeeds.join(', ')}`
                    : ''}
                </p>
              ) : (
                <p className="text-xs text-neutral-500">
                  Complete the quick preference quiz to tailor itineraries, restaurants, and budgets.
                </p>
              )}
            </div>
            <Link href="/settings/preferences" className="shrink-0">
              <Button variant="outline" size="sm" className="gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {userProfile.preferences ? 'Edit Preferences' : 'Customize Preferences'}
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* 3 Primary Experiences */}
      {user && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <Card className="border-emerald-200 bg-emerald-50/40">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                1. Create a New Trip
              </CardTitle>
              <CardDescription className="text-xs">
                Use the option-based wizard pre-filled with your travel style.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setShowCreateWizard(true)} className="gap-1.5">
                  Open Option Quiz
                </Button>
                <Link href="/trips/new">
                  <Button size="sm" variant="outline">Full Page</Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Compass className="w-4 h-4 text-emerald-600" />
                2. Explore Destinations
              </CardTitle>
              <CardDescription className="text-xs">
                Browse curated guides by estimated daily budget and saved interests.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/explore">
                <Button size="sm" variant="outline" className="gap-1.5">
                  Browse Curated Places
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-emerald-600" />
                3. Saved &amp; Active Plans
              </CardTitle>
              <CardDescription className="text-xs">
                {trips.length} active {trips.length === 1 ? 'trip' : 'trips'} •{' '}
                {savedDestinations.length} saved {savedDestinations.length === 1 ? 'destination' : 'destinations'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <a href="#your-itineraries">
                <Button size="sm" variant="ghost" className="px-0 text-emerald-700 hover:bg-transparent">
                  Jump to Your Itineraries ↓
                </Button>
              </a>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Saved Destinations Preview Strip */}
      {user && savedDestinations.length > 0 && (
        <div className="mt-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-emerald-600" />
              Saved Destinations for Later
            </h2>
            <Link href="/explore" className="text-xs font-medium text-emerald-700 hover:underline">
              Explore more →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {savedDestinations.map((dest) => {
              const suggestedTotal = dest.estimatedDailyCostUsd * dest.suggestedDays;
              return (
                <Card key={dest.slug} className="overflow-hidden">
                  <div className="relative h-28 w-full bg-neutral-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={dest.heroImageUrl}
                      alt={`${dest.name}, ${dest.country}`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute bottom-2 left-3 right-3 text-white">
                      <div className="text-sm font-bold leading-tight">{dest.name}</div>
                      <div className="text-[11px] text-neutral-200">
                        {dest.country} • Est. ${dest.estimatedDailyCostUsd}/day
                      </div>
                    </div>
                  </div>
                  <CardContent className="pt-3 flex items-center justify-between gap-2">
                    <Link
                      href={`/trips/new?city=${encodeURIComponent(dest.name)}&country=${encodeURIComponent(
                        dest.country
                      )}&days=${dest.suggestedDays}&budget=${suggestedTotal}`}
                    >
                      <Button size="sm" className="text-xs h-7 px-2.5">
                        Plan Trip
                      </Button>
                    </Link>
                    <div className="flex items-center gap-1">
                      <Link href={`/explore/${dest.slug}`}>
                        <Button size="sm" variant="ghost" className="text-xs h-7 px-2">
                          Guide
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleUnsaveDestination(dest.slug)}
                        title="Remove saved destination"
                        className="h-7 w-7 p-0 text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Trip List */}
      <div id="your-itineraries" className="mt-10">
        <h2 className="text-lg font-semibold text-neutral-900 mb-4">Your Itineraries</h2>

        {loadingTrips ? (
          <Card>
            <CardContent className="pt-6 text-sm text-neutral-500">Loading your trips...</CardContent>
          </Card>
        ) : user && trips.length === 0 ? (
          <Card>
            <CardContent className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-neutral-900">No trips saved yet.</p>
                <p className="text-xs text-neutral-500 mt-1">
                  Click &ldquo;Create New Trip&rdquo; above to plan your first destination.
                </p>
              </div>
              <Button size="sm" onClick={() => setShowCreateWizard(true)} className="gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                Create New Trip
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {trips.map((trip) => {
              const days = calculateDaysBetween(trip.startDate, trip.endDate);
              const destImage = getDestinationImage(trip.destination.name, trip.destination.country);

              return (
                <Card key={trip.id} className="overflow-hidden hover:border-neutral-300 transition-colors shadow-sm">
                  {/* Destination Hero Image */}
                  <div className="relative h-44 w-full overflow-hidden bg-neutral-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={destImage.url}
                      alt={destImage.alt}
                      className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    
                    <div className="absolute top-3 left-3">
                      <Badge variant="outline" className="bg-white/95 text-neutral-900 font-bold border-none shadow-sm text-xs">
                        {trip.status.toUpperCase()}
                      </Badge>
                    </div>

                    {trip.totalBudget && (
                      <div className="absolute top-3 right-3 font-semibold text-xs bg-emerald-700/90 text-white px-2.5 py-1 rounded-md shadow-sm">
                        {formatMoney(trip.totalBudget)}
                      </div>
                    )}

                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <CardTitle className="text-xl font-bold leading-tight drop-shadow-sm text-white">
                        {trip.title}
                      </CardTitle>
                      <CardDescription className="mt-1 flex items-center gap-1.5 text-xs text-neutral-200">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                        {trip.origin?.city ? `${trip.origin.city} → ` : ''}
                        {trip.destination.name}, {trip.destination.country}
                      </CardDescription>
                    </div>
                  </div>

                  <CardContent className="space-y-4 pt-4">
                    {trip.description && (
                      <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed">{trip.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500 pt-2 border-t border-neutral-100">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {days} Days ({trip.startDate} to {trip.endDate})
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        Party of {trip.partySize}
                        {(trip.childrenCount ?? 0) > 0 && ` (${trip.childrenCount} kids)`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <Link href={`/trips/${trip.id}`}>
                        <Button size="sm" className="gap-1.5 font-semibold">
                          Open Itinerary &amp; AI Planner
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteTrip(trip.id)}
                        className="gap-1.5 text-neutral-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
