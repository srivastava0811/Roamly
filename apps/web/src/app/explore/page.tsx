'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { CuratedDestinationSummary } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ArrowUpRight,
  Bookmark,
  Compass,
  DollarSign,
  Info,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';

interface CollectionFilter {
  id: string;
  label: string;
}

const COLLECTION_FILTERS: CollectionFilter[] = [
  { id: 'all', label: 'All Curated' },
  { id: 'matched', label: 'Matches Your Style' },
  { id: 'curated_highlights', label: 'Curated Highlights' },
  { id: 'budget_escapes', label: 'Budget-Friendly Escapes' },
  { id: 'family_favorites', label: 'Family Favorites' },
  { id: 'seasonal_picks', label: 'Seasonal Picks' },
  { id: 'cultural_capitals', label: 'Cultural Capitals' },
  { id: 'coastal_and_nature', label: 'Coastal & Nature' },
];

const BUDGET_FILTERS = [
  { id: '', label: 'Any Budget' },
  { id: 'budget', label: 'Budget (<$100/day est.)' },
  { id: 'moderate', label: 'Mid-Range ($100–$250/day est.)' },
  { id: 'upscale', label: 'Upscale (>$250/day est.)' },
];

const INTEREST_FILTERS = [
  'History & Museums',
  'Street Food & Dining',
  'Nature & Hiking',
  'Art & Design',
  'Architecture',
  'Local Markets',
  'Waterfront & Parks',
  'Nightlife & Music',
  'Photography',
];

export default function ExploreDestinationsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [destinations, setDestinations] = useState<CuratedDestinationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [selectedCollection, setSelectedCollection] = useState<string>('all');
  const [selectedBudgetTier, setSelectedBudgetTier] = useState<string>('');
  const [selectedInterest, setSelectedInterest] = useState<string>('');
  const [kidFriendlyOnly, setKidFriendlyOnly] = useState<boolean>(false);
  const [savedOnly, setSavedOnly] = useState<boolean>(false);
  const [searchText, setSearchText] = useState<string>('');
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);

  const loadDestinations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getExploreDestinations({
        collection:
          selectedCollection !== 'all' && selectedCollection !== 'matched'
            ? selectedCollection
            : undefined,
        match_my_preferences: selectedCollection === 'matched',
        budget_tier: selectedBudgetTier || undefined,
        interest: selectedInterest || undefined,
        kid_friendly: kidFriendlyOnly ? true : undefined,
        search: searchText.trim() || undefined,
      });
      setDestinations(res.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load curated destinations');
    } finally {
      setLoading(false);
    }
  }, [selectedCollection, selectedBudgetTier, selectedInterest, kidFriendlyOnly, searchText]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_ev, session) => {
      if (active) setUser(session?.user ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    loadDestinations();
  }, [loadDestinations]);

  const handleToggleSave = async (dest: CuratedDestinationSummary) => {
    if (!user) {
      router.push('/login');
      return;
    }
    setTogglingSlug(dest.slug);
    setNotice(null);
    setError(null);

    try {
      if (dest.isSaved) {
        await apiClient.unsaveDestination(dest.slug);
        setDestinations((prev) =>
          prev.map((d) => (d.slug === dest.slug ? { ...d, isSaved: false } : d))
        );
        setNotice(`Removed ${dest.name} from saved destinations.`);
      } else {
        await apiClient.saveDestination(dest.slug);
        setDestinations((prev) =>
          prev.map((d) => (d.slug === dest.slug ? { ...d, isSaved: true } : d))
        );
        setNotice(`Saved ${dest.name}, ${dest.country} for later planning.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update saved destination');
    } finally {
      setTogglingSlug(null);
    }
  };

  const visibleDestinations = savedOnly
    ? destinations.filter((d) => d.isSaved)
    : destinations;

  const savedCount = destinations.filter((d) => d.isSaved).length;

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-200">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="success" className="gap-1">
              <Compass className="w-3 h-3" />
              Curated Discovery
            </Badge>
            <span className="text-xs text-neutral-500">
              Honest cost estimates &amp; verified coordinates
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight">
            Explore Destinations
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Browse curated collections by estimated daily budget, interests, and saved preferences.
          </p>
        </div>

        <Link href="/trips/new">
          <Button className="gap-2 font-semibold">
            <Sparkles className="w-4 h-4" />
            Custom Trip Wizard
          </Button>
        </Link>
      </div>

      {/* Provenance Note */}
      <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <span>
          Collections represent editorial travel guides rather than live booking volume. Daily cost figures
          are deterministic planning estimates in USD (local lodging, meals, activities, and transit; flights excluded).
        </span>
      </div>

      {/* Filters Card */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          {/* Top Row: Search + Toggles */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filter by city, country, or region..."
                className="w-full rounded-md border border-neutral-300 bg-white pl-9 pr-3 py-1.5 text-sm text-neutral-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setKidFriendlyOnly((prev) => !prev)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  kidFriendlyOnly
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                Kid-Friendly Only
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    router.push('/login');
                    return;
                  }
                  setSavedOnly((prev) => !prev);
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors flex items-center gap-1.5 ${
                  savedOnly
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Saved ({savedCount})
              </button>
            </div>
          </div>

          {/* Curated Collection Pills */}
          <div className="space-y-1.5 pt-2 border-t border-neutral-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Collections
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COLLECTION_FILTERS.map((col) => {
                const active = selectedCollection === col.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      if (col.id === 'matched' && !user) {
                        router.push('/login');
                        return;
                      }
                      setSelectedCollection(col.id);
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {col.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Budget & Interest Filters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Estimated Daily Budget Tier
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BUDGET_FILTERS.map((b) => {
                  const active = selectedBudgetTier === b.id;
                  return (
                    <button
                      key={b.id || 'any'}
                      type="button"
                      onClick={() => setSelectedBudgetTier(b.id)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Interest Focus
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedInterest('')}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    selectedInterest === ''
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  All Interests
                </button>
                {INTEREST_FILTERS.map((interest) => {
                  const active = selectedInterest === interest;
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => setSelectedInterest(active ? '' : interest)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {interest}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <Card>
          <CardContent className="pt-6 text-sm text-neutral-500">
            Loading curated destinations...
          </CardContent>
        </Card>
      ) : visibleDestinations.length === 0 ? (
        <Card>
          <CardContent className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-neutral-900">
                No destinations match those filters.
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                Try clearing a budget tier or interest tag to explore more places.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedCollection('all');
                setSelectedBudgetTier('');
                setSelectedInterest('');
                setKidFriendlyOnly(false);
                setSavedOnly(false);
                setSearchText('');
              }}
            >
              Reset Filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleDestinations.map((dest) => {
            const suggestedBudgetTotal = dest.estimatedDailyCostUsd * dest.suggestedDays;
            const startTripHref = `/trips/new?city=${encodeURIComponent(
              dest.name
            )}&country=${encodeURIComponent(dest.country)}&days=${dest.suggestedDays}&budget=${suggestedBudgetTotal}`;

            return (
              <Card key={dest.slug} className="overflow-hidden flex flex-col hover:border-neutral-300 transition-colors shadow-sm">
                {/* Destination Image Header */}
                <div className="relative h-48 w-full overflow-hidden bg-neutral-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={dest.heroImageUrl}
                    alt={`${dest.name}, ${dest.country}`}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <Badge variant="outline" className="bg-white/95 text-neutral-900 border-none shadow-sm text-[11px] font-semibold">
                      {dest.region}
                    </Badge>
                    {dest.preferenceMatchScore > 0 && (
                      <Badge variant="success" className="text-[11px] shadow-sm">
                        Matches {dest.matchedInterests.length} interests
                      </Badge>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleSave(dest)}
                    disabled={togglingSlug === dest.slug}
                    title={dest.isSaved ? 'Remove from saved' : 'Save destination for later'}
                    className={`absolute top-3 right-3 h-8 w-8 rounded-full flex items-center justify-center transition-colors shadow ${
                      dest.isSaved
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/90 text-neutral-800 hover:bg-white'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>

                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <CardTitle className="text-xl font-bold text-white drop-shadow-sm">
                          {dest.name}
                        </CardTitle>
                        <CardDescription className="text-xs text-neutral-200 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                          {dest.country}
                        </CardDescription>
                      </div>
                      <span className="text-xs font-semibold bg-emerald-700/95 text-white px-2 py-1 rounded shadow-sm shrink-0">
                        Est. ${dest.estimatedDailyCostUsd}/day
                      </span>
                    </div>
                  </div>
                </div>

                {/* Body */}
                <CardContent className="pt-4 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-neutral-800 leading-relaxed">
                      {dest.tagline}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {dest.interestTags.map((tag) => {
                        const isMatch = dest.matchedInterests.includes(tag);
                        return (
                          <Badge
                            key={tag}
                            variant={isMatch ? 'success' : 'secondary'}
                            className="text-[10px]"
                          >
                            {tag}
                          </Badge>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-2 border-t border-neutral-100">
                      <span className="flex items-center gap-1">
                        <DollarSign className="w-3 h-3 text-emerald-600" />
                        Suggested {dest.suggestedDays}d (~${suggestedBudgetTotal} est.)
                      </span>
                      <span>{dest.imageAttribution}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                    <Link href={`/explore/${dest.slug}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full gap-1.5">
                        Explore Guide
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                    <Link href={startTripHref} className="flex-1">
                      <Button size="sm" className="w-full gap-1.5 font-semibold">
                        <Sparkles className="w-3.5 h-3.5" />
                        Start Trip
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
