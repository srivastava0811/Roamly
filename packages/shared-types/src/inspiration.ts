export type InspirationApprovalStatus =
  | 'pending'
  | 'approved'
  | 'saved_for_later'
  | 'rejected';

export interface InspirationFinding {
  id: string;
  sourceId: string;
  tripId?: string | null;
  userId: string;
  category: string;
  name: string;
  cityHint?: string | null;
  countryHint?: string | null;
  description?: string | null;
  sourceEvidence: string;
  confidenceScore: number;
  estimatedCostTier?: string | null;
  geoVerified: boolean;
  verificationStatus: string;
  verifiedAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  approvalStatus: InspirationApprovalStatus | string;
  pinnedActivityId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InspirationSource {
  id: string;
  userId: string;
  tripId?: string | null;
  sourceType: string;
  sourceUrl?: string | null;
  title?: string | null;
  authorOrPublisher?: string | null;
  thumbnailUrl?: string | null;
  extractionStatus: string;
  extractionMode: string;
  extractedSummary?: string | null;
  uncertaintyNotes?: string | null;
  modelIdentifier?: string | null;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  cacheHit: boolean;
  findings: InspirationFinding[];
  createdAt: string;
  updatedAt: string;
}

export interface InspirationQuota {
  urlAnalysesUsedToday: number;
  urlAnalysesLimitPerDay: number;
  uploadAnalysesUsedToday: number;
  uploadAnalysesLimitPerDay: number;
}

export interface AnalyzeInspirationUrlRequest {
  url?: string;
  user_caption?: string;
  trip_id?: string;
  city_hint?: string;
}

export interface UploadInspirationMediaRequest {
  filename: string;
  mime_type: string;
  base64_data: string;
  user_notes?: string;
  trip_id?: string;
  city_hint?: string;
}

export interface ApplyFindingToTripResponse {
  finding: InspirationFinding;
  activityId: string;
  itineraryDayId: string;
  dayNumber: number;
}

export interface BatchApplyFindingsRequest {
  trip_id: string;
  finding_ids: string[];
  day_assignments?: Record<string, number>;
}

export interface BatchApplyFindingsResponse {
  applied: ApplyFindingToTripResponse[];
  totalApplied: number;
}
