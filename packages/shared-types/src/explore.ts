import { Coordinates, ProvenanceMetadata } from './common';

export interface DailyCostBreakdown {
  lodging: number;
  dining: number;
  activities: number;
  localTransit: number;
  totalUsd: number;
  currency: string;
}

export interface CuratedDestinationSummary {
  id: string;
  slug: string;
  name: string;
  country: string;
  region: string;
  tagline: string;
  description: string;
  coordinates: Coordinates;
  timezone: string;
  collectionTags: string[];
  interestTags: string[];
  budgetTier: 'budget' | 'moderate' | 'upscale' | string;
  estimatedDailyCostUsd: number;
  dailyCostBreakdown: DailyCostBreakdown;
  bestMonths: string[];
  kidFriendly: boolean;
  suggestedDays: number;
  heroImageUrl: string;
  imageAttribution: string;
  costProvenance: ProvenanceMetadata;
  isSaved: boolean;
  matchedInterests: string[];
  preferenceMatchScore: number;
}

export interface ExplorePlaceHighlight {
  id: string;
  name: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
}

export interface ExploreWeatherPreviewDay {
  forecastDate: string;
  tempMaxCelsius: number;
  tempMinCelsius: number;
  weatherCondition: string;
  precipitationProbability: number;
  isEstimate: boolean;
}

export interface CuratedDestinationDetail extends CuratedDestinationSummary {
  highlightsPois: ExplorePlaceHighlight[];
  poisProvenance: ProvenanceMetadata;
  weatherPreview: ExploreWeatherPreviewDay[];
  weatherProvenance: ProvenanceMetadata;
}

export interface SavedDestinationStatus {
  success: boolean;
  destinationSlug: string;
  isSaved: boolean;
}
