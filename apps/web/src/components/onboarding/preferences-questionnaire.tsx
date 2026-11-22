'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BudgetTier, TravelPace, UpdateUserPreferencesRequest, User } from '@roamly/shared-types';
import { supabase } from '@/lib/supabase';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ArrowLeft,
  Check,
  Compass,
  SlidersHorizontal,
  Sparkles,
  Utensils,
  Accessibility,
  Bed,
  Train,
} from 'lucide-react';

interface ThisOrThatOption {
  id: string;
  title: string;
  subtitle: string;
  addsStyles?: string[];
  addsInterests?: string[];
  addsActivities?: string[];
  addsAccommodations?: string[];
  addsTransport?: string[];
  setsPace?: TravelPace;
}

interface ThisOrThatPair {
  key: string;
  prompt: string;
  left: ThisOrThatOption;
  right: ThisOrThatOption;
}

const THIS_OR_THAT_PAIRS: ThisOrThatPair[] = [
  {
    key: 'morning_vibe',
    prompt: 'How do your favorite travel mornings begin?',
    left: {
      id: 'sunrise_landmarks',
      title: 'Early Bird Exploration',
      subtitle: 'Beat the crowds at iconic landmarks and catch quiet morning coffee spots.',
      addsStyles: ['Cultural Immersion'],
      addsActivities: ['Museum Visits', 'Scenic Lookouts'],
    },
    right: {
      id: 'slow_mornings',
      title: 'Unrushed Cozy Mornings',
      subtitle: 'Sleep in, browse neighborhood cafes, and wander local artisan markets.',
      addsStyles: ['Relaxed & Scenic'],
      addsActivities: ['Tea & Coffee Houses', 'Local Markets'],
    },
  },
  {
    key: 'scenery',
    prompt: 'Which backdrop draws you in most?',
    left: {
      id: 'historic_streets',
      title: 'Historic Streets & Culture',
      subtitle: 'Old-town alleys, museums, architectural gems, and thriving city districts.',
      addsInterests: ['History & Museums', 'Architecture'],
      addsStyles: ['City & Urban Explorer'],
    },
    right: {
      id: 'nature_coast',
      title: 'Nature, Parks & Trails',
      subtitle: 'Botanical gardens, waterfront promenades, mountain views, and outdoor trails.',
      addsInterests: ['Nature & Hiking', 'Waterfront & Parks'],
      addsStyles: ['Outdoor Adventure'],
    },
  },
  {
    key: 'dining',
    prompt: 'Where do you find the best meals?',
    left: {
      id: 'street_food_markets',
      title: 'Street Food & Night Markets',
      subtitle: 'Tasting local stalls, food halls, and authentic neighborhood favorites.',
      addsInterests: ['Street Food & Dining', 'Local Markets'],
      addsActivities: ['Cooking & Tasting Classes'],
    },
    right: {
      id: 'sit_down_dining',
      title: 'Atmospheric Sit-Down Gems',
      subtitle: 'Relaxed local bistros, regional tasting courses, and scenic café terraces.',
      addsInterests: ['Street Food & Dining'],
      addsStyles: ['Foodie Journey'],
    },
  },
  {
    key: 'stay',
    prompt: 'Where do you feel most at home after a full day?',
    left: {
      id: 'boutique_hotel',
      title: 'Boutique Hotel Character',
      subtitle: 'Walkable central hotels with concierge support and curated local design.',
      addsAccommodations: ['Boutique Hotel'],
    },
    right: {
      id: 'apartment_loft',
      title: 'Spacious Apartment or Loft',
      subtitle: 'Neighborhood living with a kitchen, laundry, and space to spread out.',
      addsAccommodations: ['Urban Apartment / Loft'],
    },
  },
  {
    key: 'rhythm',
    prompt: 'What is your ideal daily travel rhythm?',
    left: {
      id: 'fast_highlights',
      title: 'See Every Highlight',
      subtitle: 'Energetic days maximizing landmarks, districts, and evening entertainment.',
      setsPace: 'fast_paced',
    },
    right: {
      id: 'slow_immersion',
      title: 'Savor One Neighborhood at a Time',
      subtitle: 'Balanced 2–3 anchor stops with breathing room for happy surprises.',
      setsPace: 'relaxed',
    },
  },
  {
    key: 'mobility',
    prompt: 'How do you prefer getting around a destination?',
    left: {
      id: 'walk_and_transit',
      title: 'Walkable Streets & Rail/Metro',
      subtitle: 'Discovering cities on foot, local subways, and scenic regional trains.',
      addsTransport: ['Public Transit (Metro/Bus)', 'Walking', 'High-Speed Rail / Train'],
    },
    right: {
      id: 'direct_comfort',
      title: 'Door-to-Door Rides & Convenience',
      subtitle: 'Direct flights, rideshares, or scenic road trips with minimal transfers.',
      addsTransport: ['Direct Flights', 'Rental Car / Rideshare'],
    },
  },
];

const TRAVEL_STYLE_OPTIONS = [
  'Cultural Immersion',
  'Relaxed & Scenic',
  'City & Urban Explorer',
  'Outdoor Adventure',
  'Foodie Journey',
  'Family Friendly',
  'Budget Smart',
  'Boutique Comfort',
];

const INTEREST_OPTIONS = [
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

const ACTIVITY_OPTIONS = [
  'Guided Walking Tours',
  'Museum Visits',
  'Cooking & Tasting Classes',
  'Tea & Coffee Houses',
  'Local Markets',
  'Scenic Lookouts',
  'Day Excursions',
  'Live Performances',
];

const ACCOMMODATION_OPTIONS = [
  'Boutique Hotel',
  'Urban Apartment / Loft',
  'Eco-Resort',
  'Guesthouse / Ryokan',
  'Budget Hostel',
];

const TRANSPORT_OPTIONS = [
  'Walking',
  'Public Transit (Metro/Bus)',
  'High-Speed Rail / Train',
  'Direct Flights',
  'Rental Car / Rideshare',
];

const DIETARY_OPTIONS = [
  'None',
  'Vegetarian',
  'Vegan',
  'Halal',
  'Kosher',
  'Gluten-Free',
  'Dairy-Free',
  'Nut Allergy',
];

const ACCESSIBILITY_OPTIONS = [
  'Step-Free Access',
  'Wheelchair Accessible Venues',
  'Low Daily Walking Distance',
  'Elevator / Ground-Floor Lodging',
  'Sensory-Friendly Spaces',
];

const PACE_OPTIONS: { value: TravelPace; label: string; desc: string }[] = [
  { value: 'relaxed', label: 'Relaxed', desc: '1–2 key stops/day, plenty of downtime' },
  { value: 'balanced', label: 'Balanced', desc: '3 curated stops/day, natural flow' },
  { value: 'fast_paced', label: 'Fast-Paced', desc: '4+ stops/day, pack in highlights' },
];

const BUDGET_TIER_OPTIONS: { value: BudgetTier; label: string }[] = [
  { value: 'ultra_budget', label: 'Ultra-Budget' },
  { value: 'budget', label: 'Budget Smart' },
  { value: 'moderate', label: 'Mid-Range' },
  { value: 'upscale', label: 'Upscale' },
  { value: 'luxury', label: 'Luxury' },
];

const CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'INR'];

function toggleInList(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
}

function addUniqueItems(list: string[], additions?: string[]): string[] {
  if (!additions || additions.length === 0) return list;
  const next = [...list];
  for (const item of additions) {
    if (!next.includes(item)) {
      next.push(item);
    }
  }
  return next;
}

interface PreferencesQuestionnaireProps {
  mode: 'onboarding' | 'settings';
}

export function PreferencesQuestionnaire({ mode }: PreferencesQuestionnaireProps) {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<User | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [thisOrThatChoices, setThisOrThatChoices] = useState<Record<string, string>>({});
  const [travelStyles, setTravelStyles] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [preferredActivities, setPreferredActivities] = useState<string[]>([]);
  const [accommodationPreferences, setAccommodationPreferences] = useState<string[]>([]);
  const [transportationPreferences, setTransportationPreferences] = useState<string[]>([]);
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>(['None']);
  const [travelPace, setTravelPace] = useState<TravelPace>('balanced');
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('moderate');
  const [accessibilityNeeds, setAccessibilityNeeds] = useState<string[]>([]);
  const [preferredCurrency, setPreferredCurrency] = useState<string>('USD');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    let active = true;

    async function init() {
      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (!data.session) {
        setAuthReady(true);
        setLoadingProfile(false);
        router.replace('/login');
        return;
      }

      setAuthReady(true);
      try {
        const res = await apiClient.getMe();
        if (!active) return;
        const userProfile = res.data;
        setProfile(userProfile);

        // Returning users hitting /onboarding cleanly go straight to /dashboard
        if (mode === 'onboarding' && userProfile.onboardingCompleted) {
          router.replace('/dashboard');
          return;
        }

        setPreferredCurrency(userProfile.preferredCurrency || 'USD');
        if (userProfile.preferences) {
          const p = userProfile.preferences;
          setThisOrThatChoices(p.thisOrThatChoices || {});
          setTravelStyles(p.travelStyles || []);
          setInterests(p.interests || []);
          setPreferredActivities(p.preferredActivities || []);
          setAccommodationPreferences(p.accommodationPreferences || []);
          setTransportationPreferences(p.transportationPreferences || []);
          setDietaryPreferences(p.dietaryPreferences?.length ? p.dietaryPreferences : ['None']);
          setTravelPace((p.travelPace as TravelPace) || 'balanced');
          setBudgetTier((p.budgetTier as BudgetTier) || 'moderate');
          setAccessibilityNeeds(p.accessibilityNeeds || []);
          setNotes(p.notes || '');
        }
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load user preferences');
        }
      } finally {
        if (active) {
          setLoadingProfile(false);
        }
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [mode, router]);

  const handleChooseThisOrThat = (pair: ThisOrThatPair, option: ThisOrThatOption) => {
    setThisOrThatChoices((prev) => ({
      ...prev,
      [pair.key]: option.id,
    }));

    setTravelStyles((prev) => addUniqueItems(prev, option.addsStyles));
    setInterests((prev) => addUniqueItems(prev, option.addsInterests));
    setPreferredActivities((prev) => addUniqueItems(prev, option.addsActivities));
    setAccommodationPreferences((prev) => addUniqueItems(prev, option.addsAccommodations));
    setTransportationPreferences((prev) => addUniqueItems(prev, option.addsTransport));
    if (option.setsPace) {
      setTravelPace(option.setsPace);
    }
  };

  const handleToggleDietary = (option: string) => {
    if (option === 'None') {
      setDietaryPreferences(['None']);
      return;
    }
    setDietaryPreferences((prev) => {
      const withoutNone = prev.filter((item) => item !== 'None');
      const toggled = toggleInList(withoutNone, option);
      return toggled.length === 0 ? ['None'] : toggled;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    const payload: UpdateUserPreferencesRequest = {
      travel_styles: travelStyles,
      interests,
      preferred_activities: preferredActivities,
      accommodation_preferences: accommodationPreferences,
      transportation_preferences: transportationPreferences,
      dietary_preferences: dietaryPreferences.filter((d) => d !== 'None'),
      travel_pace: travelPace,
      budget_tier: budgetTier,
      accessibility_needs: accessibilityNeeds,
      this_or_that_choices: thisOrThatChoices,
      notes: notes.trim() || null,
      preferred_currency: preferredCurrency,
    };

    try {
      const res = await apiClient.updateMyPreferences(payload);
      setProfile(res.data);
      if (mode === 'onboarding') {
        router.push('/dashboard');
      } else {
        setSavedNotice('Travel preferences updated. New trips and AI plans will use these defaults.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save travel preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSkipping(true);
    setError(null);
    try {
      await apiClient.skipOnboarding();
      router.push('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not skip onboarding');
      setSkipping(false);
    }
  };

  if (!authReady || loadingProfile) {
    return (
      <div className="container mx-auto px-4 sm:px-6 py-12">
        <Card className="max-w-3xl mx-auto">
          <CardContent className="pt-6 text-sm text-neutral-500">
            Loading your travel profile...
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="success">
              {mode === 'onboarding' ? 'Step 1 of 1 • Quick Personalization' : 'Profile Settings'}
            </Badge>
            {profile?.email && (
              <span className="text-xs text-neutral-500">{profile.email}</span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-900 tracking-tight">
            {mode === 'onboarding'
              ? 'This or That: Shape Your Roamly Style'
              : 'Your Travel Preferences'}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Tell us what kind of trips you love. Your choices personalize destination recommendations,
            itinerary pacing, restaurants, and accessibility fit.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mode === 'onboarding' ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleSkip}
              disabled={skipping || saving}
            >
              {skipping ? 'Skipping...' : 'Skip for now'}
            </Button>
          ) : (
            <Link href="/dashboard">
              <Button type="button" variant="outline" className="gap-1.5">
                <ArrowLeft className="w-4 h-4" />
                Back to Dashboard
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-4">
          <span>{savedNotice}</span>
          <Link href="/dashboard" className="font-semibold underline shrink-0">
            Go to Dashboard
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: "This or That" Interactive Cards */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="w-5 h-5 text-emerald-600" />
              This or That — Quick Travel Instincts
            </CardTitle>
            <CardDescription>
              Pick whichever option feels closer to you ({Object.keys(thisOrThatChoices).length}/
              {THIS_OR_THAT_PAIRS.length} chosen). Picking highlights matching tags automatically below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {THIS_OR_THAT_PAIRS.map((pair, idx) => {
              const selected = thisOrThatChoices[pair.key];
              return (
                <div key={pair.key} className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    {idx + 1}. {pair.prompt}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[pair.left, pair.right].map((option) => {
                      const isSelected = selected === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleChooseThisOrThat(pair, option)}
                          className={`text-left rounded-lg border p-4 transition-colors ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                              : 'border-neutral-200 bg-white hover:border-neutral-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-sm text-neutral-900">
                              {option.title}
                            </span>
                            {isSelected && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shrink-0">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
                            {option.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Section 2: Travel Styles, Interests & Activities */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Compass className="w-5 h-5 text-emerald-600" />
              Styles, Interests &amp; Preferred Activities
            </CardTitle>
            <CardDescription>
              Fine-tune everything your AI planner and destination explorer should emphasize.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Travel Styles
              </label>
              <div className="flex flex-wrap gap-2">
                {TRAVEL_STYLE_OPTIONS.map((item) => {
                  const active = travelStyles.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTravelStyles((prev) => toggleInList(prev, item))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Interests
              </label>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((item) => {
                  const active = interests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setInterests((prev) => toggleInList(prev, item))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Preferred Activities
              </label>
              <div className="flex flex-wrap gap-2">
                {ACTIVITY_OPTIONS.map((item) => {
                  const active = preferredActivities.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPreferredActivities((prev) => toggleInList(prev, item))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Lodging, Transport, Pace & Budget */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <SlidersHorizontal className="w-5 h-5 text-emerald-600" />
              Stays, Mobility, Pace &amp; Budget Comfort
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <Bed className="w-3.5 h-3.5" />
                Accommodation Preferences
              </label>
              <div className="flex flex-wrap gap-2">
                {ACCOMMODATION_OPTIONS.map((item) => {
                  const active = accommodationPreferences.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setAccommodationPreferences((prev) => toggleInList(prev, item))
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <Train className="w-3.5 h-3.5" />
                Transportation Preferences
              </label>
              <div className="flex flex-wrap gap-2">
                {TRANSPORT_OPTIONS.map((item) => {
                  const active = transportationPreferences.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setTransportationPreferences((prev) => toggleInList(prev, item))
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  Travel Pace
                </label>
                <div className="space-y-2">
                  {PACE_OPTIONS.map((pace) => {
                    const active = travelPace === pace.value;
                    return (
                      <button
                        key={pace.value}
                        type="button"
                        onClick={() => setTravelPace(pace.value)}
                        className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-neutral-900'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                        }`}
                      >
                        <div className="text-xs font-semibold">{pace.label}</div>
                        <div className="text-[11px] text-neutral-500">{pace.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                    Default Budget Comfort
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {BUDGET_TIER_OPTIONS.map((tier) => {
                      const active = budgetTier === tier.value;
                      return (
                        <button
                          key={tier.value}
                          type="button"
                          onClick={() => setBudgetTier(tier.value)}
                          className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="preferredCurrency"
                    className="text-xs font-semibold uppercase tracking-wider text-neutral-600"
                  >
                    Preferred Currency
                  </label>
                  <select
                    id="preferredCurrency"
                    value={preferredCurrency}
                    onChange={(e) => setPreferredCurrency(e.target.value)}
                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                  >
                    {CURRENCY_OPTIONS.map((curr) => (
                      <option key={curr} value={curr}>
                        {curr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Dietary & Optional Accessibility Needs */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Utensils className="w-5 h-5 text-emerald-600" />
              Dietary &amp; Optional Accessibility Needs
            </CardTitle>
            <CardDescription>
              Used so dining suggestions fit your diet and suggested stops respect mobility needs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Dietary Preferences
              </label>
              <div className="flex flex-wrap gap-2">
                {DIETARY_OPTIONS.map((item) => {
                  const active = dietaryPreferences.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleToggleDietary(item)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <Accessibility className="w-3.5 h-3.5" />
                Accessibility Needs (Optional)
              </label>
              <div className="flex flex-wrap gap-2">
                {ACCESSIBILITY_OPTIONS.map((item) => {
                  const active = accessibilityNeeds.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setAccessibilityNeeds((prev) => toggleInList(prev, item))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prefNotes" className="text-xs font-medium text-neutral-700">
                Additional Notes (Optional)
              </label>
              <textarea
                id="prefNotes"
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="E.g., prefer direct trains under 4 hours, avoid crowded nightlife zones..."
                className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
          {mode === 'onboarding' ? (
            <Button
              type="button"
              variant="ghost"
              onClick={handleSkip}
              disabled={skipping || saving}
            >
              Skip onboarding &amp; use defaults
            </Button>
          ) : (
            <Link href="/dashboard">
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
          )}
          <Button type="submit" size="lg" disabled={saving || skipping} className="w-full sm:w-auto">
            {saving
              ? 'Saving Preferences...'
              : mode === 'onboarding'
              ? 'Save Preferences & Go to Dashboard'
              : 'Save Preference Changes'}
          </Button>
        </div>
      </form>
    </div>
  );
}
