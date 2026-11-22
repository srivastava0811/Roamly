'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { WeatherForecast } from '@roamly/api-client';
import { Activity, BudgetBreakdown, ItineraryDay, Trip } from '@roamly/shared-types';
import { calculateDaysBetween, formatMoney } from '@roamly/shared-utils';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getDestinationImage, getActivityImage } from '@/lib/images';
import {
  ArrowLeft,
  Calendar,
  CloudSun,
  DollarSign,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';

interface ActivityDraft {
  name: string;
  category: string;
  locationName: string;
  startTime: string;
  endTime: string;
  estimatedAmount: string;
  description: string;
}

const EMPTY_ACTIVITY_DRAFT: ActivityDraft = {
  name: '',
  category: 'sightseeing',
  locationName: '',
  startTime: '09:30',
  endTime: '11:30',
  estimatedAmount: '',
  description: '',
};

export default function TripDetailPage() {
  const params = useParams<{ id: string }>();
  const tripId = params.id;

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [trip, setTrip] = useState<Trip | null>(null);
  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [budget, setBudget] = useState<BudgetBreakdown | null>(null);
  const [weather, setWeather] = useState<WeatherForecast[]>([]);
  const [packingList, setPackingList] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Add Day form
  const [showAddDay, setShowAddDay] = useState(false);
  const [newDayNumber, setNewDayNumber] = useState(1);
  const [newDayDate, setNewDayDate] = useState('');
  const [newDayTheme, setNewDayTheme] = useState('');

  // Add Activity inline form keyed by dayId
  const [activeDayForActivity, setActiveDayForActivity] = useState<string | null>(null);
  const [activityDraft, setActivityDraft] = useState<ActivityDraft>(EMPTY_ACTIVITY_DRAFT);

  const loadTripWorkspace = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError(null);

    try {
      const [tripRes, daysRes, budgetRes] = await Promise.all([
        apiClient.getTripById(tripId),
        apiClient.getItineraryDays(tripId),
        apiClient.getTripBudget(tripId),
      ]);

      const fetchedTrip = tripRes.data;
      const fetchedDays = daysRes.data;
      setTrip(fetchedTrip);
      setDays(fetchedDays);
      setBudget(budgetRes.data);
      setNewDayNumber(fetchedDays.length + 1);
      setNewDayDate(fetchedTrip.startDate);

      // Extract any packing suggestions persisted on days if available
      const collectedClothing: string[] = [];
      for (const day of fetchedDays) {
        const recs = day.weatherSummary?.recommendedClothing;
        if (Array.isArray(recs)) {
          for (const item of recs) {
            if (!collectedClothing.includes(item)) collectedClothing.push(item);
          }
        }
      }
      if (collectedClothing.length > 0) {
        setPackingList(collectedClothing);
      }

      // Attempt live weather forecast; ignore gracefully if dates exceed forecast window
      try {
        const weatherRes = await apiClient.getWeatherForecast({
          latitude: fetchedTrip.destination.coordinates.latitude,
          longitude: fetchedTrip.destination.coordinates.longitude,
          start_date: fetchedTrip.startDate,
          end_date: fetchedTrip.endDate,
        });
        setWeather(weatherRes.data);
      } catch {
        setWeather([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load trip details');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        loadTripWorkspace();
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        loadTripWorkspace();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadTripWorkspace]);

  const handleGeneratePlan = async () => {
    if (!trip) return;
    setGenerating(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await apiClient.generateTripPlan(trip.id, {
        preferences: { pace: 'balanced' },
      });
      const plan = res.data;
      setDays(plan.itinerary_days);
      setBudget(plan.budget_breakdown);
      setPackingList(plan.packing_list || []);
      setTrip({ ...trip, status: 'planned' });
      setStatusMessage(
        `AI itinerary generated (${plan.itinerary_days.length} days via ${plan.model_identifier || 'agent workflow'}).`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI itinerary');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddDay = async (e: FormEvent) => {
    e.preventDefault();
    if (!trip) return;
    setError(null);
    try {
      const res = await apiClient.createItineraryDay(trip.id, {
        day_number: Number(newDayNumber) || days.length + 1,
        date: newDayDate || trip.startDate,
        theme_title: newDayTheme.trim() || undefined,
      });
      setDays((prev) => [...prev, res.data].sort((a, b) => a.dayNumber - b.dayNumber));
      setNewDayTheme('');
      setShowAddDay(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create itinerary day');
    }
  };

  const handleDeleteDay = async (dayId: string) => {
    if (!trip) return;
    setError(null);
    try {
      await apiClient.deleteItineraryDay(trip.id, dayId);
      setDays((prev) => prev.filter((d) => d.id !== dayId));
      const budgetRes = await apiClient.getTripBudget(trip.id);
      setBudget(budgetRes.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete day');
    }
  };

  const handleAddActivity = async (e: FormEvent, dayId: string) => {
    e.preventDefault();
    if (!trip) return;
    setError(null);

    const parsedCost =
      activityDraft.estimatedAmount.trim() !== '' ? Number(activityDraft.estimatedAmount) : undefined;
    const targetDay = days.find((d) => d.id === dayId);
    const nextOrderIndex = targetDay ? targetDay.activities.length : 0;

    try {
      const res = await apiClient.createActivity(trip.id, dayId, {
        name: activityDraft.name.trim(),
        category: activityDraft.category,
        location_name: activityDraft.locationName.trim() || trip.destination.name,
        latitude: trip.destination.coordinates.latitude,
        longitude: trip.destination.coordinates.longitude,
        start_time: activityDraft.startTime || undefined,
        end_time: activityDraft.endTime || undefined,
        description: activityDraft.description.trim() || undefined,
        estimated_cost:
          parsedCost !== undefined && !Number.isNaN(parsedCost)
            ? { amount: parsedCost, currency: trip.totalBudget?.currency || 'USD' }
            : undefined,
        order_index: nextOrderIndex,
      });

      const updatedDayRes = await apiClient.getItineraryDay(trip.id, dayId);
      setDays((prev) => prev.map((d) => (d.id === dayId ? updatedDayRes.data : d)));
      const budgetRes = await apiClient.getTripBudget(trip.id);
      setBudget(budgetRes.data);

      setActivityDraft(EMPTY_ACTIVITY_DRAFT);
      setActiveDayForActivity(null);
      setStatusMessage(`Added "${res.data.name}" to Day ${updatedDayRes.data.dayNumber}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add activity');
    }
  };

  const handleDeleteActivity = async (dayId: string, activityId: string) => {
    if (!trip) return;
    setError(null);
    try {
      await apiClient.deleteActivity(trip.id, dayId, activityId);
      const updatedDayRes = await apiClient.getItineraryDay(trip.id, dayId);
      setDays((prev) => prev.map((d) => (d.id === dayId ? updatedDayRes.data : d)));
      const budgetRes = await apiClient.getTripBudget(trip.id);
      setBudget(budgetRes.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete activity');
    }
  };

  const handleToggleLockActivity = async (dayId: string, act: Activity) => {
    if (!trip) return;
    setError(null);
    const nextLocked = !act.isUserApproved;
    try {
      const res = await apiClient.updateActivity(trip.id, dayId, act.id, {
        is_user_approved: nextLocked,
      });
      setDays((prev) =>
        prev.map((d) =>
          d.id === dayId
            ? {
                ...d,
                activities: d.activities.map((item) => (item.id === act.id ? res.data : item)),
              }
            : d
        )
      );
      setStatusMessage(
        nextLocked
          ? `Pinned "${act.name}" so future replans keep it.`
          : `Unpinned "${act.name}".`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update activity lock state');
    }
  };

  if (authReady && !user) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12">
        <Card className="max-w-lg mx-auto">
          <CardHeader>
            <CardTitle>Sign in required</CardTitle>
            <CardDescription>Sign in to view and manage this trip itinerary.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/login">
              <Button>Go to Sign In</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12 text-sm text-neutral-500">
        Loading trip workspace...
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12 space-y-4">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-emerald-600 hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </div>
    );
  }

  const tripDaysCount = calculateDaysBetween(trip.startDate, trip.endDate);
  const destImage = getDestinationImage(trip.destination.name, trip.destination.country);

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Back Link */}
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-emerald-700 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </Link>
      </div>

      {/* Visual Destination Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-900 shadow-md">
        <div className="relative h-56 sm:h-72 w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={destImage.url}
            alt={destImage.alt}
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20" />
          
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <Badge variant="outline" className="bg-white/95 text-neutral-900 font-bold border-none shadow-sm text-xs">
              {trip.status.toUpperCase()}
            </Badge>
            {trip.totalBudget && (
              <span className="font-bold text-xs bg-emerald-600 text-white px-3 py-1 rounded-md shadow">
                Budget: {formatMoney(trip.totalBudget)}
              </span>
            )}
          </div>

          <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                AI Travel Workspace
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight drop-shadow-sm text-white">
                {trip.title}
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-200 pt-1">
                <span className="flex items-center gap-1.5 font-medium">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  {trip.origin?.city ? `${trip.origin.city} → ` : ''}
                  {trip.destination.name}, {trip.destination.country}
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  {tripDaysCount} Days ({trip.startDate} to {trip.endDate})
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <Users className="w-4 h-4 text-emerald-400" />
                  Party of {trip.partySize}
                  {(trip.childrenCount ?? 0) > 0 &&
                    ` (${trip.childrenCount} ${
                      trip.childrenCount === 1 ? 'child' : 'children'
                    }${
                      trip.childrenAges && trip.childrenAges.length > 0
                        ? `, ages ${trip.childrenAges.join(', ')}`
                        : ''
                    })`}
                </span>
              </div>
            </div>

            <Button
              onClick={handleGeneratePlan}
              disabled={generating}
              size="lg"
              className="gap-2 font-bold shadow-lg bg-emerald-600 hover:bg-emerald-500 text-white shrink-0"
            >
              {generating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Generating AI Itinerary...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {days.length > 0 ? 'Regenerate Itinerary' : 'Generate AI Itinerary'}
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {statusMessage && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}

      {/* Summary Cards: Budget Breakdown + Weather & Wardrobe */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                Deterministic Budget Breakdown
              </CardTitle>
              {budget && (
                <Badge variant="outline" className="text-xs">
                  Checksum: {budget.deterministicChecksum}
                </Badge>
              )}
            </div>
            <CardDescription>
              Integer-cent category allocations calculated automatically from planned activities.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {budget ? (
              <>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-md border border-neutral-200 p-3">
                    <div className="text-neutral-500">Total Budget</div>
                    <div className="text-base font-semibold text-neutral-900 mt-0.5">
                      {formatMoney(budget.totalBudget)}
                    </div>
                  </div>
                  <div className="rounded-md border border-neutral-200 p-3">
                    <div className="text-neutral-500">Estimated Spend</div>
                    <div className="text-base font-semibold text-emerald-600 mt-0.5">
                      {formatMoney(budget.totalEstimatedCost)}
                    </div>
                  </div>
                  <div className="rounded-md border border-neutral-200 p-3">
                    <div className="text-neutral-500">Remaining</div>
                    <div className="text-base font-semibold text-neutral-900 mt-0.5">
                      {formatMoney(budget.remainingEstimatedBudget)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-100">
                  {budget.categories.map((cat) => (
                    <div key={cat.category} className="flex items-center justify-between text-xs">
                      <span className="capitalize font-medium text-neutral-700">{cat.category}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-neutral-600">
                          {formatMoney(cat.estimatedSpent)} / {formatMoney(cat.allocated)}
                        </span>
                        <Badge
                          variant={
                            cat.status === 'exceeded'
                              ? 'destructive'
                              : cat.status === 'warning'
                              ? 'secondary'
                              : 'success'
                          }
                        >
                          {cat.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-neutral-500">Budget breakdown unavailable.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CloudSun className="w-4 h-4 text-emerald-600" />
              Weather &amp; Wardrobe
            </CardTitle>
            <CardDescription>
              Live Open-Meteo forecast for {trip.destination.name} and synthesized packing suggestions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {weather.some((w) => w.is_estimate) && (
              <div className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-700">
                Days beyond Open-Meteo&apos;s 16-day window are shown as estimates because live accurate data isn&apos;t
                available yet. Each day that passes, newly eligible days automatically update to live weather.
              </div>
            )}

            {weather.length > 0 ? (
              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {weather.map((dayWeather) => (
                  <div
                    key={dayWeather.forecast_date}
                    className="flex items-center justify-between gap-2 text-xs border-b border-neutral-100 pb-1.5"
                  >
                    <span className="font-medium text-neutral-800 shrink-0">{dayWeather.forecast_date}</span>
                    {dayWeather.is_estimate ? (
                      <div className="flex items-center gap-2 text-right">
                        <Badge variant="outline" className="text-[11px]">
                          Estimate
                        </Badge>
                        <span className="text-neutral-500">
                          Estimate &mdash; live accurate data not available yet
                        </span>
                      </div>
                    ) : (
                      <>
                        <span className="text-neutral-600">{dayWeather.weather_condition}</span>
                        <span className="text-neutral-700 shrink-0">
                          {dayWeather.temp_min_celsius.toFixed(0)}°C – {dayWeather.temp_max_celsius.toFixed(0)}°C (
                          {dayWeather.precipitation_probability}% rain)
                        </span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500">
                Weather forecast unavailable for these trip dates.
              </p>
            )}

            {packingList.length > 0 && (
              <div className="pt-2 border-t border-neutral-100">
                <div className="text-xs font-semibold text-neutral-700 mb-2">Recommended Packing List</div>
                <div className="flex flex-wrap gap-1.5">
                  {packingList.map((item) => (
                    <Badge key={item} variant="secondary">
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Itinerary Days & Activities */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-neutral-900">Daily Itinerary ({days.length} Days)</h2>
          <Button size="sm" variant="outline" onClick={() => setShowAddDay((prev) => !prev)} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            {showAddDay ? 'Cancel' : 'Add Day'}
          </Button>
        </div>

        {showAddDay && (
          <Card>
            <CardContent className="pt-6">
              <form onSubmit={handleAddDay} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-neutral-700">Day #</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={newDayNumber}
                    onChange={(e) => setNewDayNumber(Number(e.target.value))}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-neutral-700">Date</label>
                  <input
                    type="date"
                    required
                    min={trip.startDate}
                    max={trip.endDate}
                    value={newDayDate}
                    onChange={(e) => setNewDayDate(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-neutral-700">Theme Title</label>
                  <input
                    type="text"
                    value={newDayTheme}
                    onChange={(e) => setNewDayTheme(e.target.value)}
                    placeholder="Historic Core Exploration"
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <Button type="submit">Save Day</Button>
              </form>
            </CardContent>
          </Card>
        )}

        {days.length === 0 ? (
          <Card>
            <CardContent className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-neutral-900">No itinerary days yet.</p>
                <p className="text-xs text-neutral-500 mt-1">
                  Click &ldquo;Generate AI Itinerary&rdquo; above to automatically build a weather-aware schedule, or add a day manually.
                </p>
              </div>
              <Button size="sm" onClick={handleGeneratePlan} disabled={generating} className="gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Generate AI Itinerary
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {days.map((day) => {
              const dayForecast = weather.find((w) => w.forecast_date === day.date);
              const weatherBadgeText = dayForecast
                ? dayForecast.is_estimate
                  ? 'Weather: Estimate (live data pending)'
                  : `Weather: ${dayForecast.weather_condition} (${dayForecast.temp_min_celsius.toFixed(
                      0
                    )}°–${dayForecast.temp_max_celsius.toFixed(0)}°C)`
                : day.weatherSummary?.weatherCondition
                ? day.weatherSummary.weatherCondition.toLowerCase().includes('estimate')
                  ? 'Weather: Estimate (live data pending)'
                  : `Weather: ${day.weatherSummary.weatherCondition}`
                : null;

              return (
              <Card key={day.id}>
                <CardHeader>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline">Day {day.dayNumber}</Badge>
                        <span className="text-xs text-neutral-500">{day.date}</span>
                        {weatherBadgeText && (
                          <Badge variant="secondary" className="text-[11px]">
                            {weatherBadgeText}
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="mt-1.5">{day.themeTitle || `Day ${day.dayNumber}`}</CardTitle>
                    </div>
                    <div className="flex items-center gap-2">
                      {day.dailyEstimatedCost && day.dailyEstimatedCost.amount > 0 && (
                        <Badge variant="secondary">{formatMoney(day.dailyEstimatedCost)}</Badge>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setActiveDayForActivity(activeDayForActivity === day.id ? null : day.id);
                          setActivityDraft(EMPTY_ACTIVITY_DRAFT);
                        }}
                        className="gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Activity
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteDay(day.id)}
                        title="Delete Day"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-neutral-500" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  {activeDayForActivity === day.id && (
                    <form
                      onSubmit={(e) => handleAddActivity(e, day.id)}
                      className="rounded-md border border-neutral-200 bg-neutral-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
                    >
                      <input
                        type="text"
                        required
                        placeholder="Activity Name"
                        value={activityDraft.name}
                        onChange={(e) => setActivityDraft({ ...activityDraft, name: e.target.value })}
                        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <select
                        value={activityDraft.category}
                        onChange={(e) => setActivityDraft({ ...activityDraft, category: e.target.value })}
                        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      >
                        <option value="sightseeing">sightseeing</option>
                        <option value="dining">dining</option>
                        <option value="culture">culture</option>
                        <option value="transportation">transportation</option>
                        <option value="lodging">lodging</option>
                        <option value="relaxation">relaxation</option>
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="Location Name"
                        value={activityDraft.locationName}
                        onChange={(e) => setActivityDraft({ ...activityDraft, locationName: e.target.value })}
                        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <input
                        type="time"
                        value={activityDraft.startTime}
                        onChange={(e) => setActivityDraft({ ...activityDraft, startTime: e.target.value })}
                        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <input
                        type="time"
                        value={activityDraft.endTime}
                        onChange={(e) => setActivityDraft({ ...activityDraft, endTime: e.target.value })}
                        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder={`Cost (${trip.totalBudget?.currency || 'USD'})`}
                        value={activityDraft.estimatedAmount}
                        onChange={(e) => setActivityDraft({ ...activityDraft, estimatedAmount: e.target.value })}
                        className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Short description (optional)"
                        value={activityDraft.description}
                        onChange={(e) => setActivityDraft({ ...activityDraft, description: e.target.value })}
                        className="sm:col-span-2 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => setActiveDayForActivity(null)}>
                          Cancel
                        </Button>
                        <Button type="submit" size="sm">
                          Save
                        </Button>
                      </div>
                    </form>
                  )}

                  {day.activities.length === 0 ? (
                    <p className="text-xs text-neutral-500">No activities scheduled for this day yet.</p>
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {day.activities.map((act) => {
                        const actImage = getActivityImage(act.category, act.name, act.locationName);

                        return (
                          <div key={act.id} className="py-3.5 flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3.5 flex-1">
                              {/* Recommendation Thumbnail Picture */}
                              <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-lg overflow-hidden shrink-0 bg-neutral-100 border border-neutral-200 shadow-xs">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={actImage.url}
                                  alt={actImage.alt}
                                  className="h-full w-full object-cover"
                                />
                              </div>

                              <div className="space-y-1 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {(act.startTime || act.endTime) && (
                                    <span className="text-xs font-mono font-medium text-neutral-600 bg-neutral-100 px-1.5 py-0.5 rounded">
                                      {act.startTime || '--:--'} – {act.endTime || '--:--'}
                                    </span>
                                  )}
                                  <span className="text-sm font-bold text-neutral-900">{act.name}</span>
                                  <Badge variant="outline" className="text-[10px] capitalize">
                                    {act.category}
                                  </Badge>
                                  {act.isUserApproved && (
                                    <Badge variant="success" className="text-[10px] gap-1">
                                      <Lock className="w-2.5 h-2.5" />
                                      Pinned
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-xs text-neutral-500 flex items-center gap-1 font-medium">
                                  <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>{act.locationName}</span>
                                </div>
                                {act.description && (
                                  <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed">
                                    {act.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 pt-0.5">
                              {act.estimatedCost && (
                                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded">
                                  {formatMoney(act.estimatedCost)}
                                </span>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleLockActivity(day.id, act)}
                                title={
                                  act.isUserApproved
                                    ? 'Unpin activity (allow Trip Ripple replanning)'
                                    : 'Pin activity (protect from Trip Ripple replanning)'
                                }
                                className="h-8 w-8 p-0"
                              >
                                {act.isUserApproved ? (
                                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5 text-neutral-400 hover:text-emerald-600" />
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteActivity(day.id, act.id)}
                                title="Remove Activity"
                                className="h-8 w-8 p-0"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-neutral-400 hover:text-red-600" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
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
