'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { User as RoamlyUser, Trip } from '@roamly/shared-types';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  CURATED_DESTINATIONS,
  CuratedDestinationOption,
  getDestinationImage,
} from '@/lib/images';
import {
  Sparkles,
  Calendar,
  ArrowRight,
  ArrowLeft,
  Check,
  Search,
  PlaneTakeoff,
} from 'lucide-react';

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

interface DurationOption {
  days: number;
  label: string;
  desc: string;
}

const DURATION_OPTIONS: DurationOption[] = [
  { days: 3, label: '3 Days', desc: 'Weekend Escape' },
  { days: 5, label: '5 Days', desc: 'Classic Explorer' },
  { days: 7, label: '7 Days', desc: 'One Week Journey' },
  { days: 10, label: '10 Days', desc: 'Grand Immersive Trip' },
];

interface SeasonTimingOption {
  id: string;
  label: string;
  computeDates: (days: number) => { start: string; end: string };
}

function formatDateStr(d: Date): string {
  return d.toISOString().split('T')[0];
}

const SEASON_OPTIONS: SeasonTimingOption[] = [
  {
    id: 'next_month',
    label: 'Next Month',
    computeDates: (days) => {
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
    computeDates: (days) => {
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
    computeDates: (days) => {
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
    computeDates: (days) => {
      const year = new Date().getFullYear() + (new Date().getMonth() > 9 ? 1 : 0);
      const start = new Date(year, 9, 14);
      const end = new Date(start);
      end.setDate(start.getDate() + (days - 1));
      return { start: formatDateStr(start), end: formatDateStr(end) };
    },
  },
];

interface PartyOption {
  size: number;
  label: string;
  desc: string;
  defaultChildrenCount: number;
}

const PARTY_OPTIONS: PartyOption[] = [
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

interface BudgetOption {
  id: string;
  label: string;
  amountUSD: number;
  desc: string;
}

const BUDGET_OPTIONS: BudgetOption[] = [
  { id: 'smart', label: 'Budget Smart', amountUSD: 1400, desc: 'Hostels / smart value stays' },
  { id: 'balanced', label: 'Balanced Comfort', amountUSD: 2600, desc: 'Boutique hotels & great dining' },
  { id: 'premium', label: 'Premium Explorer', amountUSD: 4500, desc: 'Top locations, special excursions' },
  { id: 'luxury', label: 'Luxury Escape', amountUSD: 7500, desc: 'Luxury stays & private experiences' },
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
        (d) => d.city.toLowerCase() === initialCity.trim().toLowerCase()
      )
    : undefined;

  const closestBudget =
    typeof initialBudgetUsd === 'number' && !Number.isNaN(initialBudgetUsd) && initialBudgetUsd > 0
      ? BUDGET_OPTIONS.reduce((best, candidate) =>
          Math.abs(candidate.amountUSD - initialBudgetUsd) <
          Math.abs(best.amountUSD - initialBudgetUsd)
            ? candidate
            : best
        )
      : BUDGET_OPTIONS[1];

  // Wizard Step (1: Origin & Destination, 2: Timing, 3: Travelers, Kids & Budget, 4: Review)
  const [step, setStep] = useState<number>(1);

  // Origin selections (optional, tap-first)
  const [selectedOrigin, setSelectedOrigin] = useState<OriginHubOption | null>(null);
  const [isCustomOrigin, setIsCustomOrigin] = useState(false);
  const [customOriginCity, setCustomOriginCity] = useState('');
  const [customOriginCountry, setCustomOriginCountry] = useState('');

  // Destination selections
  const [selectedDestination, setSelectedDestination] = useState<CuratedDestinationOption>(
    matchedCurated || CURATED_DESTINATIONS[0]
  );
  const [isCustomCity, setIsCustomCity] = useState(Boolean(initialCity && !matchedCurated));
  const [customCity, setCustomCity] = useState(initialCity && !matchedCurated ? initialCity : '');
  const [customCountry, setCustomCountry] = useState(
    initialCountry && !matchedCurated ? initialCountry : ''
  );

  // Timing selections
  const [selectedDuration, setSelectedDuration] = useState<number>(
    initialDays && initialDays >= 1 ? Math.min(initialDays, 30) : matchedCurated?.suggestedDays || 5
  );
  const [selectedTiming, setSelectedTiming] = useState<string>('next_month');
  const [useExactDates, setUseExactDates] = useState<boolean>(false);
  const [exactStartDate, setExactStartDate] = useState<string>('');
  const [exactEndDate, setExactEndDate] = useState<string>('');

  // Party, children & budget selections
  const [selectedParty, setSelectedParty] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [childrenAges, setChildrenAges] = useState<number[]>([]);
  const [selectedBudget, setSelectedBudget] = useState<BudgetOption>(closestBudget);
  const [currency, setCurrency] = useState<string>(userProfile?.preferredCurrency || 'USD');

  const [selectedFocusTags, setSelectedFocusTags] = useState<string[]>(
    userProfile?.preferences?.interests?.slice(0, 3) || ['Historic Landmarks', 'Street Food & Local Dining']
  );
  const [selectedTransportPrefs, setSelectedTransportPrefs] = useState<string[]>(
    userProfile?.preferences?.transportationPreferences || ['Public Transit (Metro/Bus)', 'Walking']
  );
  const [selectedStayPrefs, setSelectedStayPrefs] = useState<string[]>(
    userProfile?.preferences?.accommodationPreferences || ['Boutique Hotel']
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Compute resolved dates
  const timingPreset = SEASON_OPTIONS.find((s) => s.id === selectedTiming) || SEASON_OPTIONS[0];
  const computedDates = timingPreset.computeDates(selectedDuration);
  const resolvedStartDate = useExactDates && exactStartDate ? exactStartDate : computedDates.start;
  const resolvedEndDate = useExactDates && exactEndDate ? exactEndDate : computedDates.end;

  // Active Destination & Origin metadata
  const currentCity = isCustomCity && customCity.trim() ? customCity.trim() : selectedDestination.city;
  const currentCountry =
    isCustomCity && customCountry.trim() ? customCountry.trim() : selectedDestination.country;
  const currentImage = isCustomCity
    ? getDestinationImage(currentCity, currentCountry)
    : selectedDestination.image;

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

  const handleSelectParty = (party: PartyOption) => {
    setSelectedParty(party.size);
    if (party.defaultChildrenCount > 0) {
      setChildrenCount(party.defaultChildrenCount);
      setChildrenAges(Array.from({ length: party.defaultChildrenCount }, (_, idx) => (idx === 0 ? 7 : 10)));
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
      while (next.length < count) {
        next.push(7);
      }
      return next;
    });
  };

  const handleSetChildAge = (index: number, age: number) => {
    setChildrenAges((prev) => prev.map((existing, idx) => (idx === index ? age : existing)));
  };

  const handleCreateTrip = async () => {
    setSubmitting(true);
    setError(null);

    const tripTitle = `${selectedDuration} Days in ${currentCity} — ${selectedFocusTags[0] || 'Discovery'}`;
    const tripDescription = `Curated adventure in ${currentCity}, ${currentCountry}. Focus: ${selectedFocusTags.join(
      ', '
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
        },
        currency,
        total_budget: selectedBudget.amountUSD,
      });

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
    <Card className="border-emerald-200 shadow-md">
      {/* Wizard Progress Bar */}
      <div className="border-b border-neutral-100 bg-neutral-50/70 px-6 py-3 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-emerald-700">Step {step} of 4</span>
          <span className="text-neutral-400">•</span>
          <span className="text-neutral-600 font-medium">
            {step === 1 && 'Origin & Destination'}
            {step === 2 && 'How long & when?'}
            {step === 3 && 'Travelers, Kids & Budget'}
            {step === 4 && 'Confirm & Launch'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === step ? 'w-6 bg-emerald-600' : i < step ? 'w-3 bg-emerald-300' : 'w-3 bg-neutral-200'
              }`}
            />
          ))}
        </div>
      </div>

      <CardContent className="pt-6 space-y-6">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* STEP 1: Choose Departure Hub & Destination */}
        {step === 1 && (
          <div className="space-y-5">
            {/* Departure City Options */}
            <div className="space-y-2 pb-4 border-b border-neutral-100">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                  <PlaneTakeoff className="w-3.5 h-3.5 text-emerald-600" />
                  Departing From (Optional)
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomOrigin((prev) => !prev)}
                  className="text-[11px] font-medium text-emerald-700 hover:underline"
                >
                  {isCustomOrigin ? 'Use quick hubs' : 'Other departure city'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrigin(null);
                    setIsCustomOrigin(false);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    !selectedOrigin && !isCustomOrigin
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  Decide Later
                </button>
                {ORIGIN_HUB_OPTIONS.map((hub) => {
                  const active = !isCustomOrigin && selectedOrigin?.city === hub.city;
                  return (
                    <button
                      key={hub.city}
                      type="button"
                      onClick={() => {
                        setSelectedOrigin(hub);
                        setIsCustomOrigin(false);
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {hub.label}
                    </button>
                  );
                })}
              </div>

              {isCustomOrigin && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-neutral-50 p-3 rounded-lg border border-neutral-200">
                  <input
                    type="text"
                    placeholder="Departure city (e.g. Austin)"
                    value={customOriginCity}
                    onChange={(e) => setCustomOriginCity(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900"
                  />
                  <input
                    type="text"
                    placeholder="Departure country (e.g. United States)"
                    value={customOriginCountry}
                    onChange={(e) => setCustomOriginCountry(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900"
                  />
                </div>
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-neutral-900">Choose Your Destination</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Tap any curated place below, or choose a custom destination. Zero typing required.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {CURATED_DESTINATIONS.map((dest) => {
                const isSelected = !isCustomCity && selectedDestination.city === dest.city;
                return (
                  <button
                    key={dest.city}
                    type="button"
                    onClick={() => handleSelectCurated(dest)}
                    className={`relative overflow-hidden rounded-xl border text-left transition-all group ${
                      isSelected
                        ? 'ring-2 ring-emerald-600 border-emerald-600 shadow-md'
                        : 'border-neutral-200 hover:border-neutral-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="relative h-28 w-full overflow-hidden bg-neutral-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={dest.image.url}
                        alt={dest.image.alt}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                      <div className="absolute top-2 right-2">
                        {isSelected && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="absolute bottom-2 left-2 text-white">
                        <span className="text-[10px] uppercase font-bold tracking-wider bg-black/40 px-1.5 py-0.5 rounded">
                          {dest.badge}
                        </span>
                        <div className="font-bold text-sm leading-tight mt-0.5">
                          {dest.city}, {dest.country}
                        </div>
                      </div>
                    </div>
                    <div className="p-2.5 bg-white">
                      <p className="text-[11px] text-neutral-600 line-clamp-2 leading-snug">{dest.vibe}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom City Option Bar */}
            <div className="pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setIsCustomCity((prev) => !prev)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                {isCustomCity
                  ? '← Choose from curated destinations above'
                  : 'Looking for another city? Enter custom destination'}
              </button>

              {isCustomCity && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-neutral-50 p-3 rounded-lg border border-neutral-200">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-neutral-700">City Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Vienna, Seoul, Vancouver"
                      value={customCity}
                      onChange={(e) => setCustomCity(e.target.value)}
                      className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-neutral-700">Country Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Austria, South Korea, Canada"
                      value={customCountry}
                      onChange={(e) => setCustomCountry(e.target.value)}
                      className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: Length & Timing */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-neutral-900">How long and when are you traveling?</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Pick your desired pace. Dates and daily schedules are planned automatically.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Trip Duration
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {DURATION_OPTIONS.map((opt) => {
                  const active = selectedDuration === opt.days;
                  return (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => setSelectedDuration(opt.days)}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                          : 'border-neutral-200 bg-white hover:border-neutral-300'
                      }`}
                    >
                      <div className="text-sm font-bold text-neutral-900">{opt.label}</div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-neutral-100">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                When would you like to travel?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SEASON_OPTIONS.map((season) => {
                  const active = !useExactDates && selectedTiming === season.id;
                  const dates = season.computeDates(selectedDuration);
                  return (
                    <button
                      key={season.id}
                      type="button"
                      onClick={() => {
                        setSelectedTiming(season.id);
                        setUseExactDates(false);
                      }}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                          : 'border-neutral-200 bg-white hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-900">{season.label}</span>
                        {active && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                      </div>
                      <div className="text-[11px] text-neutral-500 mt-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-emerald-600" />
                        {dates.start} to {dates.end}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setUseExactDates((prev) => !prev)}
                  className="text-xs text-neutral-600 hover:text-neutral-900 underline"
                >
                  {useExactDates ? 'Use preset seasons instead' : 'Have exact calendar dates? Click here'}
                </button>
                {useExactDates && (
                  <div className="mt-2 grid grid-cols-2 gap-3 bg-neutral-50 p-3 rounded-lg border border-neutral-200">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Start Date</label>
                      <input
                        type="date"
                        value={exactStartDate}
                        onChange={(e) => setExactStartDate(e.target.value)}
                        className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">End Date</label>
                      <input
                        type="date"
                        value={exactEndDate}
                        onChange={(e) => setExactEndDate(e.target.value)}
                        className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Party, Kids, Transport, Stay & Budget */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-neutral-900">
                Who is traveling and what is your budget?
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Pre-filled from your profile preferences. Every calculation uses deterministic integer-cent math.
              </p>
            </div>

            {/* Party Composition */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Travel Party
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {PARTY_OPTIONS.map((party) => {
                  const active = selectedParty === party.size;
                  return (
                    <button
                      key={party.size}
                      type="button"
                      onClick={() => handleSelectParty(party)}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                          : 'border-neutral-200 bg-white hover:border-neutral-300'
                      }`}
                    >
                      <div className="text-xs font-bold text-neutral-900">{party.label}</div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">{party.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Children Count & Quick-Tap Age Groups */}
            <div className="space-y-3 pt-2 border-t border-neutral-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  Traveling with Children?
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 1, 2, 3].map((count) => {
                    const active = childrenCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handleSetChildrenCount(count)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        {count === 0 ? 'Adults Only' : `${count} ${count === 1 ? 'Child' : 'Children'}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {childrenCount > 0 && (
                <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3">
                  {childrenAges.map((age, childIdx) => (
                    <div
                      key={childIdx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="text-xs font-semibold text-neutral-700">
                        Child {childIdx + 1} Age Group:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {CHILD_AGE_PRESETS.map((preset) => {
                          const active = age === preset.age;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => handleSetChildAge(childIdx, preset.age)}
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                active
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Budget Presets */}
            <div className="space-y-2 pt-2 border-t border-neutral-100">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  Target Budget Comfort
                </label>
                <div className="flex items-center gap-1.5 text-xs text-neutral-600">
                  <span>Currency:</span>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="rounded border border-neutral-300 bg-white px-2 py-0.5 text-xs font-semibold"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="CAD">CAD ($)</option>
                    <option value="AUD">AUD ($)</option>
                    <option value="JPY">JPY (¥)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {BUDGET_OPTIONS.map((b) => {
                  const active = selectedBudget.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBudget(b)}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                          : 'border-neutral-200 bg-white hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-900">{b.label}</span>
                        <span className="text-xs font-extrabold text-emerald-700">
                          {currency} {b.amountUSD.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">{b.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Transport & Stay Preferences */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  Mobility Preferences
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TRANSPORT_PREF_OPTIONS.map((tag) => {
                    const active = selectedTransportPrefs.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTransportPrefs((prev) => toggleTag(prev, tag))}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  Stay Style Preferences
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STAY_PREF_OPTIONS.map((tag) => {
                    const active = selectedStayPrefs.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedStayPrefs((prev) => toggleTag(prev, tag))}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Trip Focus Tags */}
            <div className="space-y-2 pt-2 border-t border-neutral-100">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Highlights You Wish to Emphasize
              </label>
              <div className="flex flex-wrap gap-2">
                {[
                  'Historic Landmarks',
                  'Street Food & Local Dining',
                  'Relaxed Wandering',
                  'Museums & Art',
                  'Scenic Nature & Parks',
                  'Waterfront & Sunsets',
                  'Neighborhood Cafes',
                ].map((tag) => {
                  const active = selectedFocusTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedFocusTags((prev) => toggleTag(prev, tag))}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Review & One-Click Create */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-neutral-900">
                Review &amp; Launch Autonomous Planner
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                We will geocode coordinates, pull real weather, ground real venues, and plan your days.
              </p>
            </div>

            <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
              <div className="relative h-44 w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentImage.url}
                  alt={currentImage.alt}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute bottom-3 left-4 text-white">
                  <span className="text-[10px] uppercase font-bold tracking-wider bg-emerald-600 px-2 py-0.5 rounded">
                    {resolvedOriginCity ? `From ${resolvedOriginCity} to` : 'Selected Destination'}
                  </span>
                  <div className="text-2xl font-extrabold mt-1">
                    {currentCity}, {currentCountry}
                  </div>
                </div>
              </div>

              <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-neutral-100 bg-neutral-50/50 text-xs">
                <div>
                  <div className="text-neutral-500">Duration</div>
                  <div className="font-semibold text-neutral-900 mt-0.5">{selectedDuration} Days</div>
                </div>
                <div>
                  <div className="text-neutral-500">Dates</div>
                  <div className="font-semibold text-neutral-900 mt-0.5">
                    {resolvedStartDate} – {resolvedEndDate}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">Party</div>
                  <div className="font-semibold text-neutral-900 mt-0.5">
                    {selectedParty} {selectedParty === 1 ? 'Traveler' : 'Travelers'}
                    {childrenCount > 0 ? ` (${childrenCount} kids: ages ${childrenAges.join(', ')})` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">Budget Target</div>
                  <div className="font-semibold text-emerald-700 mt-0.5">
                    {currency} {selectedBudget.amountUSD.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {selectedFocusTags.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-neutral-700">Trip Themes &amp; Preferences:</span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedFocusTags.map((t) => (
                    <Badge key={t} variant="secondary">
                      {t}
                    </Badge>
                  ))}
                  {selectedStayPrefs.map((s) => (
                    <Badge key={s} variant="outline">
                      {s}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Wizard Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
          <div>
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep((s) => s - 1)}
                className="gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous Step
              </Button>
            ) : onCancel ? (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            ) : (
              <div />
            )}
          </div>

          <div>
            {step < 4 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setStep((s) => s + 1)}
                className="gap-1.5"
              >
                Next:{' '}
                {step === 1
                  ? 'Length & Timing'
                  : step === 2
                  ? 'Travelers & Budget'
                  : 'Review & Launch'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handleCreateTrip}
                disabled={submitting}
                className="gap-2 font-bold px-5"
              >
                <Sparkles className="w-4 h-4" />
                {submitting
                  ? 'Creating Trip & Grounding Coordinates...'
                  : 'Create Trip & Launch Planner'}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
