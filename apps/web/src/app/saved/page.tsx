'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bookmark,
  Check,
  Compass,
  ExternalLink,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CuratedDestinationSummary,
  InspirationFinding,
  InspirationSource,
  Trip,
} from '@roamly/shared-types';
import { apiClient } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { LocationImage } from '@/components/ui/location-image';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';

type SavedSectionFilter = 'all' | 'destinations' | 'places';

interface SavedPlaceEntry {
  finding: InspirationFinding;
  source?: InspirationSource;
}

export default function SavedPage() {
  const router = useRouter();
  const [destinations, setDestinations] = useState<CuratedDestinationSummary[]>([]);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceEntry[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<SavedSectionFilter>('all');

  const [selectedTripByFinding, setSelectedTripByFinding] = useState<Record<string, string>>({});
  const [busyFindingId, setBusyFindingId] = useState<string | null>(null);
  const [addedFeedback, setAddedFeedback] = useState<Record<string, { tripId: string; dayNumber: number }>>({});

  const loadSavedData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }

      const [destRes, inspRes, tripsRes] = await Promise.all([
        apiClient.getSavedDestinations(),
        apiClient.getInspirations({ approval_status: 'saved_for_later' }),
        apiClient.getTrips(),
      ]);

      setDestinations(destRes.data || []);
      const tripList = tripsRes.data || [];
      setTrips(tripList);

      const entries: SavedPlaceEntry[] = [];
      for (const source of inspRes.data || []) {
        for (const finding of source.findings || []) {
          if (finding.approvalStatus === 'saved_for_later') {
            entries.push({ finding, source });
          }
        }
      }
      setSavedPlaces(entries);

      if (tripList.length > 0) {
        const defaultTripId = tripList[0].id;
        setSelectedTripByFinding((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            if (!next[entry.finding.id]) {
              next[entry.finding.id] = entry.finding.tripId || defaultTripId;
            }
          }
          return next;
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load saved bookmarks');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadSavedData();
  }, [loadSavedData]);

  const handleUnsaveDestination = async (slug: string) => {
    const previous = destinations;
    setDestinations((prev) => prev.filter((item) => item.slug !== slug));
    try {
      await apiClient.unsaveDestination(slug);
    } catch {
      setDestinations(previous);
    }
  };

  const handleRemoveSavedPlace = async (findingId: string) => {
    setBusyFindingId(findingId);
    try {
      await apiClient.updateInspirationFindingStatus(findingId, 'rejected');
      setSavedPlaces((prev) => prev.filter((item) => item.finding.id !== findingId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove saved place');
    } finally {
      setBusyFindingId(null);
    }
  };

  const handleAddPlaceToTrip = async (findingId: string) => {
    const tripId = selectedTripByFinding[findingId] || trips[0]?.id;
    if (!tripId) return;
    setBusyFindingId(findingId);
    try {
      const res = await apiClient.applyFindingToTrip(findingId, tripId);
      setAddedFeedback((prev) => ({
        ...prev,
        [findingId]: { tripId, dayNumber: res.data.dayNumber },
      }));
      setSavedPlaces((prev) => prev.filter((item) => item.finding.id !== findingId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add saved place to trip');
    } finally {
      setBusyFindingId(null);
    }
  };

  const showDestinations = filter === 'all' || filter === 'destinations';
  const showPlaces = filter === 'all' || filter === 'places';

  const recentAppliedEntries = useMemo(() => Object.entries(addedFeedback), [addedFeedback]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#16181D]">
            Saved Inspiration
          </h1>
          <p className="text-sm text-[#5C616B]">
            Bookmarked destinations and video-discovered spots waiting for your next trip.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#F3EFE9] p-1 rounded-full self-start sm:self-auto">
          {(
            [
              { id: 'all', label: `All (${destinations.length + savedPlaces.length})` },
              { id: 'destinations', label: `Destinations (${destinations.length})` },
              { id: 'places', label: `Places (${savedPlaces.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-white text-[#16181D] shadow-xs'
                  : 'text-[#5C616B] hover:text-[#16181D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadSavedData} />}

      {recentAppliedEntries.length > 0 && (
        <div className="rounded-2xl border border-[#C6E5D7] bg-[#EAF5F0] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#0B4633]">
          <div className="flex items-center gap-2 font-medium">
            <Check className="w-4 h-4" />
            <span>
              Added {recentAppliedEntries.length}{' '}
              {recentAppliedEntries.length === 1 ? 'place' : 'places'} to your itinerary.
            </span>
          </div>
          <Link
            href={`/trips/${recentAppliedEntries[recentAppliedEntries.length - 1][1].tripId}`}
            className="text-xs font-semibold underline underline-offset-2"
          >
            Open Trip Workspace
          </Link>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <Skeleton key={idx} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : destinations.length === 0 && savedPlaces.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="w-5 h-5" />}
          title="Nothing saved yet"
          description="Bookmark destinations in Explore or save stops from YouTube travel videos so you can slot them into a future itinerary."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link href="/explore">
                <Button variant="outline" className="gap-1.5">
                  <Compass className="w-4 h-4" />
                  Browse Explore
                </Button>
              </Link>
              <Link href="/trips/new">
                <Button className="gap-1.5">
                  <Plus className="w-4 h-4" />
                  Plan a Trip
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <div className="space-y-10">
          {showDestinations && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#16181D]">
                  Saved Destinations
                </h2>
                <Link href="/explore" className="text-xs font-medium text-[#0F5C43] hover:underline">
                  Explore more destinations
                </Link>
              </div>

              {destinations.length === 0 ? (
                <Card className="p-6 text-sm text-[#5C616B]">
                  No destinations bookmarked yet. Click the bookmark icon on any destination in{' '}
                  <Link href="/explore" className="text-[#0F5C43] font-medium hover:underline">
                    Explore
                  </Link>
                  .
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {destinations.map((dest) => {
                    const tripHref = `/trips/new?${new URLSearchParams({
                      city: dest.name,
                      country: dest.country,
                      days: String(dest.suggestedDays),
                      budget: String(dest.estimatedDailyCostUsd * dest.suggestedDays * 2),
                    }).toString()}`;

                    return (
                      <Card
                        key={dest.id}
                        className="overflow-hidden flex flex-col hover:border-[#CFC7BA] transition-all"
                      >
                        <div className="relative">
                          <LocationImage
                            query={{
                              name: dest.name,
                              city: dest.name,
                              country: dest.country,
                              region: dest.region,
                              latitude: dest.coordinates.latitude,
                              longitude: dest.coordinates.longitude,
                              knownImageUrl: dest.heroImageUrl,
                              knownAttribution: dest.imageAttribution,
                              isDestinationLevel: true,
                              allowDestinationContext: true,
                            }}
                            aspectClassName="aspect-[16/10]"
                            showContextualBadge={false}
                            showAttribution={false}
                          >
                            <button
                              type="button"
                              onClick={() => handleUnsaveDestination(dest.slug)}
                              aria-label={`Remove ${dest.name} from saved`}
                              className="absolute top-3 right-3 h-8 w-8 rounded-full glass-dark text-white flex items-center justify-center hover:bg-[#16181D]/80 transition-colors"
                            >
                              <Bookmark className="w-4 h-4 fill-white" />
                            </button>
                          </LocationImage>
                        </div>
                        <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1">
                            <div className="text-xs font-medium text-[#0F5C43]">
                              {dest.region} · {dest.country}
                            </div>
                            <h3 className="font-display text-xl font-semibold text-[#16181D]">
                              {dest.name}
                            </h3>
                            <p className="text-xs text-[#5C616B] line-clamp-2">{dest.tagline}</p>
                          </div>

                          <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-between gap-2">
                            <Link
                              href={`/explore/${dest.slug}`}
                              className="text-xs font-semibold text-[#16181D] hover:text-[#0F5C43]"
                            >
                              View Guide
                            </Link>
                            <Link href={tripHref}>
                              <Button size="sm" className="gap-1">
                                Plan Trip
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Button>
                            </Link>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {showPlaces && (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#16181D]">
                  Saved Places & Inspiration
                </h2>
                <p className="text-sm text-[#5C616B]">
                  Specific spots saved from video guides or uploads that you can assign directly to a trip.
                </p>
              </div>

              {savedPlaces.length === 0 ? (
                <Card className="p-6 text-sm text-[#5C616B]">
                  No individual places saved for later yet. Use{' '}
                  <span className="font-medium text-[#16181D]">Save for later</span> inside any
                  trip&apos;s Inspiration panel.
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {savedPlaces.map(({ finding, source }) => {
                    const isBusy = busyFindingId === finding.id;
                    return (
                      <Card
                        key={finding.id}
                        className="overflow-hidden flex flex-col hover:border-[#CFC7BA] transition-all"
                      >
                        <LocationImage
                          query={{
                            name: finding.name,
                            city: finding.cityHint || undefined,
                            country: finding.countryHint || undefined,
                            latitude: finding.latitude ?? undefined,
                            longitude: finding.longitude ?? undefined,
                            category: finding.category,
                            allowDestinationContext: false,
                          }}
                          aspectClassName="aspect-[16/10]"
                          fallbackMode="compact_icon"
                          showContextualBadge={false}
                          showAttribution={false}
                        />
                        <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-display text-lg font-semibold text-[#16181D] leading-snug">
                                {finding.name}
                              </h3>
                              <Badge variant="outline" className="capitalize shrink-0 text-[11px]">
                                {finding.category.replace(/_/g, ' ')}
                              </Badge>
                            </div>

                            {(finding.verifiedAddress || finding.cityHint) && (
                              <p className="text-xs text-[#5C616B] flex items-start gap-1.5">
                                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0F5C43]" />
                                <span className="line-clamp-2">
                                  {finding.verifiedAddress ||
                                    [finding.cityHint, finding.countryHint].filter(Boolean).join(', ')}
                                </span>
                              </p>
                            )}

                            {finding.sourceEvidence && (
                              <p className="text-xs text-[#7A7E87] italic line-clamp-2">
                                &ldquo;{finding.sourceEvidence}&rdquo;
                              </p>
                            )}

                            {source?.sourceUrl && (
                              <a
                                href={source.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F5C43] hover:underline"
                              >
                                {source.title || 'Source link'}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[#F0ECE5] space-y-2">
                            {trips.length > 0 ? (
                              <div className="flex items-center gap-2">
                                <Select
                                  value={selectedTripByFinding[finding.id] || trips[0].id}
                                  onChange={(e) =>
                                    setSelectedTripByFinding((prev) => ({
                                      ...prev,
                                      [finding.id]: e.target.value,
                                    }))
                                  }
                                  aria-label={`Choose trip for ${finding.name}`}
                                  className="h-8 text-xs flex-1"
                                >
                                  {trips.map((trip) => (
                                    <option key={trip.id} value={trip.id}>
                                      {trip.title}
                                    </option>
                                  ))}
                                </Select>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => handleAddPlaceToTrip(finding.id)}
                                  className="shrink-0"
                                >
                                  {isBusy ? 'Adding...' : 'Add'}
                                </Button>
                              </div>
                            ) : (
                              <Link href="/trips/new" className="block">
                                <Button size="sm" variant="outline" className="w-full gap-1.5">
                                  <Plus className="w-3.5 h-3.5" />
                                  Create a Trip First
                                </Button>
                              </Link>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRemoveSavedPlace(finding.id)}
                              className="inline-flex items-center gap-1 text-xs text-[#7A7E87] hover:text-[#C93B3B] transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove from saved
                            </button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
