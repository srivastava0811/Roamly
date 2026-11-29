'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Calendar,
  CloudRain,
  Compass,
  DollarSign,
  ExternalLink,
  MapPin,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { CuratedDestinationDetail } from '@roamly/shared-types';
import { formatMoney } from '@roamly/shared-utils';
import { apiClient } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { LocationImage } from '@/components/ui/location-image';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/empty-state';

const BUDGET_TIER_LABELS: Record<string, string> = {
  budget: 'Budget-friendly',
  moderate: 'Balanced value',
  upscale: 'Upscale comfort',
  luxury: 'Luxury',
};

export default function ExploreDestinationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = typeof params?.slug === 'string' ? params.slug : '';

  const [detail, setDetail] = useState<CuratedDestinationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingBookmark, setSavingBookmark] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!slug) return;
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
      const res = await apiClient.getExploreDestinationDetail(slug);
      setDetail(res.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load destination guide');
    } finally {
      setLoading(false);
    }
  }, [slug, router]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleToggleSave = async () => {
    if (!detail || savingBookmark) return;
    setSavingBookmark(true);
    const nextSaved = !detail.isSaved;
    setDetail((prev) => (prev ? { ...prev, isSaved: nextSaved } : prev));
    try {
      if (nextSaved) {
        await apiClient.saveDestination(detail.slug);
      } else {
        await apiClient.unsaveDestination(detail.slug);
      }
    } catch {
      setDetail((prev) => (prev ? { ...prev, isSaved: !nextSaved } : prev));
    } finally {
      setSavingBookmark(false);
    }
  };

  const startTripUrl = useMemo(() => {
    if (!detail) return '/trips/new';
    const suggestedTotal = detail.estimatedDailyCostUsd * detail.suggestedDays * 2;
    const qs = new URLSearchParams({
      city: detail.name,
      country: detail.country,
      days: String(detail.suggestedDays),
      budget: String(suggestedTotal),
    });
    return `/trips/new?${qs.toString()}`;
  }, [detail]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Skeleton className="h-5 w-40 rounded-lg" />
        <Skeleton className="h-72 sm:h-96 w-full rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Skeleton className="h-56 rounded-2xl" />
              <Skeleton className="h-56 rounded-2xl" />
            </div>
          </div>
          <div className="lg:col-span-4 space-y-6">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-56 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C616B] hover:text-[#16181D]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Explore
        </Link>
        <ErrorState
          title="Could not open this destination guide"
          message={error || 'Destination not found.'}
          onRetry={loadDetail}
        />
      </div>
    );
  }

  const daily = detail.dailyCostBreakdown;
  const openStreetMapUrl = `https://www.openstreetmap.org/?mlat=${detail.coordinates.latitude}&mlon=${detail.coordinates.longitude}#map=12/${detail.coordinates.latitude}/${detail.coordinates.longitude}`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C616B] hover:text-[#16181D] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Explore
        </Link>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleSave}
            disabled={savingBookmark}
            className="gap-1.5"
          >
            <Bookmark
              className={`w-4 h-4 ${
                detail.isSaved ? 'fill-[#0F5C43] text-[#0F5C43]' : 'text-[#5C616B]'
              }`}
            />
            {detail.isSaved ? 'Saved' : 'Save Destination'}
          </Button>
          <Link href={startTripUrl}>
            <Button size="sm" className="gap-1.5">
              Plan a Trip
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Editorial Hero */}
      <div className="relative">
        <LocationImage
          query={{
            name: detail.name,
            city: detail.name,
            country: detail.country,
            region: detail.region,
            latitude: detail.coordinates.latitude,
            longitude: detail.coordinates.longitude,
            knownImageUrl: detail.heroImageUrl,
            knownAttribution: detail.imageAttribution,
            isDestinationLevel: true,
            allowDestinationContext: true,
          }}
          aspectClassName="h-72 sm:h-96"
          className="rounded-3xl border border-[#E8E4DD] shadow-sm"
          priority
          showAttribution
          showContextualBadge={false}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#16181D]/80 via-[#16181D]/20 to-transparent" />
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="glass-dark px-3 py-1 rounded-full text-xs font-medium text-white inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#86DFBF]" />
                {detail.region} · {detail.country}
              </span>
              {detail.preferenceMatchScore >= 50 && (
                <span className="glass-dark px-3 py-1 rounded-full text-xs font-medium text-white inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#F6B28F]" />
                  {Math.round(detail.preferenceMatchScore)}% match
                </span>
              )}
            </div>
          </div>

          <div className="absolute bottom-5 left-5 right-5 sm:bottom-8 sm:left-8 sm:right-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-white">
                {detail.name}
              </h1>
              <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                {detail.tagline}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link href={startTripUrl}>
                <Button size="lg" className="gap-2 shadow-lg">
                  Plan {detail.suggestedDays}-Day Trip
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </div>
        </LocationImage>
      </div>

      {/* Main Content + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          {/* Editorial Overview */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-xl">About {detail.name}</CardTitle>
                <a
                  href={openStreetMapUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C43] hover:underline"
                >
                  Open in Map
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <CardDescription>{detail.country} · {detail.timezone}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <p className="text-sm sm:text-base text-[#363A43] leading-relaxed">
                {detail.description}
              </p>

              {/* Highlights strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#7A7E87] font-medium">
                    Suggested Stay
                  </div>
                  <div className="mt-1 font-display text-lg font-semibold text-[#16181D] flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#0F5C43]" />
                    {detail.suggestedDays} days
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#7A7E87] font-medium">
                    Daily Estimate
                  </div>
                  <div className="mt-1 font-display text-lg font-semibold text-[#16181D] flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-[#0F5C43]" />
                    ${detail.estimatedDailyCostUsd}/day
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#7A7E87] font-medium">
                    Tier
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#16181D]">
                    {BUDGET_TIER_LABELS[detail.budgetTier] || detail.budgetTier}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#7A7E87] font-medium">
                    Family Fit
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#0F5C43]" />
                    {detail.kidFriendly ? 'Kid-friendly' : 'Adult-oriented'}
                  </div>
                </div>
              </div>

              {/* Best Months & Matched Interests */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#F0ECE5]">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-[#5C616B]">Best months to visit</span>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.bestMonths.map((month) => (
                      <Badge key={month} variant="secondary">
                        {month}
                      </Badge>
                    ))}
                  </div>
                </div>
                {detail.matchedInterests.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[#0F5C43]">Matches your style</span>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.matchedInterests.map((tag) => (
                        <Badge key={tag} variant="success" className="capitalize">
                          {tag.replace(/_/g, ' ')}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Verified Landmarks & Highlights */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#16181D]">
                  Places Worth Building Around
                </h2>
                <p className="text-sm text-[#5C616B]">
                  Key neighborhoods and landmarks indexed for {detail.name}.
                </p>
              </div>
            </div>

            {detail.highlightsPois.length === 0 ? (
              <Card className="p-6 text-sm text-[#5C616B]">
                Live landmark highlights are fetched automatically when you generate an itinerary for{' '}
                {detail.name}.
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {detail.highlightsPois.map((poi) => (
                  <Card
                    key={poi.id}
                    className="overflow-hidden hover:border-[#CFC7BA] transition-colors flex flex-col"
                  >
                    <LocationImage
                      query={{
                        name: poi.name,
                        city: detail.name,
                        country: detail.country,
                        latitude: poi.latitude,
                        longitude: poi.longitude,
                        category: poi.category,
                        allowDestinationContext: false,
                      }}
                      aspectClassName="aspect-[16/10]"
                      fallbackMode="category_art"
                      showContextualBadge={false}
                      showAttribution={false}
                    />
                    <CardContent className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-base font-semibold text-[#16181D] leading-snug">
                            {poi.name}
                          </h3>
                          <Badge variant="outline" className="capitalize shrink-0 text-[11px]">
                            {poi.category.replace(/_/g, ' ')}
                          </Badge>
                        </div>
                        {poi.address && (
                          <p className="text-xs text-[#5C616B] line-clamp-2">{poi.address}</p>
                        )}
                      </div>
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${poi.latitude}&mlon=${poi.longitude}#map=16/${poi.latitude}/${poi.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C43] hover:underline pt-1"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        View coordinates
                      </a>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Sidebar: Daily Costs + Weather */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Typical Daily Budget</CardTitle>
              <CardDescription>
                Per-person mid-range baseline in {daily.currency}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5 text-sm">
                {[
                  { label: 'Lodging', amount: daily.lodging },
                  { label: 'Dining & cafes', amount: daily.dining },
                  { label: 'Activities & entry', amount: daily.activities },
                  { label: 'Local transit', amount: daily.localTransit },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between text-[#363A43]">
                    <span>{row.label}</span>
                    <span className="font-semibold text-[#16181D] tabular-nums">
                      {formatMoney({ amount: row.amount, currency: daily.currency })}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#E8E4DD] flex items-center justify-between">
                <span className="text-sm font-semibold text-[#16181D]">Estimated Total / Day</span>
                <span className="font-display text-xl font-semibold text-[#0F5C43] tabular-nums">
                  {formatMoney({ amount: daily.totalUsd, currency: daily.currency })}
                </span>
              </div>
              <Link href={startTripUrl} className="block pt-1">
                <Button className="w-full gap-1.5">
                  Customize Budget & Plan Trip
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-lg">Weather Outlook</CardTitle>
                {detail.weatherPreview.some((d) => d.isEstimate) ? (
                  <Badge variant="secondary" className="text-[11px]">Seasonal norm</Badge>
                ) : (
                  <Badge variant="success" className="text-[11px]">Live forecast</Badge>
                )}
              </div>
              <CardDescription>5-day temperature & rain snapshot</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {detail.weatherPreview.length === 0 ? (
                <p className="text-xs text-[#5C616B]">
                  Live Open-Meteo conditions appear once trip dates are chosen.
                </p>
              ) : (
                detail.weatherPreview.map((day) => (
                  <div
                    key={day.forecastDate}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#16181D]">{day.forecastDate}</div>
                      <div className="text-[#5C616B] truncate">{day.weatherCondition}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[#5C616B]">
                        <CloudRain className="w-3.5 h-3.5 text-[#0F5C43]" />
                        {day.precipitationProbability}%
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#16181D]">
                        <Sun className="w-3.5 h-3.5 text-[#C86D3B]" />
                        {Math.round(day.tempMaxCelsius)}° / {Math.round(day.tempMinCelsius)}°
                      </span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
