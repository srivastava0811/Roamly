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
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { LocationImage } from '@/components/ui/location-image';
import { InspirationPanel } from '@/components/inspiration/inspiration-panel';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Sparkles,
  Utensils,
} from 'lucide-react';

interface ThisOrThatOption {
  id: string;
  title: string;
  subtitle: string;
  sceneCity: string;
  sceneCountry: string;
  addsStyles?: string[];
  addsInterests?: string[];
  addsActivities?: string[];
  addsAccommodations?: string[];
  addsTransport?: string[];
  setsPace?: TravelPace;
}

interface ThisOrThatPair {
  key: string;
  eyebrow: string;
  prompt: string;
  left: ThisOrThatOption;
  right: ThisOrThatOption;
}

const THIS_OR_THAT_PAIRS: ThisOrThatPair[] = [
  {
    key: 'morning_vibe',
    eyebrow: 'Morning Rhythm',
    prompt: 'How do your favorite travel mornings begin?',
    left: {
      id: 'sunrise_landmarks',
      title: 'Early Bird Landmarks',
      subtitle: 'Quiet morning walks at iconic sights before the daytime crowds arrive.',
      sceneCity: 'Kyoto',
      sceneCountry: 'Japan',
      addsStyles: ['Cultural Immersion'],
      addsActivities: ['Museum Visits', 'Scenic Lookouts'],
    },
    right: {
      id: 'slow_mornings',
      title: 'Unrushed Cozy Mornings',
      subtitle: 'Sleep in gently, sip local coffee, and wander artisan markets.',
      sceneCity: 'Lisbon',
      sceneCountry: 'Portugal',
      addsStyles: ['Relaxed & Scenic'],
      addsActivities: ['Tea & Coffee Houses', 'Local Markets'],
    },
  },
  {
    key: 'scenery',
    eyebrow: 'Scenery & Setting',
    prompt: 'Which backdrop draws you in most?',
    left: {
      id: 'historic_streets',
      title: 'Historic Streets & Culture',
      subtitle: 'Old-town alleys, classical architecture, museums, and lively plazas.',
      sceneCity: 'Rome',
      sceneCountry: 'Italy',
      addsInterests: ['History & Museums', 'Architecture'],
      addsStyles: ['City & Urban Explorer'],
    },
    right: {
      id: 'nature_coast',
      title: 'Nature, Coast & Trails',
      subtitle: 'Terraced valleys, waterfront promenades, alpine views, and outdoor paths.',
      sceneCity: 'Bali',
      sceneCountry: 'Indonesia',
      addsInterests: ['Nature & Hiking', 'Waterfront & Parks'],
      addsStyles: ['Outdoor Adventure'],
    },
  },
  {
    key: 'dining',
    eyebrow: 'Food & Flavors',
    prompt: 'Where do you find the best meals?',
    left: {
      id: 'street_food_markets',
      title: 'Street Food & Night Markets',
      subtitle: 'Vibrant market stalls, casual counters, and beloved neighborhood flavors.',
      sceneCity: 'Bangkok',
      sceneCountry: 'Thailand',
      addsInterests: ['Street Food & Dining', 'Local Markets'],
      addsActivities: ['Cooking & Tasting Classes'],
    },
    right: {
      id: 'sit_down_dining',
      title: 'Atmospheric Sit-Down Gems',
      subtitle: 'Relaxed local bistros, regional tasting menus, and sidewalk cafés.',
      sceneCity: 'Paris',
      sceneCountry: 'France',
      addsInterests: ['Street Food & Dining'],
      addsStyles: ['Foodie Journey'],
    },
  },
  {
    key: 'stay',
    eyebrow: 'Where You Rest',
    prompt: 'Where do you feel most at home after exploring?',
    left: {
      id: 'boutique_hotel',
      title: 'Boutique Hotel Character',
      subtitle: 'Central walkable stays with thoughtful design and warm hospitality.',
      sceneCity: 'Florence',
      sceneCountry: 'Italy',
      addsAccommodations: ['Boutique Hotel'],
    },
    right: {
      id: 'apartment_loft',
      title: 'Spacious Apartment or Loft',
      subtitle: 'Living like a local with kitchen space, calm evenings, and flexibility.',
      sceneCity: 'Amsterdam',
      sceneCountry: 'Netherlands',
      addsAccommodations: ['Urban Apartment / Loft'],
    },
  },
  {
    key: 'rhythm',
    eyebrow: 'Daily Energy',
    prompt: 'What is your ideal daily travel pace?',
    left: {
      id: 'fast_highlights',
      title: 'Pack in the Highlights',
      subtitle: 'Energetic days exploring multiple neighborhoods and evening culture.',
      sceneCity: 'Tokyo',
      sceneCountry: 'Japan',
      setsPace: 'fast_paced',
    },
    right: {
      id: 'slow_immersion',
      title: 'Savor One Area at a Time',
      subtitle: 'Fewer anchors with afternoon café breaks and room for happy detours.',
      sceneCity: 'Santorini',
      sceneCountry: 'Greece',
      setsPace: 'relaxed',
    },
  },
  {
    key: 'mobility',
    eyebrow: 'Getting Around',
    prompt: 'How do you prefer moving from place to place?',
    left: {
      id: 'walk_and_transit',
      title: 'Walkable Streets & Rail',
      subtitle: 'Subways, scenic regional trains, trams, and strolling between stops.',
      sceneCity: 'Zurich',
      sceneCountry: 'Switzerland',
      addsTransport: ['Public Transit (Metro/Bus)', 'Walking', 'High-Speed Rail / Train'],
    },
    right: {
      id: 'direct_comfort',
      title: 'Door-to-Door Comfort',
      subtitle: 'Direct flights, private rideshares, or flexible scenic drives.',
      sceneCity: 'San Francisco',
      sceneCountry: 'United States',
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
  { value: 'relaxed', label: 'Relaxed', desc: '1–2 key stops/day with generous downtime' },
  { value: 'balanced', label: 'Balanced', desc: 'Natural mix of highlights, meals & rest' },
  { value: 'fast_paced', label: 'Fast-Paced', desc: '4+ stops/day packing in top sights' },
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
    if (!next.includes(item)) next.push(item);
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

  // Onboarding visual step index (0..5 = This-or-That cards, 6 = Finish & Optional Video)
  const [onboardingStep, setOnboardingStep] = useState(0);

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

  const [showOnboardingInspiration, setShowOnboardingInspiration] = useState(false);
  const [onboardingSessionIds, setOnboardingSessionIds] = useState<string[]>([]);
  const [onboardingApprovedCount, setOnboardingApprovedCount] = useState(0);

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
        if (active) setLoadingProfile(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [mode, router]);

  const handleChooseThisOrThat = (
    pair: ThisOrThatPair,
    option: ThisOrThatOption,
    advance = false
  ) => {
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

    if (advance && mode === 'onboarding') {
      setTimeout(() => {
        setOnboardingStep((s) => Math.min(THIS_OR_THAT_PAIRS.length, s + 1));
      }, 180);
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

  const savePreferences = async (nextRoute: string) => {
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
        router.push(nextRoute);
      } else {
        setSavedNotice('Preferences saved — future trips and recommendations will reflect your updates.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save travel preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await savePreferences('/dashboard');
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
      <div className="container mx-auto px-4 sm:px-6 py-12 max-w-4xl space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  // -----------------------------------------------------------------------
  // VISUAL ONBOARDING MODE (7 quick interactive "This or That" steps)
  // -----------------------------------------------------------------------
  if (mode === 'onboarding') {
    const totalSteps = THIS_OR_THAT_PAIRS.length + 1;
    const isFinalStep = onboardingStep === THIS_OR_THAT_PAIRS.length;
    const currentPair = !isFinalStep ? THIS_OR_THAT_PAIRS[onboardingStep] : null;
    const progressPct = Math.round(((onboardingStep + 1) / totalSteps) * 100);

    return (
      <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-4xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#0F5C43]">
              Step {onboardingStep + 1} of {totalSteps}
              {currentPair ? ` · ${currentPair.eyebrow}` : ' · Final Details'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#16181D]">
              {currentPair ? currentPair.prompt : 'Any practical notes before your first trip?'}
            </h1>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleSkip}
            disabled={skipping || saving}
            className="shrink-0"
          >
            {skipping ? 'Skipping...' : 'Skip for now'}
          </Button>
        </div>

        {/* Thin Progress Track */}
        <div className="h-1.5 w-full rounded-full bg-[#E8E4DD] overflow-hidden">
          <div
            className="h-full bg-[#0F5C43] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {error && <ErrorState message={error} />}

        {currentPair ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[currentPair.left, currentPair.right].map((option) => {
                const selected = thisOrThatChoices[currentPair.key] === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleChooseThisOrThat(currentPair, option, true)}
                    className={`group text-left rounded-2xl border overflow-hidden transition-all duration-200 ${
                      selected
                        ? 'border-[#0F5C43] ring-2 ring-[#0F5C43]/30 bg-white shadow-md'
                        : 'border-[#E8E4DD] bg-white hover:border-[#CCC4B8] hover:shadow-sm'
                    }`}
                  >
                    <LocationImage
                      query={{
                        name: option.sceneCity,
                        city: option.sceneCity,
                        country: option.sceneCountry,
                        isDestinationLevel: true,
                        allowDestinationContext: true,
                      }}
                      aspectClassName="aspect-[16/10]"
                      imgClassName="group-hover:scale-105 transition-transform duration-500"
                    >
                      {selected && (
                        <div className="absolute top-3 right-3 h-7 w-7 rounded-full bg-[#0F5C43] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-4 h-4" />
                        </div>
                      )}
                    </LocationImage>
                    <div className="p-5 space-y-1.5">
                      <div className="font-display text-lg font-semibold text-[#16181D]">
                        {option.title}
                      </div>
                      <p className="text-sm text-[#5C616B] leading-relaxed">{option.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={onboardingStep === 0}
                onClick={() => setOnboardingStep((s) => Math.max(0, s - 1))}
                className="gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <Button
                type="button"
                variant={thisOrThatChoices[currentPair.key] ? 'default' : 'outline'}
                onClick={() => setOnboardingStep((s) => Math.min(totalSteps - 1, s + 1))}
                className="gap-1.5"
              >
                {thisOrThatChoices[currentPair.key] ? 'Continue' : 'Skip question'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Comfort, Currency &amp; Dietary Needs</CardTitle>
                <CardDescription>
                  Saved to your profile so you never have to enter them repeatedly.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-[#16181D]">Preferred Currency</label>
                    <div className="flex flex-wrap gap-1.5">
                      {CURRENCY_OPTIONS.map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => setPreferredCurrency(cur)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            preferredCurrency === cur
                              ? 'border-[#0F5C43] bg-[#0F5C43] text-white'
                              : 'border-[#DDD7CE] bg-white text-[#16181D] hover:bg-[#F3EFE9]'
                          }`}
                        >
                          {cur}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-[#16181D]">Typical Comfort Tier</label>
                    <div className="flex flex-wrap gap-1.5">
                      {BUDGET_TIER_OPTIONS.map((tier) => (
                        <button
                          key={tier.value}
                          type="button"
                          onClick={() => setBudgetTier(tier.value)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            budgetTier === tier.value
                              ? 'border-[#0F5C43] bg-[#0F5C43] text-white'
                              : 'border-[#DDD7CE] bg-white text-[#16181D] hover:bg-[#F3EFE9]'
                          }`}
                        >
                          {tier.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#F3EFE9]">
                  <label className="text-xs font-medium text-[#16181D] flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-[#0F5C43]" />
                    Dietary Preferences
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DIETARY_OPTIONS.map((item) => {
                      const active = dietaryPreferences.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handleToggleDietary(item)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                              : 'border-[#DDD7CE] bg-white text-[#5C616B] hover:bg-[#F3EFE9]'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#F3EFE9]">
                  <label className="text-xs font-medium text-[#16181D] flex items-center gap-1.5">
                    <Accessibility className="w-3.5 h-3.5 text-[#0F5C43]" />
                    Accessibility Needs (Optional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ACCESSIBILITY_OPTIONS.map((item) => {
                      const active = accessibilityNeeds.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setAccessibilityNeeds((prev) => toggleInList(prev, item))}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                              : 'border-[#DDD7CE] bg-white text-[#5C616B] hover:bg-[#F3EFE9]'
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

            {/* Optional Fresh Inspiration Intake */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#0F5C43]" />
                      Have a YouTube Travel Video Ready? (Optional)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Paste a video link now to cherry-pick stops for your very first trip.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowOnboardingInspiration((prev) => !prev)}
                  >
                    {showOnboardingInspiration ? 'Hide' : 'Add YouTube / Link'}
                  </Button>
                </div>
              </CardHeader>
              {showOnboardingInspiration && (
                <CardContent>
                  <InspirationPanel
                    compact
                    sessionSourceIds={onboardingSessionIds}
                    onSessionSourceIdsChange={setOnboardingSessionIds}
                    onApprovedFindingIdsChange={(ids) => setOnboardingApprovedCount(ids.length)}
                  />
                </CardContent>
              )}
            </Card>

            <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOnboardingStep((s) => Math.max(0, s - 1))}
                className="gap-1.5 w-full sm:w-auto"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={saving || skipping}
                  onClick={() => savePreferences('/dashboard')}
                  className="w-full sm:w-auto"
                >
                  Save &amp; Go Home
                </Button>
                <Button
                  type="button"
                  size="lg"
                  disabled={saving || skipping}
                  onClick={() => savePreferences('/trips/new')}
                  className="w-full sm:w-auto gap-1.5"
                >
                  {saving
                    ? 'Saving Profile...'
                    : onboardingApprovedCount > 0
                    ? `Plan First Trip (${onboardingApprovedCount} spots)`
                    : 'Save & Plan My First Trip'}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // -----------------------------------------------------------------------
  // SETTINGS MODE (Direct horizontal preference management)
  // -----------------------------------------------------------------------
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 sm:py-12 max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8E4DD]">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="success">Travel Profile</Badge>
            {profile?.email && <span className="text-xs text-[#5C616B]">{profile.email}</span>}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#16181D]">
            Your Travel Preferences
          </h1>
          <p className="mt-1 text-sm text-[#5C616B]">
            Pre-fills future trips with your preferred pace, currency, dining needs, and mobility style.
          </p>
        </div>
        <Link href="/settings">
          <Button variant="outline" size="sm" className="gap-1.5">
            Account Overview
          </Button>
        </Link>
      </div>

      {error && <ErrorState message={error} />}
      {savedNotice && (
        <div className="rounded-xl border border-[#D1EBDF] bg-[#EAF5F0] px-4 py-3 text-sm text-[#0B4633]">
          {savedNotice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0F5C43]" />
              Style, Interests &amp; Pace
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#16181D]">Travel Styles</label>
              <div className="flex flex-wrap gap-2">
                {TRAVEL_STYLE_OPTIONS.map((item) => {
                  const active = travelStyles.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTravelStyles((prev) => toggleInList(prev, item))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#0F5C43] bg-[#0F5C43] text-white'
                          : 'border-[#DDD7CE] bg-white text-[#16181D] hover:bg-[#F3EFE9]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[#16181D]">Interests</label>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((item) => {
                  const active = interests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setInterests((prev) => toggleInList(prev, item))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                          : 'border-[#DDD7CE] bg-white text-[#5C616B] hover:bg-[#F3EFE9]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#F3EFE9]">
              {PACE_OPTIONS.map((pace) => {
                const active = travelPace === pace.value;
                return (
                  <button
                    key={pace.value}
                    type="button"
                    onClick={() => setTravelPace(pace.value)}
                    className={`rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-[#0F5C43] bg-[#EAF5F0]'
                        : 'border-[#E8E4DD] bg-white hover:bg-[#FAF8F5]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#16181D]">{pace.label}</div>
                    <div className="text-xs text-[#5C616B] mt-0.5">{pace.desc}</div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Currency, Budget Tier, Stays &amp; Getting Around</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#16181D]">Default Currency</label>
                <div className="flex flex-wrap gap-1.5">
                  {CURRENCY_OPTIONS.map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setPreferredCurrency(cur)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        preferredCurrency === cur
                          ? 'border-[#0F5C43] bg-[#0F5C43] text-white'
                          : 'border-[#DDD7CE] bg-white text-[#16181D]'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[#16181D]">Comfort Tier</label>
                <div className="flex flex-wrap gap-1.5">
                  {BUDGET_TIER_OPTIONS.map((tier) => (
                    <button
                      key={tier.value}
                      type="button"
                      onClick={() => setBudgetTier(tier.value)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        budgetTier === tier.value
                          ? 'border-[#0F5C43] bg-[#0F5C43] text-white'
                          : 'border-[#DDD7CE] bg-white text-[#16181D]'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#F3EFE9]">
              <label className="text-xs font-medium text-[#16181D]">Stay Styles</label>
              <div className="flex flex-wrap gap-1.5">
                {ACCOMMODATION_OPTIONS.map((item) => {
                  const active = accommodationPreferences.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setAccommodationPreferences((prev) => toggleInList(prev, item))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                          : 'border-[#DDD7CE] bg-white text-[#5C616B]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#F3EFE9]">
              <label className="text-xs font-medium text-[#16181D]">Preferred Transport</label>
              <div className="flex flex-wrap gap-1.5">
                {TRANSPORT_OPTIONS.map((item) => {
                  const active = transportationPreferences.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTransportationPreferences((prev) => toggleInList(prev, item))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                          : 'border-[#DDD7CE] bg-white text-[#5C616B]'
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

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#0F5C43]" />
              Dietary, Accessibility &amp; Personal Notes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#16181D]">Dietary Preferences</label>
              <div className="flex flex-wrap gap-1.5">
                {DIETARY_OPTIONS.map((item) => {
                  const active = dietaryPreferences.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleToggleDietary(item)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                          : 'border-[#DDD7CE] bg-white text-[#5C616B]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[#16181D]">Accessibility Needs</label>
              <div className="flex flex-wrap gap-1.5">
                {ACCESSIBILITY_OPTIONS.map((item) => {
                  const active = accessibilityNeeds.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setAccessibilityNeeds((prev) => toggleInList(prev, item))}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? 'border-[#0F5C43] bg-[#EAF5F0] text-[#0B4633]'
                          : 'border-[#DDD7CE] bg-white text-[#5C616B]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prefNotes" className="text-xs font-medium text-[#16181D]">
                Additional Travel Notes
              </label>
              <textarea
                id="prefNotes"
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="E.g., prefer direct morning trains under 4 hours, quiet neighborhoods..."
                className="w-full rounded-lg border border-[#DDD7CE] bg-white px-3.5 py-2 text-sm text-[#16181D] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/25 focus:border-[#0F5C43]"
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between gap-3 pt-1">
          <Link href="/dashboard">
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? 'Saving Preferences...' : 'Save Preference Changes'}
          </Button>
        </div>
      </form>
    </div>
  );
}
