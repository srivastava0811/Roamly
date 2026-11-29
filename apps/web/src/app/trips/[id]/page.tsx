'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { User } from '@supabase/supabase-js';
import { WeatherForecast } from '@roamly/api-client';
import {
  Activity,
  AgentEvent,
  BudgetBreakdown,
  ItineraryDay,
  Trip,
} from '@roamly/shared-types';
import { calculateDaysBetween, formatMoney } from '@roamly/shared-utils';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { InspirationPanel } from '@/components/inspiration/inspiration-panel';
import {
  PlanningProgress,
  runTripPlanWithProgress,
} from '@/components/planning/planning-progress';
import { TripMapPanel } from '@/components/maps/trip-map-panel';
import { LocationImage } from '@/components/ui/location-image';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { ModalDialog, SlideOverDrawer } from '@/components/ui/dialog';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CloudSun,
  Compass,
  DollarSign,
  Edit3,
  Lock,
  Map as MapIcon,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Wallet,
} from 'lucide-react';

type WorkspaceTab = 'overview' | 'itinerary' | 'inspiration' | 'logistics';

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

const ACTIVITY_CATEGORIES = [
  { value: 'sightseeing', label: 'Sightseeing' },
  { value: 'culture', label: 'Culture & Museum' },
  { value: 'food_and_drink', label: 'Food & Dining' },
  { value: 'outdoor_adventure', label: 'Outdoor & Nature' },
  { value: 'relaxation', label: 'Rest & Café' },
  { value: 'shopping', label: 'Shopping & Markets' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'transport', label: 'Transit' },
  { value: 'lodging', label: 'Lodging' },
];

const STATUS_BADGE_MAP: Record<
  string,
  { label: string; variant: 'success' | 'terracotta' | 'secondary' | 'outline' }
> = {
  planned: { label: 'Planned', variant: 'success' },
  confirmed: { label: 'Confirmed', variant: 'success' },
  active: { label: 'On Trip', variant: 'success' },
  planning: { label: 'Planning', variant: 'terracotta' },
  draft: { label: 'Draft', variant: 'secondary' },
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
  const [checkedPacking, setCheckedPacking] = useState<Record<string, boolean>>({});
  const [customPackingItems, setCustomPackingItems] = useState<string[]>([]);
  const [newPackingInput, setNewPackingInput] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const hasInitializedTabRef = useRef(false);

  // Live SSE planning progress
  const [generating, setGenerating] = useState(false);
  const [planningEvents, setPlanningEvents] = useState<AgentEvent[]>([]);
  const [planningError, setPlanningError] = useState<string | null>(null);

  // Map & itinerary selection state
  const [selectedMapDayId, setSelectedMapDayId] = useState<string | 'all'>('all');
  const [focusedActivityId, setFocusedActivityId] = useState<string | null>(null);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  // Edit Trip Modal state
  const [editTripOpen, setEditTripOpen] = useState(false);
  const [savingTripEdit, setSavingTripEdit] = useState(false);
  const [tripEditTitle, setTripEditTitle] = useState('');
  const [tripEditDescription, setTripEditDescription] = useState('');
  const [tripEditStartDate, setTripEditStartDate] = useState('');
  const [tripEditEndDate, setTripEditEndDate] = useState('');
  const [tripEditPartySize, setTripEditPartySize] = useState('2');
  const [tripEditBudget, setTripEditBudget] = useState('');

  // Add Day inline form
  const [showAddDay, setShowAddDay] = useState(false);
  const [newDayNumber, setNewDayNumber] = useState(1);
  const [newDayDate, setNewDayDate] = useState('');
  const [newDayTheme, setNewDayTheme] = useState('');

  // Inline Day Theme editor
  const [editingDayThemeId, setEditingDayThemeId] = useState<string | null>(null);
  const [dayThemeInput, setDayThemeInput] = useState('');

  // Add Activity inline form keyed by dayId
  const [activeDayForActivity, setActiveDayForActivity] = useState<string | null>(null);
  const [activityDraft, setActivityDraft] = useState<ActivityDraft>(EMPTY_ACTIVITY_DRAFT);

  // Edit Activity Modal
  const [editingActivityTarget, setEditingActivityTarget] = useState<{
    dayId: string;
    activity: Activity;
  } | null>(null);
  const [editActDraft, setEditActDraft] = useState<ActivityDraft>(EMPTY_ACTIVITY_DRAFT);
  const [savingActivityEdit, setSavingActivityEdit] = useState(false);

  // Load persisted packing check state from localStorage
  useEffect(() => {
    if (!tripId || typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(`roamly_packing_${tripId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          checked?: Record<string, boolean>;
          custom?: string[];
        };
        if (parsed.checked) setCheckedPacking(parsed.checked);
        if (Array.isArray(parsed.custom)) setCustomPackingItems(parsed.custom);
      }
    } catch {
      // Ignore malformed localStorage state
    }
  }, [tripId]);

  const persistPackingState = useCallback(
    (nextChecked: Record<string, boolean>, nextCustom: string[]) => {
      if (!tripId || typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(
          `roamly_packing_${tripId}`,
          JSON.stringify({ checked: nextChecked, custom: nextCustom }),
        );
      } catch {
        // Ignore storage quota issues
      }
    },
    [tripId],
  );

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
      const fetchedDays = [...(daysRes.data || [])].sort((a, b) => a.dayNumber - b.dayNumber);
      setTrip(fetchedTrip);
      setDays(fetchedDays);
      setBudget(budgetRes.data);
      setNewDayNumber(fetchedDays.length + 1);
      setNewDayDate(fetchedTrip.startDate);

      if (!hasInitializedTabRef.current) {
        hasInitializedTabRef.current = true;
        setActiveTab(fetchedDays.length > 0 ? 'itinerary' : 'overview');
      }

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

      try {
        const weatherRes = await apiClient.getWeatherForecast({
          latitude: fetchedTrip.destination.coordinates.latitude,
          longitude: fetchedTrip.destination.coordinates.longitude,
          start_date: fetchedTrip.startDate,
          end_date: fetchedTrip.endDate,
        });
        setWeather(weatherRes.data || []);
      } catch {
        setWeather([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load trip workspace');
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
        void loadTripWorkspace();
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
        void loadTripWorkspace();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadTripWorkspace]);

  const handleGeneratePlan = async () => {
    if (!trip || generating) return;
    setGenerating(true);
    setPlanningEvents([]);
    setPlanningError(null);
    setError(null);
    setStatusMessage(null);

    try {
      const pace =
        typeof trip.tripPreferences?.pace === 'string'
          ? trip.tripPreferences.pace
          : 'balanced';
      const plan = await runTripPlanWithProgress(trip.id, {
        preferences: { pace },
        onEvent: (ev) => {
          setPlanningEvents((prev) => [...prev, ev]);
        },
      });
      const sortedDays = [...(plan.itinerary_days || [])].sort(
        (a, b) => a.dayNumber - b.dayNumber,
      );
      setDays(sortedDays);
      setBudget(plan.budget_breakdown);
      if (Array.isArray(plan.packing_list) && plan.packing_list.length > 0) {
        setPackingList(plan.packing_list);
      }
      setTrip((prev) => (prev ? { ...prev, status: 'planned' } : prev));
      setActiveTab('itinerary');
      setStatusMessage(
        `Itinerary updated across ${sortedDays.length} ${
          sortedDays.length === 1 ? 'day' : 'days'
        }.`,
      );
    } catch (err: unknown) {
      setPlanningError(
        err instanceof Error ? err.message : 'Could not finish crafting your itinerary.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const openEditTripModal = () => {
    if (!trip) return;
    setTripEditTitle(trip.title);
    setTripEditDescription(trip.description || '');
    setTripEditStartDate(trip.startDate);
    setTripEditEndDate(trip.endDate);
    setTripEditPartySize(String(trip.partySize));
    setTripEditBudget(trip.totalBudget ? String(trip.totalBudget.amount) : '');
    setEditTripOpen(true);
  };

  const handleSaveTripEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trip || savingTripEdit) return;
    setSavingTripEdit(true);
    setError(null);
    try {
      const budgetNum = tripEditBudget.trim() !== '' ? Number(tripEditBudget) : undefined;
      const partyNum = Math.max(1, Number(tripEditPartySize) || trip.partySize);
      await apiClient.updateTrip(trip.id, {
        title: tripEditTitle.trim() || trip.title,
        description: tripEditDescription.trim() || undefined,
        start_date: tripEditStartDate || trip.startDate,
        end_date: tripEditEndDate || trip.endDate,
        party_size: partyNum,
        total_budget:
          budgetNum !== undefined && Number.isFinite(budgetNum) && budgetNum > 0
            ? budgetNum
            : undefined,
      });
      setEditTripOpen(false);
      setStatusMessage('Trip details saved.');
      await loadTripWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save trip updates');
    } finally {
      setSavingTripEdit(false);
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
      setStatusMessage(`Added Day ${res.data.dayNumber}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create itinerary day');
    }
  };

  const handleSaveDayTheme = async (dayId: string) => {
    if (!trip) return;
    setError(null);
    try {
      const res = await apiClient.updateItineraryDay(trip.id, dayId, {
        theme_title: dayThemeInput.trim() || undefined,
      });
      setDays((prev) => prev.map((d) => (d.id === dayId ? res.data : d)));
      setEditingDayThemeId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update day theme');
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

      const [updatedDayRes, budgetRes] = await Promise.all([
        apiClient.getItineraryDay(trip.id, dayId),
        apiClient.getTripBudget(trip.id),
      ]);
      setDays((prev) => prev.map((d) => (d.id === dayId ? updatedDayRes.data : d)));
      setBudget(budgetRes.data);
      setActivityDraft(EMPTY_ACTIVITY_DRAFT);
      setActiveDayForActivity(null);
      setStatusMessage(`Added "${res.data.name}" to Day ${updatedDayRes.data.dayNumber}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add activity');
    }
  };

  const handleOpenEditActivity = (dayId: string, act: Activity) => {
    setEditingActivityTarget({ dayId, activity: act });
    setEditActDraft({
      name: act.name,
      category: act.category,
      locationName: act.locationName || '',
      startTime: act.startTime || '',
      endTime: act.endTime || '',
      estimatedAmount: act.estimatedCost ? String(act.estimatedCost.amount) : '',
      description: act.description || '',
    });
  };

  const handleSaveActivityEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trip || !editingActivityTarget || savingActivityEdit) return;
    setSavingActivityEdit(true);
    setError(null);

    const { dayId, activity } = editingActivityTarget;
    const parsedCost =
      editActDraft.estimatedAmount.trim() !== ''
        ? Number(editActDraft.estimatedAmount)
        : undefined;

    try {
      await apiClient.updateActivity(trip.id, dayId, activity.id, {
        name: editActDraft.name.trim() || activity.name,
        category: editActDraft.category,
        location_name: editActDraft.locationName.trim() || activity.locationName,
        start_time: editActDraft.startTime || undefined,
        end_time: editActDraft.endTime || undefined,
        description: editActDraft.description.trim() || undefined,
        estimated_cost:
          parsedCost !== undefined && !Number.isNaN(parsedCost)
            ? {
                amount: parsedCost,
                currency: activity.estimatedCost?.currency || trip.totalBudget?.currency || 'USD',
              }
            : undefined,
      });
      const [updatedDayRes, budgetRes] = await Promise.all([
        apiClient.getItineraryDay(trip.id, dayId),
        apiClient.getTripBudget(trip.id),
      ]);
      setDays((prev) => prev.map((d) => (d.id === dayId ? updatedDayRes.data : d)));
      setBudget(budgetRes.data);
      setEditingActivityTarget(null);
      setStatusMessage(`Updated "${editActDraft.name}".`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save activity edits');
    } finally {
      setSavingActivityEdit(false);
    }
  };

  const handleReorderActivity = async (
    day: ItineraryDay,
    sortedActivities: Activity[],
    index: number,
    direction: 'up' | 'down',
  ) => {
    if (!trip) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= sortedActivities.length) return;

    const currentAct = sortedActivities[index];
    const swapAct = sortedActivities[targetIdx];

    setError(null);
    try {
      await Promise.all([
        apiClient.updateActivity(trip.id, day.id, currentAct.id, {
          order_index: swapAct.orderIndex,
        }),
        apiClient.updateActivity(trip.id, day.id, swapAct.id, {
          order_index: currentAct.orderIndex,
        }),
      ]);
      const updatedDayRes = await apiClient.getItineraryDay(trip.id, day.id);
      setDays((prev) => prev.map((d) => (d.id === day.id ? updatedDayRes.data : d)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reorder stop');
    }
  };

  const handleToggleLockActivity = async (dayId: string, act: Activity) => {
    if (!trip) return;
    setError(null);
    const nextLocked = !act.isUserApproved;
    try {
      await apiClient.updateActivity(trip.id, dayId, act.id, {
        is_user_approved: nextLocked,
      });
      const updatedDayRes = await apiClient.getItineraryDay(trip.id, dayId);
      setDays((prev) => prev.map((d) => (d.id === dayId ? updatedDayRes.data : d)));
      setStatusMessage(
        nextLocked
          ? `Pinned "${act.name}" — kept fixed when refreshing your itinerary.`
          : `Unpinned "${act.name}".`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to toggle pin');
    }
  };

  const handleDeleteActivity = async (dayId: string, activityId: string) => {
    if (!trip) return;
    setError(null);
    try {
      await apiClient.deleteActivity(trip.id, dayId, activityId);
      const [updatedDayRes, budgetRes] = await Promise.all([
        apiClient.getItineraryDay(trip.id, dayId),
        apiClient.getTripBudget(trip.id),
      ]);
      setDays((prev) => prev.map((d) => (d.id === dayId ? updatedDayRes.data : d)));
      setBudget(budgetRes.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete activity');
    }
  };

  const combinedPackingItems = useMemo(() => {
    const items = new Set<string>(packingList);
    for (const dayWeather of weather) {
      for (const rec of dayWeather.clothing_recommendations || []) {
        items.add(rec);
      }
    }
    for (const custom of customPackingItems) {
      items.add(custom);
    }
    return Array.from(items);
  }, [packingList, weather, customPackingItems]);

  const handleTogglePackingItem = (item: string) => {
    const next = { ...checkedPacking, [item]: !checkedPacking[item] };
    setCheckedPacking(next);
    persistPackingState(next, customPackingItems);
  };

  const handleAddCustomPackingItem = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newPackingInput.trim();
    if (!cleaned) return;
    if (!combinedPackingItems.includes(cleaned)) {
      const nextCustom = [...customPackingItems, cleaned];
      setCustomPackingItems(nextCustom);
      persistPackingState(checkedPacking, nextCustom);
    }
    setNewPackingInput('');
  };

  const filteredItineraryDays = useMemo(() => {
    if (selectedMapDayId === 'all') return days;
    return days.filter((d) => d.id === selectedMapDayId);
  }, [days, selectedMapDayId]);

  const totalStopsCount = useMemo(
    () => days.reduce((sum, day) => sum + (day.activities?.length || 0), 0),
    [days],
  );
  const pinnedStopsCount = useMemo(
    () =>
      days.reduce(
        (sum, day) => sum + (day.activities || []).filter((a) => a.isUserApproved).length,
        0,
      ),
    [days],
  );

  if (!authReady || loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Skeleton className="h-56 w-full rounded-3xl" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-[460px] rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          icon={<Compass className="w-5 h-5" />}
          title="Sign in to view this trip"
          description="Your itineraries, saved inspiration spots, and budgets are stored privately in your account."
          action={
            <Link href="/login">
              <Button>Sign In</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
        <Link
          href="/trips"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C616B] hover:text-[#16181D]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Trips
        </Link>
        <ErrorState
          title="Trip workspace unavailable"
          message={error || 'We could not find that trip in your workspace.'}
          onRetry={loadTripWorkspace}
        />
      </div>
    );
  }

  const dayDuration = Math.max(1, calculateDaysBetween(trip.startDate, trip.endDate));
  const statusBadge = STATUS_BADGE_MAP[trip.status] || {
    label: trip.status,
    variant: 'secondary' as const,
  };
  const tripInterests = Array.isArray(trip.tripPreferences?.interests)
    ? (trip.tripPreferences.interests as string[])
    : [];
  const tripTransportPrefs = Array.isArray(trip.tripPreferences?.transportation_preferences)
    ? (trip.tripPreferences.transportation_preferences as string[])
    : [];
  const tripStayPrefs = Array.isArray(trip.tripPreferences?.accommodation_preferences)
    ? (trip.tripPreferences.accommodation_preferences as string[])
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/trips"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C616B] hover:text-[#16181D] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Trips
        </Link>
      </div>

      {/* Compact Editorial Trip Header */}
      <LocationImage
        query={{
          name: trip.destination.name,
          city: trip.destination.name,
          country: trip.destination.country,
          region: trip.destination.region,
          latitude: trip.destination.coordinates?.latitude,
          longitude: trip.destination.coordinates?.longitude,
          knownImageUrl: trip.destination.heroImageUrl,
          isDestinationLevel: true,
          allowDestinationContext: true,
        }}
        aspectClassName="h-48 sm:h-56"
        className="rounded-3xl border border-[#E8E4DD] shadow-sm"
        priority
        showAttribution={false}
        showContextualBadge={false}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#16181D]/85 via-[#16181D]/30 to-transparent" />
        <div className="absolute inset-0 p-5 sm:p-7 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
              <span className="glass-dark px-3 py-1 rounded-full text-xs font-medium text-white inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#86DFBF]" />
                {trip.destination.name}, {trip.destination.country}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="glass" onClick={openEditTripModal} className="gap-1.5">
                <Edit3 className="w-3.5 h-3.5" />
                Edit Trip
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleGeneratePlan}
                disabled={generating}
                className="gap-1.5 shadow"
              >
                {generating ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Planning...
                  </>
                ) : days.length > 0 ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh Plan
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate Plan
                  </>
                )}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white line-clamp-1">
              {trip.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#86DFBF]" />
                {trip.startDate} – {trip.endDate} ({dayDuration} {dayDuration === 1 ? 'day' : 'days'})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#86DFBF]" />
                {trip.partySize} {trip.partySize === 1 ? 'traveler' : 'travelers'}
              </span>
              {trip.totalBudget && (
                <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                  <Wallet className="w-3.5 h-3.5 text-[#F6B28F]" />
                  Target: {formatMoney(trip.totalBudget)}
                </span>
              )}
            </div>
          </div>
        </div>
      </LocationImage>

      {/* Live SSE Planning Progress */}
      {(generating || planningError) && (
        <PlanningProgress
          destinationName={trip.destination.name}
          isRunning={generating}
          events={planningEvents}
          error={planningError}
          onRetry={handleGeneratePlan}
          onDismissError={() => setPlanningError(null)}
        />
      )}

      {/* Alerts */}
      {error && <ErrorState message={error} onRetry={loadTripWorkspace} />}
      {statusMessage && (
        <div className="rounded-2xl border border-[#C6E5D7] bg-[#EAF5F0] px-4 py-3 text-xs sm:text-sm text-[#0B4633] flex items-center justify-between gap-2">
          <span className="font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Tab Contextual Navigation */}
      <div className="glass-nav rounded-2xl border border-[#E8E4DD] p-1.5 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'itinerary', label: `Itinerary (${days.length}d)` },
              { id: 'inspiration', label: 'Inspiration' },
              { id: 'logistics', label: 'Logistics & Budget' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#0F5C43] text-white shadow-xs'
                  : 'text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'itinerary' && days.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setMobileMapOpen(true)}
            className="lg:hidden gap-1.5 shrink-0"
          >
            <MapIcon className="w-3.5 h-3.5" />
            Route Map
          </Button>
        )}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Itinerary Status</CardDescription>
                <CardTitle className="text-2xl">
                  {days.length > 0 ? `${days.length} Days Mapped` : 'Ready to Craft'}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#5C616B]">
                {totalStopsCount > 0
                  ? `${totalStopsCount} scheduled stops (${pinnedStopsCount} pinned)`
                  : 'Generate a balanced plan or add your favorite places manually.'}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Estimated Spend</CardDescription>
                <CardTitle className="text-2xl text-[#0F5C43] tabular-nums">
                  {budget ? formatMoney(budget.totalEstimatedCost) : '—'}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#5C616B]">
                {budget
                  ? `Remaining buffer: ${formatMoney(budget.remainingEstimatedBudget)}`
                  : 'Calculated once stops are added.'}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Forecast Window</CardDescription>
                <CardTitle className="text-2xl">
                  {weather.length > 0
                    ? `${Math.round(weather[0].temp_max_celsius)}° / ${Math.round(
                        weather[0].temp_min_celsius,
                      )}°C`
                    : 'Seasonal'}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#5C616B]">
                {weather.length > 0
                  ? `${weather[0].weather_condition} (${
                      weather[0].is_estimate ? 'seasonal guide' : 'live Open-Meteo'
                    })`
                  : 'Open Logistics & Budget for forecast details.'}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Origin & Party</CardDescription>
                <CardTitle className="text-xl truncate">
                  {trip.origin?.city ? `From ${trip.origin.city}` : `${trip.partySize} Travelers`}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#5C616B]">
                {trip.partySize} {trip.partySize === 1 ? 'adult' : 'people'}
                {trip.childrenCount ? ` · ${trip.childrenCount} children` : ''}
              </CardContent>
            </Card>
          </div>

          {trip.description && (
            <Card>
              <CardContent className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <h2 className="font-display text-lg font-semibold text-[#16181D]">
                    Trip Brief
                  </h2>
                  <p className="text-sm text-[#5C616B] leading-relaxed">{trip.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {days.length === 0 ? (
                    <Button onClick={handleGeneratePlan} disabled={generating} className="gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Build Full Itinerary
                    </Button>
                  ) : (
                    <Button onClick={() => setActiveTab('itinerary')} className="gap-1.5">
                      Open Daily Itinerary
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setActiveTab('inspiration')}>
                    Add Video / Photo Inspiration
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: ITINERARY + STICKY ROUTE MAP */}
      {activeTab === 'itinerary' && (
        <div className="space-y-5">
          {/* Day selector + Add Day toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedMapDayId('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedMapDayId === 'all'
                    ? 'bg-[#0F5C43] text-white'
                    : 'bg-white border border-[#E8E4DD] text-[#5C616B] hover:text-[#16181D]'
                }`}
              >
                All Days ({days.length})
              </button>
              {days.map((day) => (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setSelectedMapDayId(day.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedMapDayId === day.id
                      ? 'bg-[#0F5C43] text-white'
                      : 'bg-white border border-[#E8E4DD] text-[#5C616B] hover:text-[#16181D]'
                  }`}
                >
                  Day {day.dayNumber}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowAddDay((prev) => !prev)}
                className="gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Day
              </Button>
            </div>
          </div>

          {/* Inline Add Day Form */}
          {showAddDay && (
            <Card className="bg-[#FAF8F5] border-[#DDD7CE]">
              <CardContent className="p-4">
                <form onSubmit={handleAddDay} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-[#5C616B]">Day #</span>
                    <Input
                      type="number"
                      min={1}
                      value={newDayNumber}
                      onChange={(e) => setNewDayNumber(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-[#5C616B]">Date</span>
                    <Input
                      type="date"
                      value={newDayDate}
                      onChange={(e) => setNewDayDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-[#5C616B]">Day Theme</span>
                    <Input
                      value={newDayTheme}
                      onChange={(e) => setNewDayTheme(e.target.value)}
                      placeholder="e.g. Old Town & Food Markets"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Button type="submit" size="sm" className="flex-1">
                      Save Day
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowAddDay(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {days.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-5 h-5" />}
              title="No days planned yet"
              description="Let Roamly craft a balanced day-by-day itinerary tailored to your style, or add days manually."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={handleGeneratePlan} disabled={generating} className="gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    Generate Plan
                  </Button>
                  <Button variant="outline" onClick={() => setShowAddDay(true)}>
                    + Add Day Manually
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Timeline */}
              <div className="lg:col-span-7 space-y-6">
                {filteredItineraryDays.map((day) => {
                  const sortedActivities = [...(day.activities || [])].sort(
                    (a, b) => a.orderIndex - b.orderIndex,
                  );
                  const isEditingTheme = editingDayThemeId === day.id;

                  return (
                    <Card key={day.id} className="overflow-hidden border-[#E8E4DD]">
                      {/* Day Header */}
                      <div className="px-5 py-4 bg-[#FAF8F5] border-b border-[#E8E4DD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="default">Day {day.dayNumber}</Badge>
                            <span className="text-xs font-medium text-[#5C616B]">{day.date}</span>
                            {day.weatherSummary && (
                              <span className="text-xs text-[#5C616B] inline-flex items-center gap-1">
                                · <CloudSun className="w-3.5 h-3.5 text-[#C86D3B]" />
                                {Math.round(day.weatherSummary.expectedTemperatureCelsius)}°C{' '}
                                {day.weatherSummary.weatherCondition}
                              </span>
                            )}
                          </div>

                          {isEditingTheme ? (
                            <div className="flex items-center gap-2 pt-1">
                              <Input
                                value={dayThemeInput}
                                onChange={(e) => setDayThemeInput(e.target.value)}
                                placeholder="Enter day theme..."
                                className="h-8 text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleSaveDayTheme(day.id)}
                              >
                                Save
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingDayThemeId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <h3 className="font-display text-lg font-semibold text-[#16181D] truncate">
                                {day.themeTitle || `Exploring ${trip.destination.name}`}
                              </h3>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDayThemeId(day.id);
                                  setDayThemeInput(day.themeTitle || '');
                                }}
                                aria-label="Edit day theme"
                                className="text-[#7A7E87] hover:text-[#16181D]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-semibold text-[#0F5C43] tabular-nums mr-1">
                            {formatMoney(day.dailyEstimatedCost)}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActiveDayForActivity(
                                activeDayForActivity === day.id ? null : day.id,
                              );
                              setActivityDraft(EMPTY_ACTIVITY_DRAFT);
                            }}
                            className="h-8 gap-1 text-xs"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Stop
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDay(day.id)}
                            aria-label={`Delete Day ${day.dayNumber}`}
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7A7E87] hover:bg-[#FDF4F4] hover:text-[#C93B3B] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Add Activity Form */}
                      {activeDayForActivity === day.id && (
                        <div className="p-4 bg-[#FBF9F6] border-b border-[#E8E4DD]">
                          <form
                            onSubmit={(e) => handleAddActivity(e, day.id)}
                            className="space-y-3"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <Input
                                value={activityDraft.name}
                                onChange={(e) =>
                                  setActivityDraft((p) => ({ ...p, name: e.target.value }))
                                }
                                placeholder="Place or activity name *"
                                required
                              />
                              <Select
                                value={activityDraft.category}
                                onChange={(e) =>
                                  setActivityDraft((p) => ({ ...p, category: e.target.value }))
                                }
                              >
                                {ACTIVITY_CATEGORIES.map((cat) => (
                                  <option key={cat.value} value={cat.value}>
                                    {cat.label}
                                  </option>
                                ))}
                              </Select>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                              <Input
                                value={activityDraft.locationName}
                                onChange={(e) =>
                                  setActivityDraft((p) => ({ ...p, locationName: e.target.value }))
                                }
                                placeholder="Neighborhood / address"
                                className="sm:col-span-2"
                              />
                              <Input
                                type="time"
                                value={activityDraft.startTime}
                                onChange={(e) =>
                                  setActivityDraft((p) => ({ ...p, startTime: e.target.value }))
                                }
                              />
                              <Input
                                type="number"
                                min={0}
                                step="1"
                                value={activityDraft.estimatedAmount}
                                onChange={(e) =>
                                  setActivityDraft((p) => ({
                                    ...p,
                                    estimatedAmount: e.target.value,
                                  }))
                                }
                                placeholder={`Cost (${trip.totalBudget?.currency || 'USD'})`}
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setActiveDayForActivity(null)}
                              >
                                Cancel
                              </Button>
                              <Button type="submit" size="sm">
                                Add to Day {day.dayNumber}
                              </Button>
                            </div>
                          </form>
                        </div>
                      )}

                      {/* Activity List */}
                      <div className="divide-y divide-[#F0ECE5]">
                        {sortedActivities.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#5C616B]">
                            No stops scheduled for Day {day.dayNumber} yet. Use{' '}
                            <span className="font-medium text-[#16181D]">+ Add Stop</span> above.
                          </div>
                        ) : (
                          sortedActivities.map((act, idx) => {
                            const isFocused = focusedActivityId === act.id;
                            const isFromInspiration =
                              Boolean(act.provenanceMetadata?.findingId) ||
                              act.provenanceMetadata?.source === 'inspiration';

                            return (
                              <div
                                key={act.id}
                                onClick={() => setFocusedActivityId(act.id)}
                                className={`p-4 sm:p-5 transition-colors cursor-pointer ${
                                  isFocused ? 'bg-[#EAF5F0]/45' : 'bg-white hover:bg-[#FAF8F5]'
                                }`}
                              >
                                <div className="flex items-start gap-3.5">
                                  {/* Accurate Category/Verified Photo Thumbnail (NEVER city context fallback) */}
                                  <LocationImage
                                    query={{
                                      name: act.name,
                                      city: trip.destination.name,
                                      country: trip.destination.country,
                                      latitude: act.coordinates?.latitude,
                                      longitude: act.coordinates?.longitude,
                                      category: act.category,
                                      allowDestinationContext: false,
                                    }}
                                    aspectClassName="w-16 h-16 sm:w-20 sm:h-20"
                                    className="rounded-xl shrink-0"
                                    fallbackMode="category_art"
                                    showContextualBadge={false}
                                    showAttribution={false}
                                  />

                                  <div className="min-w-0 flex-1 space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {act.startTime && (
                                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C43] tabular-nums">
                                            <Clock className="w-3 h-3" />
                                            {act.startTime}
                                            {act.endTime ? `–${act.endTime}` : ''}
                                          </span>
                                        )}
                                        <Badge variant="outline" className="text-[10px] capitalize">
                                          {act.category.replace(/_/g, ' ')}
                                        </Badge>
                                        {isFromInspiration && (
                                          <Badge variant="terracotta" className="text-[10px]">
                                            From your inspiration
                                          </Badge>
                                        )}
                                        {act.isUserApproved && (
                                          <Badge variant="success" className="text-[10px]">
                                            Pinned
                                          </Badge>
                                        )}
                                      </div>

                                      {act.estimatedCost && (
                                        <span className="text-xs font-semibold text-[#16181D] tabular-nums">
                                          {formatMoney(act.estimatedCost)}
                                        </span>
                                      )}
                                    </div>

                                    <h4 className="font-display text-base font-semibold text-[#16181D] leading-snug">
                                      {act.name}
                                    </h4>

                                    {act.locationName && (
                                      <div className="text-xs text-[#5C616B] flex items-center gap-1">
                                        <MapPin className="w-3 h-3 text-[#0F5C43] shrink-0" />
                                        <span className="truncate">{act.locationName}</span>
                                      </div>
                                    )}

                                    {act.description && (
                                      <p className="text-xs text-[#5C616B] line-clamp-2 leading-relaxed">
                                        {act.description}
                                      </p>
                                    )}

                                    {/* Row Controls */}
                                    <div
                                      className="pt-1 flex flex-wrap items-center gap-1.5"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleToggleLockActivity(day.id, act)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]"
                                      >
                                        {act.isUserApproved ? (
                                          <>
                                            <Lock className="w-3 h-3 text-[#0F5C43]" />
                                            Unpin
                                          </>
                                        ) : (
                                          <>
                                            <Unlock className="w-3 h-3" />
                                            Pin
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditActivity(day.id, act)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        Edit
                                      </button>

                                      {idx > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleReorderActivity(day, sortedActivities, idx, 'up')
                                          }
                                          aria-label={`Move ${act.name} earlier`}
                                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-medium text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]"
                                        >
                                          <ArrowUp className="w-3 h-3" />
                                          Earlier
                                        </button>
                                      )}

                                      {idx < sortedActivities.length - 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleReorderActivity(day, sortedActivities, idx, 'down')
                                          }
                                          aria-label={`Move ${act.name} later`}
                                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md text-[11px] font-medium text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]"
                                        >
                                          <ArrowDown className="w-3 h-3" />
                                          Later
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => handleDeleteActivity(day.id, act.id)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#7A7E87] hover:bg-[#FDF4F4] hover:text-[#C93B3B] ml-auto"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        Remove
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Right 5 Cols: Sticky Route Map (Desktop) */}
              <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-24">
                <TripMapPanel
                  destinationName={trip.destination.name}
                  destinationCoordinates={trip.destination.coordinates}
                  days={days}
                  selectedDayId={selectedMapDayId}
                  onSelectDayId={setSelectedMapDayId}
                  focusedActivityId={focusedActivityId}
                  onFocusActivity={(act) => setFocusedActivityId(act.id)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INSPIRATION */}
      {activeTab === 'inspiration' && (
        <InspirationPanel
          tripId={trip.id}
          cityHint={trip.destination.name}
          tripDaysCount={Math.max(days.length, dayDuration)}
          onTripUpdated={loadTripWorkspace}
          onJumpToItinerary={() => setActiveTab('itinerary')}
        />
      )}

      {/* TAB 4: LOGISTICS & BUDGET */}
      {activeTab === 'logistics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Budget Breakdown */}
          <div className="lg:col-span-7 space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <DollarSign className="w-5 h-5 text-[#0F5C43]" />
                      Trip Budget Breakdown
                    </CardTitle>
                    <CardDescription>
                      Deterministic category estimates derived from your stops and target limit.
                    </CardDescription>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={openEditTripModal}>
                    Adjust Target
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                {budget ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                        <div className="text-[11px] uppercase tracking-wider text-[#7A7E87]">
                          Target Budget
                        </div>
                        <div className="font-display text-xl font-semibold text-[#16181D] mt-1 tabular-nums">
                          {formatMoney(budget.totalBudget)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                        <div className="text-[11px] uppercase tracking-wider text-[#7A7E87]">
                          Estimated Cost
                        </div>
                        <div className="font-display text-xl font-semibold text-[#0F5C43] mt-1 tabular-nums">
                          {formatMoney(budget.totalEstimatedCost)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3.5">
                        <div className="text-[11px] uppercase tracking-wider text-[#7A7E87]">
                          Remaining Buffer
                        </div>
                        <div className="font-display text-xl font-semibold text-[#16181D] mt-1 tabular-nums">
                          {formatMoney(budget.remainingEstimatedBudget)}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3.5">
                      {budget.categories.map((cat) => {
                        const pct =
                          cat.allocated.amount > 0
                            ? Math.min(100, Math.round((cat.estimatedSpent.amount / cat.allocated.amount) * 100))
                            : 0;
                        return (
                          <div key={cat.category} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold capitalize text-[#16181D]">
                                {cat.category}
                              </span>
                              <div className="flex items-center gap-2 tabular-nums">
                                <span className="text-[#5C616B]">
                                  {formatMoney(cat.estimatedSpent)} / {formatMoney(cat.allocated)}
                                </span>
                                <Badge
                                  variant={
                                    cat.status === 'exceeded'
                                      ? 'destructive'
                                      : cat.status === 'warning'
                                      ? 'terracotta'
                                      : 'success'
                                  }
                                  className="text-[10px] capitalize"
                                >
                                  {cat.status.replace(/_/g, ' ')}
                                </Badge>
                              </div>
                            </div>
                            <div className="h-2 rounded-full bg-[#F3EFE9] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  cat.status === 'exceeded'
                                    ? 'bg-[#C93B3B]'
                                    : cat.status === 'warning'
                                    ? 'bg-[#C86D3B]'
                                    : 'bg-[#0F5C43]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#5C616B]">
                    Generate a plan or add priced stops to calculate your category budget breakdown.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Preferences Summary */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Trip Style &amp; Preferences</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {tripInterests.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#5C616B]">Interests</span>
                    <div className="flex flex-wrap gap-1.5">
                      {tripInterests.map((tag) => (
                        <Badge key={tag} variant="success">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {tripTransportPrefs.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#5C616B]">Getting Around</span>
                    <div className="flex flex-wrap gap-1.5">
                      {tripTransportPrefs.map((tag) => (
                        <Badge key={tag} variant="secondary">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {tripStayPrefs.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[#5C616B]">Accommodation Style</span>
                    <div className="flex flex-wrap gap-1.5">
                      {tripStayPrefs.map((tag) => (
                        <Badge key={tag} variant="outline">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Weather + Interactive Packing Checklist */}
          <div className="lg:col-span-5 space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CloudSun className="w-5 h-5 text-[#C86D3B]" />
                    Weather Forecast
                  </CardTitle>
                  {weather.some((w) => w.is_estimate) ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Seasonal norm
                    </Badge>
                  ) : weather.length > 0 ? (
                    <Badge variant="success" className="text-[10px]">
                      Live Open-Meteo
                    </Badge>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {weather.length === 0 ? (
                  <p className="text-xs text-[#5C616B]">
                    Forecast windows populate closer to departure dates or inside generated days.
                  </p>
                ) : (
                  weather.slice(0, 7).map((w) => (
                    <div
                      key={w.forecast_date}
                      className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#16181D]">{w.forecast_date}</div>
                        <div className="text-[#5C616B]">{w.weather_condition}</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-semibold text-[#16181D]">
                          {Math.round(w.temp_max_celsius)}° / {Math.round(w.temp_min_celsius)}°C
                        </div>
                        <div className="text-[11px] text-[#5C616B]">
                          Rain {w.precipitation_probability}% · UV {w.uv_index}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Briefcase className="w-5 h-5 text-[#0F5C43]" />
                  Packing Checklist
                </CardTitle>
                <CardDescription>
                  Tailored to local weather &amp; your itinerary. Saved automatically on this device.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleAddCustomPackingItem} className="flex items-center gap-2">
                  <Input
                    value={newPackingInput}
                    onChange={(e) => setNewPackingInput(e.target.value)}
                    placeholder="Add personal item..."
                    className="h-9 text-xs flex-1"
                  />
                  <Button type="submit" size="sm" variant="outline" className="h-9">
                    Add
                  </Button>
                </form>

                {combinedPackingItems.length === 0 ? (
                  <p className="text-xs text-[#5C616B] py-2">
                    Generate your plan or add personal essentials above to start checking items off.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0ECE5] rounded-xl border border-[#E8E4DD] overflow-hidden">
                    {combinedPackingItems.map((item) => {
                      const done = Boolean(checkedPacking[item]);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handleTogglePackingItem(item)}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-xs bg-white hover:bg-[#FAF8F5] transition-colors"
                        >
                          <span
                            className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                              done
                                ? 'bg-[#0F5C43] border-[#0F5C43] text-white'
                                : 'border-[#CFC7BA] bg-white'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </span>
                          <span className={done ? 'line-through text-[#8B8E94]' : 'text-[#16181D]'}>
                            {item}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Mobile Map Drawer */}
      <SlideOverDrawer
        open={mobileMapOpen}
        onClose={() => setMobileMapOpen(false)}
        title={`${trip.destination.name} Route Map`}
        description="Tap any stop to inspect coordinates and leg distances."
      >
        <TripMapPanel
          destinationName={trip.destination.name}
          destinationCoordinates={trip.destination.coordinates}
          days={days}
          selectedDayId={selectedMapDayId}
          onSelectDayId={setSelectedMapDayId}
          focusedActivityId={focusedActivityId}
          onFocusActivity={(act) => setFocusedActivityId(act.id)}
        />
      </SlideOverDrawer>

      {/* Edit Trip Modal */}
      <ModalDialog
        open={editTripOpen}
        onClose={() => {
          if (!savingTripEdit) setEditTripOpen(false);
        }}
        title="Edit Trip Details"
        description="Update dates, party size, title, or target budget."
      >
        <form onSubmit={handleSaveTripEdit} className="space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#5C616B]">Trip Title</span>
            <Input
              value={tripEditTitle}
              onChange={(e) => setTripEditTitle(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">Start Date</span>
              <Input
                type="date"
                value={tripEditStartDate}
                onChange={(e) => setTripEditStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">End Date</span>
              <Input
                type="date"
                value={tripEditEndDate}
                onChange={(e) => setTripEditEndDate(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">Travelers</span>
              <Input
                type="number"
                min={1}
                value={tripEditPartySize}
                onChange={(e) => setTripEditPartySize(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">
                Target Budget ({trip.totalBudget?.currency || 'USD'})
              </span>
              <Input
                type="number"
                min={0}
                step="50"
                value={tripEditBudget}
                onChange={(e) => setTripEditBudget(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#5C616B]">Notes</span>
            <Textarea
              rows={2}
              value={tripEditDescription}
              onChange={(e) => setTripEditDescription(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditTripOpen(false)}
              disabled={savingTripEdit}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingTripEdit}>
              {savingTripEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit Activity Modal */}
      <ModalDialog
        open={Boolean(editingActivityTarget)}
        onClose={() => {
          if (!savingActivityEdit) setEditingActivityTarget(null);
        }}
        title="Edit Stop"
        description="Refine timing, category, notes, or estimated cost."
      >
        <form onSubmit={handleSaveActivityEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">Stop Name</span>
              <Input
                value={editActDraft.name}
                onChange={(e) => setEditActDraft((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">Category</span>
              <Select
                value={editActDraft.category}
                onChange={(e) => setEditActDraft((p) => ({ ...p, category: e.target.value }))}
              >
                {ACTIVITY_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#5C616B]">Location / Address</span>
            <Input
              value={editActDraft.locationName}
              onChange={(e) => setEditActDraft((p) => ({ ...p, locationName: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">Start</span>
              <Input
                type="time"
                value={editActDraft.startTime}
                onChange={(e) => setEditActDraft((p) => ({ ...p, startTime: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">End</span>
              <Input
                type="time"
                value={editActDraft.endTime}
                onChange={(e) => setEditActDraft((p) => ({ ...p, endTime: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-semibold text-[#5C616B]">Estimated Cost</span>
              <Input
                type="number"
                min={0}
                step="1"
                value={editActDraft.estimatedAmount}
                onChange={(e) =>
                  setEditActDraft((p) => ({ ...p, estimatedAmount: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#5C616B]">Notes</span>
            <Textarea
              rows={2}
              value={editActDraft.description}
              onChange={(e) => setEditActDraft((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingActivityTarget(null)}
              disabled={savingActivityEdit}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingActivityEdit}>
              {savingActivityEdit ? 'Saving...' : 'Save Stop'}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
