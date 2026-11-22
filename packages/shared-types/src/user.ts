export type TravelPace = 'relaxed' | 'balanced' | 'fast_paced';

export type BudgetTier = 'ultra_budget' | 'budget' | 'moderate' | 'upscale' | 'luxury';

export interface UserPreference {
  id: string;
  userId: string;
  travelStyles: string[];
  interests: string[];
  preferredActivities: string[];
  accommodationPreferences: string[];
  transportationPreferences: string[];
  dietaryPreferences: string[];
  travelPace: TravelPace;
  budgetTier: BudgetTier;
  accessibilityNeeds: string[];
  thisOrThatChoices: Record<string, string>;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateUserPreferencesRequest {
  travel_styles?: string[];
  interests?: string[];
  preferred_activities?: string[];
  accommodation_preferences?: string[];
  transportation_preferences?: string[];
  dietary_preferences?: string[];
  travel_pace?: TravelPace;
  budget_tier?: BudgetTier;
  accessibility_needs?: string[];
  this_or_that_choices?: Record<string, string>;
  notes?: string | null;
  preferred_currency?: string;
  full_name?: string | null;
}

export interface User {
  id: string; // Supabase auth UUID
  email: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  preferredCurrency: string;
  locale: string;
  onboardingCompleted: boolean;
  preferences?: UserPreference | null;
  createdAt: string;
  updatedAt: string;
}

export interface Traveler {
  id: string;
  userId?: string; // Optional if non-registered guest traveler in a group trip
  tripId: string;
  name: string;
  email?: string;
  ageCategory: 'adult' | 'teen' | 'child' | 'infant';
  dietaryRestrictions: string[];
  mobilityNeeds?: string[];
  preferencesNotes?: string;
  createdAt: string;
  updatedAt: string;
}
