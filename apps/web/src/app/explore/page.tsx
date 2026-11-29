'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { CuratedDestinationSummary } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { LocationImage } from '@/components/ui/location-image';
import { Bookmark, Compass, Search, Sparkles } from 'lucide-react';

const COLLECTION_FILTERS = [
  { id: 'all', label: 'All Guides' },
  { id: 'matched', label: 'Matches Your Style' },
  { id: 'curated_highlights', label: 'Curated Highlights' },
  { id: 'budget_escapes', label: 'Budget-Smart' },
  { id: 'family_favorites', label: 'Family Favorites' },
  { id: 'seasonal_picks', label: 'Seasonal' },
  { id: 'cultural_capitals', label: 'Culture & Heritage' },
  { id: 'coastal_and_nature', label: 'Coast & Nature' },
];

const BUDGET_FILTERS = [
  { id: '', label: 'Any Daily Budget' },
  { id: 'budget', label: 'Under $100 / day' },
  { id: 'moderate', label: '$100 – $250 / day' },
  { id: 'upscale', label: '$250+ / day' },
];

export default function ExploreDestinationsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [destinations, setDestinations] = useState<CuratedDestinationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedCollection, setSelectedCollection] = useState<string>('all');
  const [selectedBudgetTier, setSelectedBudgetTier] = useState<string>('');
  const [kidFriendlyOnly, setKidFriendlyOnly] = useState<boolean>(false);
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
        kid_friendly: kidFriendlyOnly ? true : undefined,
        search: searchText.trim() || undefined,
      });
      setDestinations(res.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load curated destinations');
    } finally {
      setLoading(false);
    }
  }, [selectedCollection, selectedBudgetTier, kidFriendlyOnly, searchText]);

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
    void loadDestinations();
  }, [loadDestinations]);

  const handleToggleSave = async (dest: CuratedDestinationSummary) => {
    if (!user) {
      router.push('/login');
      return;
    }
    setTogglingSlug(dest.slug);
    setNotice(null);
    setError(null);

    const prevSaved = dest.isSaved;
    setDestinations((prev) =>
      prev.map((d) => (d.slug === dest.slug ? { ...d, isSaved: !prevSaved } : d))
    );

    try {
      if (prevSaved) {
        await apiClient.unsaveDestination(dest.slug);
        setNotice(`Removed ${dest.name} from Saved.`);
      } else {
        await apiClient.saveDestination(dest.slug);
        setNotice(`Saved ${dest.name}, ${dest.country} to your collection.`);
      }
    } catch (err: unknown) {
      setDestinations((prev) =>
        prev.map((d) => (d.slug === dest.slug ? { ...d, isSaved: prevSaved } : d))
      );
      setError(err instanceof Error ? err.message : 'Could not update saved status');
    } finally {
      setTogglingSlug(null);
    }
  };

  const resetFilters = () => {
    setSelectedCollection('all');
    setSelectedBudgetTier('');
    setKidFriendlyOnly(false);
    setSearchText('');
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-6xl space-y-8">
      {/* Editorial Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium uppercase tracking-wider text-[#0F5C43]">
            Destination Discovery
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#16181D]">
            Explore Places Worth Traveling For
          </h1>
          <p className="text-sm text-[#5C616B]">
            Real estimated daily budgets, seasonal guidance, and landmark highlights matched to your style.
          </p>
        </div>

        <Link href="/saved">
          <Button variant="outline" size="sm" className="gap-1.5 rounded-xl">
            <Bookmark className="w-3.5 h-3.5 text-[#C86D3B]" />
            View Saved
          </Button>
        </Link>
      </div>

      {/* Floating Glass Search & Filter Bar */}
      <div className="glass-float rounded-2xl p-4 space-y-3.5 sticky top-20 z-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#5C616B] absolute left-3.5 top-3" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search city, country, or travel vibe..."
              className="w-full h-10 rounded-xl border border-[#DDD7CE] bg-white pl-10 pr-3.5 text-sm text-[#16181D] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43]"
            />
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label="Filter by daily budget"
              value={selectedBudgetTier}
              onChange={(e) => setSelectedBudgetTier(e.target.value)}
              className="rounded-xl"
            >
              {BUDGET_FILTERS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
            <button
              type="button"
              onClick={() => setKidFriendlyOnly((prev) => !prev)}
              className={`h-10 px-3.5 rounded-xl border text-xs font-medium transition-colors ${
                kidFriendlyOnly
                  ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                  : 'border-[#DDD7CE] bg-white text-[#5C616B] hover:bg-[#F3EFE9]'
              }`}
            >
              Family Friendly
            </button>
            {(selectedCollection !== 'all' || selectedBudgetTier || kidFriendlyOnly || searchText) && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-[#0F5C43] hover:underline px-2"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Collection Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {COLLECTION_FILTERS.map((col) => {
            const active = selectedCollection === col.id;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => setSelectedCollection(col.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#0F5C43] text-white'
                    : 'bg-[#F3EFE9] text-[#5C616B] hover:text-[#16181D] hover:bg-[#E8E2D9]'
                }`}
              >
                {col.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadDestinations} />}
      {notice && (
        <div className="rounded-xl border border-[#D1EBDF] bg-[#EAF5F0] px-4 py-2.5 text-xs text-[#0B4633]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : destinations.length === 0 ? (
        <EmptyState
          icon={<Compass className="w-5 h-5" />}
          title="No destinations match these filters"
          description="Try clearing your budget limit or searching a broader region."
          action={
            <Button variant="outline" onClick={resetFilters}>
              Show All Destinations
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {destinations.map((dest) => {
            const suggestedTotal = dest.estimatedDailyCostUsd * dest.suggestedDays;
            const startTripUrl = `/trips/new?city=${encodeURIComponent(
              dest.name
            )}&country=${encodeURIComponent(dest.country)}&days=${dest.suggestedDays}&budget=${suggestedTotal}`;

            return (
              <article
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

                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <Badge variant="glass">{dest.region}</Badge>
                      {dest.matchedInterests.length > 0 && (
                        <Badge className="bg-[#0F5C43] text-white border-none text-[11px]">
                          Style Match
                        </Badge>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleSave(dest)}
                      disabled={togglingSlug === dest.slug}
                      aria-label={dest.isSaved ? `Unsave ${dest.name}` : `Save ${dest.name}`}
                      className={`absolute top-3 right-3 h-8 w-8 rounded-full flex items-center justify-center transition-colors ${
                        dest.isSaved
                          ? 'bg-[#C86D3B] text-white shadow-sm'
                          : 'glass-dark hover:bg-black/65'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-5 space-y-2.5">
                    <Link href={`/explore/${dest.slug}`} className="block">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-xl font-semibold text-[#16181D] group-hover:text-[#0F5C43]">
                          {dest.name}
                        </h2>
                        <span className="text-xs text-[#5C616B]">{dest.country}</span>
                      </div>
                    </Link>
                    <p className="text-xs text-[#5C616B] leading-relaxed line-clamp-2">
                      {dest.tagline}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {dest.interestTags.slice(0, 3).map((tag) => (
                        <Badge
                          key={tag}
                          variant={dest.matchedInterests.includes(tag) ? 'success' : 'secondary'}
                          className="text-[11px]"
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-[#F3EFE9] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#0F5C43] tabular-nums">
                      ~${dest.estimatedDailyCostUsd}
                      <span className="text-xs font-normal text-[#5C616B]"> / day</span>
                    </div>
                    <div className="text-[11px] text-[#5C616B]">
                      Best in {dest.bestMonths.slice(0, 2).join(' & ')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link href={`/explore/${dest.slug}`}>
                      <Button size="sm" variant="ghost" className="text-xs h-8 px-2.5">
                        Guide
                      </Button>
                    </Link>
                    <Link href={startTripUrl}>
                      <Button size="sm" className="text-xs h-8 px-3 gap-1 rounded-lg">
                        <Sparkles className="w-3 h-3" />
                        Plan Trip
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
