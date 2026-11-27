'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { CuratedDestinationDetail } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  CloudSun,
  DollarSign,
  Info,
  MapPin,
  Sparkles,
} from 'lucide-react';

export default function ExploreDestinationDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [detail, setDetail] = useState<CuratedDestinationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getExploreDestinationDetail(slug);
      setDetail(res.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load destination guide');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null);
    });
    loadDetail();
    return () => {
      active = false;
    };
  }, [loadDetail]);

  const handleToggleSave = async () => {
    if (!detail) return;
    if (!user) {
      router.push('/login');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (detail.isSaved) {
        await apiClient.unsaveDestination(detail.slug);
        setDetail({ ...detail, isSaved: false });
      } else {
        await apiClient.saveDestination(detail.slug);
        setDetail({ ...detail, isSaved: true });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update saved bookmark');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12 text-sm text-neutral-500">
        Loading destination guide...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12 space-y-4">
        <Link href="/explore" className="inline-flex items-center gap-1.5 text-sm text-emerald-600 hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to Explore
        </Link>
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </div>
    );
  }

  const suggestedTotalUsd = detail.estimatedDailyCostUsd * detail.suggestedDays;
  const startTripUrl = `/trips/new?city=${encodeURIComponent(
    detail.name
  )}&country=${encodeURIComponent(detail.country)}&days=${detail.suggestedDays}&budget=${suggestedTotalUsd}`;

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div>
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-emerald-700"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Explore Destinations
        </Link>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-900 shadow-md">
        <div className="relative h-60 sm:h-80 w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={detail.heroImageUrl}
            alt={`${detail.name}, ${detail.country}`}
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/15" />

          <div className="absolute top-4 right-4 flex items-center gap-2">
            <Badge variant="outline" className="bg-white/95 text-neutral-900 border-none text-xs">
              {detail.region}
            </Badge>
            <Button
              size="sm"
              variant={detail.isSaved ? 'default' : 'outline'}
              onClick={handleToggleSave}
              disabled={saving}
              className="gap-1.5"
            >
              <Bookmark className="w-3.5 h-3.5" />
              {detail.isSaved ? 'Saved' : 'Save for Later'}
            </Button>
          </div>

          <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
            <div className="space-y-1.5 max-w-2xl">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Curated Destination Guide • {detail.imageAttribution}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {detail.name}, {detail.country}
              </h1>
              <p className="text-sm text-neutral-200">{detail.tagline}</p>
            </div>

            <Link href={startTripUrl} className="shrink-0">
              <Button size="lg" className="gap-2 font-bold shadow-lg">
                <Sparkles className="w-4 h-4" />
                Plan {detail.suggestedDays}-Day Trip
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Overview & Daily Cost Estimate Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Why Visit {detail.name}</CardTitle>
            <CardDescription>
              Coordinates: {detail.coordinates.latitude.toFixed(2)},{' '}
              {detail.coordinates.longitude.toFixed(2)} • Timezone: {detail.timezone}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-neutral-700 leading-relaxed">{detail.description}</p>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-100">
              {detail.interestTags.map((tag) => (
                <Badge
                  key={tag}
                  variant={detail.matchedInterests.includes(tag) ? 'success' : 'secondary'}
                >
                  {tag}
                </Badge>
              ))}
              {detail.kidFriendly && <Badge variant="outline">Kid-Friendly Destination</Badge>}
            </div>

            <div className="pt-2 border-t border-neutral-100 flex items-center gap-2 text-xs text-neutral-600">
              <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Best Months:</strong> {detail.bestMonths.join(', ')}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                Daily Cost Estimate
              </CardTitle>
              <Badge variant="outline" className="text-[11px]">
                Estimate
              </Badge>
            </div>
            <CardDescription>
              Suggested {detail.suggestedDays}-day total: ~${suggestedTotalUsd.toLocaleString()} USD
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-neutral-100">
                <span className="text-neutral-600">Local Lodging</span>
                <span className="font-semibold text-neutral-900">
                  ${detail.dailyCostBreakdown.lodging} / day
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-100">
                <span className="text-neutral-600">Dining &amp; Cafes</span>
                <span className="font-semibold text-neutral-900">
                  ${detail.dailyCostBreakdown.dining} / day
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-100">
                <span className="text-neutral-600">Activities &amp; Sightseeing</span>
                <span className="font-semibold text-neutral-900">
                  ${detail.dailyCostBreakdown.activities} / day
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-100">
                <span className="text-neutral-600">Local Transit</span>
                <span className="font-semibold text-neutral-900">
                  ${detail.dailyCostBreakdown.localTransit} / day
                </span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold text-emerald-700">
                <span>Estimated Daily Total</span>
                <span>${detail.estimatedDailyCostUsd} USD</span>
              </div>
            </div>

            <div className="rounded-md bg-neutral-50 border border-neutral-200 p-2.5 text-[11px] text-neutral-600 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{detail.costProvenance.notes}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Weather Preview + Verified Landmarks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <CloudSun className="w-4 h-4 text-emerald-600" />
                5-Day Weather Preview
              </CardTitle>
              <Badge variant="outline" className="text-[11px]">
                {detail.weatherProvenance.providerName}
              </Badge>
            </div>
            <CardDescription>
              Live forecast snapshot when available for planning upcoming departures.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {detail.weatherPreview.map((day) => (
              <div
                key={day.forecastDate}
                className="flex items-center justify-between rounded-md border border-neutral-100 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-neutral-900">{day.forecastDate}</span>
                  <span className="ml-2 text-neutral-600">{day.weatherCondition}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-neutral-500">{day.precipitationProbability}% rain</span>
                  <span className="font-semibold text-neutral-900">
                    {day.tempMinCelsius.toFixed(0)}°–{day.tempMaxCelsius.toFixed(0)}°C
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <MapPin className="w-4 h-4 text-emerald-600" />
                Verified Landmarks &amp; Highlights
              </CardTitle>
              <Badge variant="outline" className="text-[11px]">
                {detail.poisProvenance.providerName}
              </Badge>
            </div>
            <CardDescription>
              Geographic points of interest resolved cleanly for {detail.name}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {detail.highlightsPois.length === 0 ? (
              <p className="text-xs text-neutral-500">No point-of-interest highlights returned yet.</p>
            ) : (
              detail.highlightsPois.map((poi) => (
                <div
                  key={poi.id}
                  className="rounded-md border border-neutral-100 px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-neutral-900">{poi.name}</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {poi.category}
                    </Badge>
                  </div>
                  <div className="text-neutral-500 truncate">{poi.address}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
