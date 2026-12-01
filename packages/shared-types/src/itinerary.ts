import { Coordinates, Money, ProvenanceMetadata } from './common';
import { AccommodationType, ActivityCategory, TransportMode } from './enums';

export interface Activity {
  id: string;
  itineraryDayId: string;
  name: string;
  category: ActivityCategory;
  description?: string;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes: number;
  locationName: string;
  coordinates: Coordinates;
  estimatedCost?: Money;
  bookingRequired: boolean;
  bookingUrl?: string;
  orderIndex: number;
  isUserApproved?: boolean;
  provenance: ProvenanceMetadata;
  provenanceMetadata?: {
    source?: string;
    sourceType?: string;
    sourceTitle?: string;
    findingId?: string;
    sourceEvidence?: string;
    geoVerified?: boolean;
  };
}

export interface AccommodationOption {
  id: string;
  tripId: string;
  name: string;
  type: AccommodationType | string;
  checkInDate: string;
  checkOutDate: string;
  address: string;
  coordinates: Coordinates;
  pricePerNight: Money;
  totalPrice: Money;
  selected: boolean;
  rating?: number | null;
  amenities: string[];
  bookingUrl?: string | null;
  provenance?: ProvenanceMetadata;
  provenanceMetadata?: Record<string, unknown>;
}

export interface TransportationOption {
  id: string;
  tripId: string;
  mode: TransportMode | string;
  departureTime: string; // ISO 8601
  arrivalTime: string; // ISO 8601
  originName: string;
  originCoordinates?: Coordinates;
  destinationName: string;
  destinationCoordinates?: Coordinates;
  carrierOrProvider?: string | null;
  estimatedCost: Money;
  selected: boolean;
  carbonEmissionKg?: number;
  bookingUrl?: string | null;
  provenance?: ProvenanceMetadata;
  provenanceMetadata?: Record<string, unknown>;
}

export interface ItineraryDay {
  id: string;
  tripId: string;
  dayNumber: number; // 1-indexed
  date: string; // YYYY-MM-DD
  themeTitle?: string;
  weatherSummary?: {
    expectedTemperatureCelsius: number;
    weatherCondition: string;
    precipitationProbability: number;
    recommendedClothing: string[];
  };
  activities: Activity[];
  dailyEstimatedCost: Money;
}
