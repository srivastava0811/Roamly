'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AgentEvent, Trip, User as RoamlyUser } from '@roamly/shared-types';
import { apiClient } from '@/lib/api';
import { CURATED_DESTINATIONS, CuratedDestinationOption } from '@/lib/images';
import { InspirationPanel } from '@/components/inspiration/inspiration-panel';
import {
  PlanningProgress,
  runTripPlanWithProgress,
} from '@/components/planning/planning-progress';
import { LocationImage } from '@/components/ui/location-image';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import {
  ArrowLeft,
  ArrowRight,
  Bus,
  Calendar,
  Car,
  Check,
  Compass,
  Plane,
  PlaneTakeoff,
  Search,
  Sparkles,
  Train,
} from 'lucide-react';

type ArrivalTravelMode = 'flight' | 'drive' | 'train' | 'bus' | 'auto';

const ARRIVAL_TRAVEL_MODES: {
  id: ArrivalTravelMode;
  label: string;
  desc: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'flight', label: 'Flying', desc: 'Round-trip flights', Icon: Plane },
  { id: 'drive', label: 'Driving', desc: 'Road trip route & stops', Icon: Car },
  { id: 'train', label: 'Train / Rail', desc: 'High-speed or regional rail', Icon: Train },
  { id: 'bus', label: 'Bus / Coach', desc: 'Intercity express coach', Icon: Bus },
  { id: 'auto', label: 'Flexible', desc: 'Let Roamly suggest best fit', Icon: Compass },
];

interface CreateTripWizardProps {
  userProfile?: RoamlyUser | null;
  initialCity?: string;
  initialCountry?: string;
  initialDays?: number;
  initialBudgetUsd?: number;
  onTripCreated?: (trip: Trip) => void;
  onCancel?: () => void;
}

interface OriginHubOption {
  city: string;
  country: string;
  label: string;
}

const ORIGIN_HUB_OPTIONS: OriginHubOption[] = [
  { city: 'New York', country: 'United States', label: 'New York' },
  { city: 'San Francisco', country: 'United States', label: 'San Francisco' },
  { city: 'Chicago', country: 'United States', label: 'Chicago' },
  { city: 'Los Angeles', country: 'United States', label: 'Los Angeles' },
  { city: 'Toronto', country: 'Canada', label: 'Toronto' },
  { city: 'London', country: 'United Kingdom', label: 'London' },
  { city: 'Singapore', country: 'Singapore', label: 'Singapore' },
  { city: 'Sydney', country: 'Australia', label: 'Sydney' },
];

const DURATION_OPTIONS = [
  { days: 3, label: '3 Days', desc: 'Weekend Escape' },
  { days: 5, label: '5 Days', desc: 'Classic Explorer' },
  { days: 7, label: '7 Days', desc: 'One Week Journey' },
  { days: 10, label: '10 Days', desc: 'Grand Immersive Trip' },
];

function formatDateStr(d: Date): string {
  return d.toISOString().split('T')[0];
}

const SEASON_OPTIONS = [
  {
    id: 'next_month',
    label: 'Next Month',
    computeDates: (days: number) => {
      const start = new Date();
      start.setMonth(start.getMonth() + 1);
      start.setDate(10);
      const end = new Date(start);
      end.setDate(start.getDate() + (days - 1));
      return { start: formatDateStr(start), end: formatDateStr(end) };
    },
  },
  {
    id: 'spring',
    label: 'Spring Break (April)',
    computeDates: (days: number) => {
      const year = new Date().getFullYear() + (new Date().getMonth() > 3 ? 1 : 0);
      const start = new Date(year, 3, 12);
      const end = new Date(start);
      end.setDate(start.getDate() + (days - 1));
      return { start: formatDateStr(start), end: formatDateStr(end) };
    },
  },
  {
    id: 'summer',
    label: 'Summer Vacation (July)',
    computeDates: (days: number) => {
      const year = new Date().getFullYear() + (new Date().getMonth() > 6 ? 1 : 0);
      const start = new Date(year, 6, 15);
      const end = new Date(start);
      end.setDate(start.getDate() + (days - 1));
      return { start: formatDateStr(start), end: formatDateStr(end) };
    },
  },
  {
    id: 'autumn',
    label: 'Autumn Colors (October)',
    computeDates: (days: number) => {
      const year = new Date().getFullYear() + (new Date().getMonth() > 9 ? 1 : 0);
      const start = new Date(year, 9, 14);
      const end = new Date(start);
      end.setDate(start.getDate() + (days - 1));
      return { start: formatDateStr(start), end: formatDateStr(end) };
    },
  },
];

const PARTY_OPTIONS = [
  { size: 1, label: 'Solo Adventurer', desc: '1 Traveler', defaultChildrenCount: 0 },
  { size: 2, label: 'Duo / Couple', desc: '2 Travelers', defaultChildrenCount: 0 },
  { size: 3, label: 'Small Group', desc: '3–4 Friends', defaultChildrenCount: 0 },
  { size: 4, label: 'Family Trip', desc: 'Parents & Kids', defaultChildrenCount: 2 },
];

const CHILD_AGE_PRESETS = [
  { label: 'Infant (1)', age: 1 },
  { label: 'Toddler (3)', age: 3 },
  { label: 'Kid (7)', age: 7 },
  { label: 'Pre-Teen (11)', age: 11 },
  { label: 'Teen (15)', age: 15 },
];

const BUDGET_OPTIONS = [
  { id: 'smart', label: 'Budget Smart', amountUSD: 1400, desc: 'Hostels & smart value stays' },
  { id: 'balanced', label: 'Balanced Comfort', amountUSD: 2600, desc: 'Boutique hotels & dining' },
  { id: 'premium', label: 'Premium Explorer', amountUSD: 4500, desc: 'Top locations & excursions' },
  { id: 'luxury', label: 'Luxury Escape', amountUSD: 7500, desc: 'Luxury stays & private tours' },
];

const FOCUS_TAG_OPTIONS = [
  'Historic Landmarks',
  'Street Food & Local Dining',
  'Museums & Art',
  'Nature & Scenic Walks',
  'Neighborhood Markets',
  'Relaxed Cafes',
];

const TRANSPORT_PREF_OPTIONS = [
  'Direct Flights',
  'High-Speed Rail / Train',
  'Public Transit (Metro/Bus)',
  'Walking',
  'Rental Car / Rideshare',
];

const STAY_PREF_OPTIONS = [
  'Boutique Hotel',
  'Urban Apartment / Loft',
  'Eco-Resort',
  'Guesthouse / Ryokan',
  'Budget Hostel',
];

function toggleTag(list: string[], tag: string): string[] {
  return list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag];
}

const STEP_TITLES = [
  'Origin & Destination',
  'Dates & Duration',
  'Travelers & Budget',
  'Video & Photo Inspiration',
  'Review & Craft Plan',
];

export function CreateTripWizard({
  userProfile,
  initialCity,
  initialCountry,
  initialDays,
  initialBudgetUsd,
  onTripCreated,
  onCancel,
}: CreateTripWizardProps) {
  const router = useRouter();

  const matchedCurated = initialCity
    ? CURATED_DESTINATIONS.find(
        (d) => d.city.toLowerCase() === initialCity.trim().toLowerCase(),
      )
    : undefined;

  const closestBudget =
    typeof initialBudgetUsd === 'number' && !Number.isNaN(initialBudgetUsd) && initialBudgetUsd > 0
      ? BUDGET_OPTIONS.reduce((best, candidate) =>
          Math.abs(candidate.amountUSD - initialBudgetUsd) <
          Math.abs(best.amountUSD - initialBudgetUsd)
            ? candidate
            : best,
        )
      : BUDGET_OPTIONS[1];

  const [step, setStep] = useState<number>(1);

  const [selectedOrigin, setSelectedOrigin] = useState<OriginHubOption | null>(null);
  const [isCustomOrigin, setIsCustomOrigin] = useState(false);
  const [customOriginCity, setCustomOriginCity] = useState('');
  const [customOriginCountry, setCustomOriginCountry] = useState('');

  const [selectedDestination, setSelectedDestination] = useState<CuratedDestinationOption>(
    matchedCurated || CURATED_DESTINATIONS[0],
  );
  const [isCustomCity, setIsCustomCity] = useState(Boolean(initialCity && !matchedCurated));
  const [customCity, setCustomCity] = useState(initialCity && !matchedCurated ? initialCity : '');
  const [customCountry, setCustomCountry] = useState(
    initialCountry && !matchedCurated ? initialCountry : '',
  );

  const [selectedDuration, setSelectedDuration] = useState<number>(
    initialDays && initialDays >= 1 ? Math.min(initialDays, 30) : matchedCurated?.suggestedDays || 5,
  );
  const [selectedTiming, setSelectedTiming] = useState<string>('next_month');
  const [useExactDates, setUseExactDates] = useState<boolean>(false);
  const [exactStartDate, setExactStartDate] = useState<string>('');
  const [exactEndDate, setExactEndDate] = useState<string>('');

  const [selectedParty, setSelectedParty] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [childrenAges, setChildrenAges] = useState<number[]>([]);
  const [selectedBudget, setSelectedBudget] = useState(closestBudget);
  const [currency, setCurrency] = useState<string>(userProfile?.preferredCurrency || 'USD');
  const [arrivalTravelMode, setArrivalTravelMode] = useState<ArrivalTravelMode>('flight');

  const [selectedFocusTags, setSelectedFocusTags] = useState<string[]>(
    userProfile?.preferences?.interests?.slice(0, 3) || [
      'Historic Landmarks',
      'Street Food & Local Dining',
    ],
  );
  const [selectedTransportPrefs, setSelectedTransportPrefs] = useState<string[]>(
    userProfile?.preferences?.transportationPreferences || ['Public Transit (Metro/Bus)', 'Walking'],
  );
  const [selectedStayPrefs, setSelectedStayPrefs] = useState<string[]>(
    userProfile?.preferences?.accommodationPreferences || ['Boutique Hotel'],
  );

  // Scoped strictly to THIS wizard session so new trips never inherit old inspiration sources
  const [wizardSourceIds, setWizardSourceIds] = useState<string[]>([]);
  const [approvedFindingIds, setApprovedFindingIds] = useState<string[]>([]);
  const [approvedFindingNames, setApprovedFindingNames] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [planningEvents, setPlanningEvents] = useState<AgentEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const timingPreset = SEASON_OPTIONS.find((s) => s.id === selectedTiming) || SEASON_OPTIONS[0];
  const computedDates = timingPreset.computeDates(selectedDuration);
  const resolvedStartDate = useExactDates && exactStartDate ? exactStartDate : computedDates.start;
  const resolvedEndDate = useExactDates && exactEndDate ? exactEndDate : computedDates.end;

  const currentCity = isCustomCity && customCity.trim() ? customCity.trim() : selectedDestination.city;
  const currentCountry =
    isCustomCity && customCountry.trim() ? customCountry.trim() : selectedDestination.country;

  const resolvedOriginCity = isCustomOrigin
    ? customOriginCity.trim() || undefined
    : selectedOrigin?.city;
  const resolvedOriginCountry = isCustomOrigin
    ? customOriginCountry.trim() || undefined
    : selectedOrigin?.country;

  const handleSelectCurated = (dest: CuratedDestinationOption) => {
    setSelectedDestination(dest);
    setIsCustomCity(false);
    setSelectedDuration(dest.suggestedDays);
  };

  const handleSelectParty = (party: (typeof PARTY_OPTIONS)[number]) => {
    setSelectedParty(party.size);
    if (party.defaultChildrenCount > 0) {
      setChildrenCount(party.defaultChildrenCount);
      setChildrenAges(
        Array.from({ length: party.defaultChildrenCount }, (_, idx) => (idx === 0 ? 7 : 10)),
      );
    } else if (party.size === 1) {
      setChildrenCount(0);
      setChildrenAges([]);
    }
  };

  const handleSetChildrenCount = (count: number) => {
    setChildrenCount(count);
    if (count > 0 && selectedParty <= count) {
      setSelectedParty(Math.max(2, count + 1));
    }
    setChildrenAges((prev) => {
      if (count === 0) return [];
      const next = prev.slice(0, count);
      while (next.length < count) next.push(7);
      return next;
    });
  };

  const handleSetChildAge = (index: number, age: number) => {
    setChildrenAges((prev) => prev.map((existing, idx) => (idx === index ? age : existing)));
  };

  const handleCreateTrip = async () => {
    setSubmitting(true);
    setPlanningEvents([]);
    setError(null);

    const tripTitle = `${selectedDuration} Days in ${currentCity} — ${
      selectedFocusTags[0] || 'Discovery'
    }`;
    const tripDescription = `Curated adventure in ${currentCity}, ${currentCountry}. Focus: ${selectedFocusTags.join(
      ', ',
    )}. Target budget: ${currency} ${selectedBudget.amountUSD}.`;

    try {
      const res = await apiClient.createTrip({
        title: tripTitle,
        description: tripDescription,
        destination_city: currentCity,
        destination_country: currentCountry,
        origin_city: resolvedOriginCity,
        origin_country: resolvedOriginCountry,
        start_date: resolvedStartDate,
        end_date: resolvedEndDate,
        party_size: selectedParty,
        children_count: childrenCount,
        children_ages: childrenAges,
        flexible_dates: useExactDates
          ? { is_flexible: false, duration_days: selectedDuration }
          : { is_flexible: true, season: selectedTiming, duration_days: selectedDuration },
        trip_preferences: {
          interests: selectedFocusTags,
          transportation_preferences: selectedTransportPrefs,
          accommodation_preferences: selectedStayPrefs,
          pace: userProfile?.preferences?.travelPace || 'balanced',
          arrival_travel_mode: arrivalTravelMode,
        },
        currency,
        total_budget: selectedBudget.amountUSD,
      });

      if (approvedFindingIds.length > 0) {
        await Promise.all(
          approvedFindingIds.map((findingId) =>
            apiClient.updateInspirationFindingStatus(findingId, 'approved', res.data.id),
          ),
        );
      }

      try {
        await runTripPlanWithProgress(res.data.id, {
          onEvent: (ev) => {
            setPlanningEvents((prev) => [...prev, ev]);
          },
        });
      } catch {
        // Trip and approved inspirations are persisted; continue to workspace cleanly
      }

      if (onTripCreated) {
        onTripCreated(res.data);
      } else {
        router.push(`/trips/${res.data.id}`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create trip');
      setSubmitting(false);
    }
  };

  return (
    <Card className="overflow-hidden border-[#E8E4DD] shadow-sm">
      {/* Warm Progress Header */}
      <div className="border-b border-[#E8E4DD] bg-[#FAF8F5] px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5C43]">
            Step {step} of 5
          </div>
          <h2 className="font-display text-lg font-semibold text-[#16181D]">
            {STEP_TITLES[step - 1]}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((num) => (
            <button
              key={num}
              type="button"
              disabled={submitting}
              onClick={() => {
                if (num <= step) setStep(num);
              }}
              aria-label={`Step ${num}`}
              className={`h-2 rounded-full transition-all ${
                num === step
                  ? 'w-8 bg-[#0F5C43]'
                  : num < step
                  ? 'w-4 bg-[#86DFBF] cursor-pointer'
                  : 'w-4 bg-[#E2DDD5]'
              }`}
            />
          ))}
        </div>
      </div>

      <CardContent className="p-6 sm:p-8 space-y-6">
        {/* Live SSE Progress view when launching */}
        {submitting && (
          <PlanningProgress
            destinationName={currentCity}
            isRunning={submitting}
            events={planningEvents}
            error={error}
            onRetry={handleCreateTrip}
          />
        )}

        {!submitting && (
          <>
            {/* STEP 1: Origin & Destination */}
            {step === 1 && (
              <div className="space-y-7">
                {/* Departure Hub */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
                      <PlaneTakeoff className="w-4 h-4 text-[#0F5C43]" />
                      Where are you departing from? (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomOrigin((prev) => !prev);
                        setSelectedOrigin(null);
                      }}
                      className="text-xs font-medium text-[#0F5C43] hover:underline"
                    >
                      {isCustomOrigin ? 'Pick from major hubs' : 'Enter another city'}
                    </button>
                  </div>

                  {!isCustomOrigin ? (
                    <div className="flex flex-wrap gap-2">
                      {ORIGIN_HUB_OPTIONS.map((hub) => {
                        const active = selectedOrigin?.city === hub.city;
                        return (
                          <button
                            key={hub.city}
                            type="button"
                            onClick={() => setSelectedOrigin(active ? null : hub)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                              active
                                ? 'bg-[#0F5C43] text-white border-[#0F5C43]'
                                : 'bg-white text-[#363A43] border-[#DDD7CE] hover:bg-[#F3EFE9]'
                            }`}
                          >
                            {hub.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        value={customOriginCity}
                        onChange={(e) => setCustomOriginCity(e.target.value)}
                        placeholder="Origin city (e.g. Boston)"
                      />
                      <Input
                        value={customOriginCountry}
                        onChange={(e) => setCustomOriginCountry(e.target.value)}
                        placeholder="Origin country (e.g. United States)"
                      />
                    </div>
                  )}
                </div>

                {/* Initial Arrival Travel Mode */}
                <div className="space-y-2.5">
                  <label className="text-sm font-semibold text-[#16181D]">
                    How are you getting there?
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {ARRIVAL_TRAVEL_MODES.map((opt) => {
                      const ModeIcon = opt.Icon;
                      const active = arrivalTravelMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setArrivalTravelMode(opt.id)}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                              : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                          }`}
                        >
                          <ModeIcon
                            className={`w-4 h-4 mb-1.5 ${
                              active ? 'text-[#0F5C43]' : 'text-[#5C616B]'
                            }`}
                          />
                          <div className="text-xs font-semibold text-[#16181D]">{opt.label}</div>
                          <div className="text-[11px] text-[#5C616B] mt-0.5 leading-tight">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {arrivalTravelMode === 'drive' && !resolvedOriginCity && (
                    <p className="text-xs text-[#8F421F] bg-[#FFF9F2] border border-[#F3D8B8] rounded-xl px-3.5 py-2">
                      Select or enter your departure city above so Roamly can map your driving route.
                    </p>
                  )}
                </div>

                {/* Destination Picker */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-[#16181D]">
                      Choose your destination
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCustomCity((prev) => !prev)}
                      className="text-xs font-medium text-[#0F5C43] hover:underline inline-flex items-center gap-1"
                    >
                      <Search className="w-3.5 h-3.5" />
                      {isCustomCity ? 'Browse featured destinations' : 'Type any city'}
                    </button>
                  </div>

                  {isCustomCity ? (
                    <div className="rounded-2xl border border-[#E8E4DD] bg-[#FAF8F5] p-5 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <span className="text-xs font-medium text-[#5C616B]">City *</span>
                          <Input
                            value={customCity}
                            onChange={(e) => setCustomCity(e.target.value)}
                            placeholder="e.g. Oaxaca, Dubrovnik, Seoul..."
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-xs font-medium text-[#5C616B]">Country *</span>
                          <Input
                            value={customCountry}
                            onChange={(e) => setCustomCountry(e.target.value)}
                            placeholder="e.g. Mexico, Croatia, South Korea..."
                          />
                        </div>
                      </div>
                      {customCity.trim() && (
                        <LocationImage
                          query={{
                            name: customCity.trim(),
                            city: customCity.trim(),
                            country: customCountry.trim() || undefined,
                            allowDestinationContext: true,
                          }}
                          aspectClassName="h-44"
                          className="rounded-xl border border-[#E8E4DD]"
                          showContextualBadge={false}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {CURATED_DESTINATIONS.map((dest) => {
                        const selected = selectedDestination.city === dest.city && !isCustomCity;
                        return (
                          <button
                            key={dest.city}
                            type="button"
                            onClick={() => handleSelectCurated(dest)}
                            className={`text-left rounded-2xl overflow-hidden border transition-all ${
                              selected
                                ? 'border-[#0F5C43] ring-2 ring-[#0F5C43]/25 shadow-sm bg-[#EAF5F0]/35'
                                : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                            }`}
                          >
                            <div className="relative">
                              <LocationImage
                                query={{
                                  name: dest.city,
                                  city: dest.city,
                                  country: dest.country,
                                  knownImageUrl: dest.image?.url,
                                  knownAttribution: dest.image?.credit,
                                  isDestinationLevel: true,
                                  allowDestinationContext: true,
                                }}
                                aspectClassName="aspect-[16/10]"
                                showAttribution={false}
                                showContextualBadge={false}
                              >
                                {selected && (
                                  <span className="absolute top-2.5 right-2.5 h-7 w-7 rounded-full bg-[#0F5C43] text-white flex items-center justify-center shadow">
                                    <Check className="w-4 h-4" />
                                  </span>
                                )}
                              </LocationImage>
                            </div>
                            <div className="p-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-base font-semibold text-[#16181D]">
                                  {dest.city}
                                </span>
                                <span className="text-[11px] font-medium text-[#5C616B]">
                                  {dest.suggestedDays}d
                                </span>
                              </div>
                              <div className="text-xs text-[#0F5C43] font-medium">{dest.country}</div>
                              <p className="text-xs text-[#5C616B] line-clamp-2">{dest.vibe}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: Dates & Duration */}
            {step === 2 && (
              <div className="space-y-7">
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#0F5C43]" />
                    How long is your trip to {currentCity}?
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {DURATION_OPTIONS.map((opt) => {
                      const active = selectedDuration === opt.days;
                      return (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => setSelectedDuration(opt.days)}
                          className={`rounded-2xl border p-4 text-left transition-all ${
                            active
                              ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                              : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                          }`}
                        >
                          <div className="font-display text-lg font-semibold">{opt.label}</div>
                          <div className="text-xs text-[#5C616B] mt-0.5">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-[#16181D]">
                      When are you hoping to go?
                    </label>
                    <button
                      type="button"
                      onClick={() => setUseExactDates((prev) => !prev)}
                      className="text-xs font-medium text-[#0F5C43] hover:underline"
                    >
                      {useExactDates ? 'Use flexible window' : 'Enter exact calendar dates'}
                    </button>
                  </div>

                  {!useExactDates ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {SEASON_OPTIONS.map((opt) => {
                        const active = selectedTiming === opt.id;
                        const dates = opt.computeDates(selectedDuration);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedTiming(opt.id)}
                            className={`rounded-2xl border p-4 text-left transition-all ${
                              active
                                ? 'border-[#0F5C43] bg-[#EAF5F0]'
                                : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                            }`}
                          >
                            <div className="text-sm font-semibold text-[#16181D]">{opt.label}</div>
                            <div className="text-xs text-[#5C616B] mt-0.5">
                              {dates.start} to {dates.end}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-[#E8E4DD] bg-[#FAF8F5] p-4">
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-[#5C616B]">Departure Date</span>
                        <Input
                          type="date"
                          value={exactStartDate || computedDates.start}
                          onChange={(e) => setExactStartDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-[#5C616B]">Return Date</span>
                        <Input
                          type="date"
                          value={exactEndDate || computedDates.end}
                          onChange={(e) => setExactEndDate(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 3: Travelers & Budget */}
            {step === 3 && (
              <div className="space-y-7">
                <div className="space-y-3">
                  <label className="text-sm font-semibold text-[#16181D]">Who is traveling?</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {PARTY_OPTIONS.map((opt) => {
                      const active = selectedParty === opt.size;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => handleSelectParty(opt)}
                          className={`rounded-2xl border p-4 text-left transition-all ${
                            active
                              ? 'border-[#0F5C43] bg-[#EAF5F0]'
                              : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                          }`}
                        >
                          <div className="text-sm font-semibold text-[#16181D]">{opt.label}</div>
                          <div className="text-xs text-[#5C616B] mt-0.5">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Children selector */}
                  <div className="rounded-2xl border border-[#E8E4DD] bg-[#FAF8F5] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#16181D]">
                        Children in your group
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2, 3].map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => handleSetChildrenCount(count)}
                            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                              childrenCount === count
                                ? 'bg-[#0F5C43] text-white'
                                : 'bg-white text-[#5C616B] border border-[#DDD7CE]'
                            }`}
                          >
                            {count === 0 ? 'None' : count}
                          </button>
                        ))}
                      </div>
                    </div>

                    {childrenCount > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                        {Array.from({ length: childrenCount }, (_, idx) => (
                          <div key={idx} className="space-y-1">
                            <span className="text-[11px] font-medium text-[#5C616B]">
                              Child {idx + 1} age group
                            </span>
                            <Select
                              value={String(childrenAges[idx] ?? 7)}
                              onChange={(e) => handleSetChildAge(idx, Number(e.target.value))}
                              className="h-9 text-xs"
                            >
                              {CHILD_AGE_PRESETS.map((preset) => (
                                <option key={preset.age} value={String(preset.age)}>
                                  {preset.label}
                                </option>
                              ))}
                            </Select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Budget Tier & Currency */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-sm font-semibold text-[#16181D]">
                      Target Trip Budget
                    </label>
                    <Select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      aria-label="Currency"
                      className="w-28 h-8 text-xs"
                    >
                      {['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'INR'].map((cur) => (
                        <option key={cur} value={cur}>
                          {cur}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {BUDGET_OPTIONS.map((opt) => {
                      const active = selectedBudget.id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedBudget(opt)}
                          className={`rounded-2xl border p-4 text-left transition-all ${
                            active
                              ? 'border-[#0F5C43] bg-[#EAF5F0]'
                              : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                          }`}
                        >
                          <div className="text-sm font-semibold text-[#16181D]">{opt.label}</div>
                          <div className="font-display text-lg font-semibold text-[#0F5C43] mt-0.5 tabular-nums">
                            {currency} {opt.amountUSD.toLocaleString()}
                          </div>
                          <div className="text-xs text-[#5C616B] mt-1">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Style Tags */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-[#16181D]">Trip Focus</span>
                    <div className="flex flex-wrap gap-2">
                      {FOCUS_TAG_OPTIONS.map((tag) => {
                        const active = selectedFocusTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setSelectedFocusTags((prev) => toggleTag(prev, tag))}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                              active
                                ? 'bg-[#0F5C43] text-white border-[#0F5C43]'
                                : 'bg-white text-[#5C616B] border-[#DDD7CE] hover:bg-[#F3EFE9]'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-[#16181D]">Getting Around</span>
                      <div className="flex flex-wrap gap-1.5">
                        {TRANSPORT_PREF_OPTIONS.map((tag) => {
                          const active = selectedTransportPrefs.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setSelectedTransportPrefs((prev) => toggleTag(prev, tag))
                              }
                              className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                                active
                                  ? 'bg-[#EAF5F0] text-[#0B4633] border-[#9CD4BD] font-medium'
                                  : 'bg-white text-[#5C616B] border-[#DDD7CE]'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-[#16181D]">Preferred Stays</span>
                      <div className="flex flex-wrap gap-1.5">
                        {STAY_PREF_OPTIONS.map((tag) => {
                          const active = selectedStayPrefs.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setSelectedStayPrefs((prev) => toggleTag(prev, tag))}
                              className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                                active
                                  ? 'bg-[#EAF5F0] text-[#0B4633] border-[#9CD4BD] font-medium'
                                  : 'bg-white text-[#5C616B] border-[#DDD7CE]'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: Fresh Inspiration Links */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FAF8F5] border border-[#E8E4DD] p-4 space-y-1">
                  <h3 className="text-sm font-semibold text-[#16181D]">
                    Found spots on YouTube or social media? (Optional)
                  </h3>
                  <p className="text-xs text-[#5C616B]">
                    Only links you paste during this session appear here. Any places you check will be woven into your {selectedDuration}-day {currentCity} itinerary alongside local dining and rest breaks.
                  </p>
                </div>

                <InspirationPanel
                  cityHint={currentCity}
                  compact
                  sessionSourceIds={wizardSourceIds}
                  onSessionSourceIdsChange={setWizardSourceIds}
                  onApprovedFindingIdsChange={(ids, names) => {
                    setApprovedFindingIds(ids);
                    setApprovedFindingNames(names);
                  }}
                />
              </div>
            )}

            {/* STEP 5: Review & Confirm */}
            {step === 5 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5">
                    <LocationImage
                      query={{
                        name: currentCity,
                        city: currentCity,
                        country: currentCountry,
                        knownImageUrl: !isCustomCity ? selectedDestination.image?.url : undefined,
                        knownAttribution: !isCustomCity ? selectedDestination.image?.credit : undefined,
                        isDestinationLevel: true,
                        allowDestinationContext: true,
                      }}
                      aspectClassName="aspect-[4/3]"
                      className="rounded-2xl border border-[#E8E4DD]"
                    />
                  </div>
                  <div className="md:col-span-7 space-y-4">
                    <div>
                      <Badge variant="success" className="mb-2">Ready to Craft</Badge>
                      <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#16181D]">
                        {selectedDuration} Days in {currentCity}
                      </h3>
                      <p className="text-sm text-[#5C616B] mt-1">
                        {currentCity}, {currentCountry} · {resolvedStartDate} to {resolvedEndDate}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                        <span className="text-[#7A7E87]">Travelers</span>
                        <div className="font-semibold text-[#16181D] mt-0.5">
                          {selectedParty} {selectedParty === 1 ? 'person' : 'people'}
                          {childrenCount > 0 ? ` (${childrenCount} kids)` : ''}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                        <span className="text-[#7A7E87]">Getting There</span>
                        <div className="font-semibold text-[#16181D] mt-0.5">
                          {ARRIVAL_TRAVEL_MODES.find((m) => m.id === arrivalTravelMode)?.label ||
                            'Flight'}
                          {resolvedOriginCity ? ` from ${resolvedOriginCity}` : ''}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DD] p-3">
                        <span className="text-[#7A7E87]">Target Budget</span>
                        <div className="font-semibold text-[#0F5C43] mt-0.5">
                          {currency} {selectedBudget.amountUSD.toLocaleString()} ({selectedBudget.label})
                        </div>
                      </div>
                    </div>

                    {approvedFindingNames.length > 0 && (
                      <div className="rounded-xl border border-[#C6E5D7] bg-[#EAF5F0] p-3 space-y-1.5">
                        <div className="text-xs font-semibold text-[#0B4633]">
                          Included Inspiration Spots ({approvedFindingNames.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {approvedFindingNames.map((name) => (
                            <Badge key={name} variant="outline" className="text-[11px] bg-white">
                              {name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-[#F2CACA] bg-[#FDF4F4] px-4 py-3 text-xs text-[#7A1E1E]">
                {error}
              </div>
            )}

            {/* Wizard Footer */}
            <div className="pt-4 border-t border-[#E8E4DD] flex items-center justify-between gap-3">
              <div>
                {step > 1 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
                    className="gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </Button>
                ) : onCancel ? (
                  <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancel
                  </Button>
                ) : (
                  <span />
                )}
              </div>

              <div className="flex items-center gap-2">
                {step < 5 ? (
                  <Button
                    type="button"
                    onClick={() => setStep((s) => Math.min(5, s + 1))}
                    disabled={step === 1 && isCustomCity && (!customCity.trim() || !customCountry.trim())}
                    className="gap-1.5"
                  >
                    {step === 4 && approvedFindingIds.length === 0 ? 'Skip or Continue' : 'Continue'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button type="button" size="lg" onClick={handleCreateTrip} className="gap-2">
                    <Sparkles className="w-4 h-4" />
                    Create Trip &amp; Build Plan
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
