import {
  HealthResponse,
  Trip,
  ItineraryDay,
  Activity,
  AccommodationOption,
  TransportationOption,
  BudgetBreakdown,
  AgentEvent,
  AgentRun,
  ApiResponseEnvelope,
  Money,
  Coordinates,
  User,
  UserPreference,
  UpdateUserPreferencesRequest,
  CuratedDestinationSummary,
  CuratedDestinationDetail,
  SavedDestinationStatus,
  InspirationSource,
  InspirationFinding,
  InspirationQuota,
  InspirationApprovalStatus,
  AnalyzeInspirationUrlRequest,
  UploadInspirationMediaRequest,
  ApplyFindingToTripResponse,
  BatchApplyFindingsRequest,
  BatchApplyFindingsResponse,
} from '@roamly/shared-types';
import { ApiClientError, NetworkError, UnauthorizedError } from './errors';

export interface ApiClientConfig {
  baseUrl: string;
  getAuthToken?: () => Promise<string | null> | string | null;
  headers?: Record<string, string>;
}

export interface CreateTripRequest {
  title: string;
  description?: string;
  start_date: string;
  end_date: string;
  destination_city: string;
  destination_country: string;
  origin_city?: string;
  origin_country?: string;
  party_size?: number;
  children_count?: number;
  children_ages?: number[];
  flexible_dates?: Record<string, unknown>;
  trip_preferences?: Record<string, unknown>;
  currency?: string;
  total_budget?: number;
}

export interface UpdateTripRequest {
  title?: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  origin_city?: string;
  origin_country?: string;
  party_size?: number;
  children_count?: number;
  children_ages?: number[];
  flexible_dates?: Record<string, unknown>;
  trip_preferences?: Record<string, unknown>;
  total_budget?: number;
}

export interface CreateItineraryDayRequest {
  day_number: number;
  date: string;
  theme_title?: string;
  weather_summary?: Record<string, unknown>;
}

export interface UpdateItineraryDayRequest {
  theme_title?: string;
  date?: string;
  weather_summary?: Record<string, unknown>;
}

export interface CreateActivityRequest {
  name: string;
  category?: string;
  description?: string;
  start_time?: string;
  end_time?: string;
  duration_minutes?: number;
  location_name: string;
  latitude: number;
  longitude: number;
  estimated_cost?: Money;
  booking_required?: boolean;
  booking_url?: string;
  order_index?: number;
  is_user_approved?: boolean;
  provenance_metadata?: Record<string, unknown>;
}

export interface UpdateActivityRequest {
  name?: string;
  category?: string;
  description?: string;
  start_time?: string;
  end_time?: string;
  duration_minutes?: number;
  location_name?: string;
  latitude?: number;
  longitude?: number;
  estimated_cost?: Money;
  booking_required?: boolean;
  booking_url?: string;
  order_index?: number;
  is_user_approved?: boolean;
  provenance_metadata?: Record<string, unknown>;
}

export interface WeatherForecast {
  forecast_date: string;
  temp_max_celsius: number;
  temp_min_celsius: number;
  weather_condition: string;
  precipitation_probability: number;
  uv_index: number;
  clothing_recommendations: string[];
  is_estimate?: boolean;
  estimate_note?: string | null;
}

export interface WeatherForecastParams {
  latitude: number;
  longitude: number;
  start_date: string;
  end_date: string;
}

export interface TripPlanRequest {
  preferences?: Record<string, unknown>;
  run_id?: string;
}

export interface AccommodationSelectionResponse {
  selectedId: string;
  accommodations: AccommodationOption[];
  budgetBreakdown: BudgetBreakdown;
}

export interface TransportationSelectionResponse {
  selectedId: string;
  transportationOptions: TransportationOption[];
  budgetBreakdown: BudgetBreakdown;
}

export interface TripPlanGenerationResponse {
  run_id: string;
  trip_id: string;
  status: string;
  model_identifier?: string;
  itinerary_days: ItineraryDay[];
  accommodations?: AccommodationOption[];
  transportation_options?: TransportationOption[];
  budget_breakdown: BudgetBreakdown;
  packing_list: string[];
}

export interface GeocodedLocation {
  city: string;
  country: string;
  display_name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface PlaceItem {
  id: string;
  name: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
  rating?: number | null;
}

export interface MutationResult {
  success: boolean;
  id: string;
}

export interface ExploreFilters {
  budget_tier?: string;
  interest?: string;
  collection?: string;
  region?: string;
  kid_friendly?: boolean;
  search?: string;
  match_my_preferences?: boolean;
}

function toCamelCaseKey(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

function toCamelCase<T>(input: unknown): T {
  if (Array.isArray(input)) {
    return input.map((item) => toCamelCase(item)) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      const camelKey = toCamelCaseKey(key);
      const normalized = toCamelCase(value);
      result[camelKey] = normalized;
      if (camelKey !== key && !(key in result)) {
        result[key] = normalized;
      }
    }
    return result as T;
  }
  return input as T;
}

export class RoamlyApiClient {
  private baseUrl: string;
  private getAuthToken?: () => Promise<string | null> | string | null;
  private customHeaders: Record<string, string>;

  constructor(config: ApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.getAuthToken = config.getAuthToken;
    this.customHeaders = config.headers || {};
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...this.customHeaders,
      ...((options.headers as Record<string, string>) || {}),
    };

    if (this.getAuthToken) {
      const token = await this.getAuthToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
    } catch (err: unknown) {
      throw new NetworkError(err instanceof Error ? err.message : 'Unknown network failure');
    }

    if (!response.ok) {
      let errorBody: unknown;
      try {
        errorBody = await response.json();
      } catch {
        errorBody = await response.text();
      }

      if (response.status === 401) {
        throw new UnauthorizedError('Unauthorized access');
      }

      const message =
        typeof errorBody === 'object' && errorBody !== null && 'error' in errorBody
          ? String((errorBody as { error: { message?: string } }).error?.message || response.statusText)
          : typeof errorBody === 'object' && errorBody !== null && 'detail' in errorBody
          ? String((errorBody as { detail: unknown }).detail)
          : `HTTP Error ${response.status}: ${response.statusText}`;

      throw new ApiClientError(message, response.status, errorBody);
    }

    const raw = (await response.json()) as unknown;
    return toCamelCase<T>(raw);
  }

  // -----------------------------------------------------------
  // Health
  // -----------------------------------------------------------

  public async getHealth(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/health');
  }

  // -----------------------------------------------------------
  // Users & Onboarding Preferences
  // -----------------------------------------------------------

  public async getMe(): Promise<ApiResponseEnvelope<User>> {
    return this.request<ApiResponseEnvelope<User>>('/api/v1/users/me');
  }

  public async getMyPreferences(): Promise<ApiResponseEnvelope<UserPreference | null>> {
    return this.request<ApiResponseEnvelope<UserPreference | null>>('/api/v1/users/me/preferences');
  }

  public async updateMyPreferences(
    data: UpdateUserPreferencesRequest
  ): Promise<ApiResponseEnvelope<User>> {
    return this.request<ApiResponseEnvelope<User>>('/api/v1/users/me/preferences', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public async skipOnboarding(): Promise<ApiResponseEnvelope<User>> {
    return this.request<ApiResponseEnvelope<User>>('/api/v1/users/me/onboarding/skip', {
      method: 'POST',
    });
  }

  // -----------------------------------------------------------
  // Explore Destinations & Saved Bookmarks
  // -----------------------------------------------------------

  public async getExploreDestinations(
    filters?: ExploreFilters
  ): Promise<ApiResponseEnvelope<CuratedDestinationSummary[]>> {
    const query = new URLSearchParams();
    if (filters?.budget_tier) query.set('budget_tier', filters.budget_tier);
    if (filters?.interest) query.set('interest', filters.interest);
    if (filters?.collection) query.set('collection', filters.collection);
    if (filters?.region) query.set('region', filters.region);
    if (filters?.kid_friendly !== undefined) {
      query.set('kid_friendly', String(filters.kid_friendly));
    }
    if (filters?.search) query.set('search', filters.search);
    if (filters?.match_my_preferences) query.set('match_my_preferences', 'true');

    const suffix = query.toString() ? `?${query.toString()}` : '';
    return this.request<ApiResponseEnvelope<CuratedDestinationSummary[]>>(
      `/api/v1/explore/destinations${suffix}`
    );
  }

  public async getExploreDestinationDetail(
    slug: string
  ): Promise<ApiResponseEnvelope<CuratedDestinationDetail>> {
    return this.request<ApiResponseEnvelope<CuratedDestinationDetail>>(
      `/api/v1/explore/destinations/${encodeURIComponent(slug)}`
    );
  }

  public async getSavedDestinations(): Promise<ApiResponseEnvelope<CuratedDestinationSummary[]>> {
    return this.request<ApiResponseEnvelope<CuratedDestinationSummary[]>>('/api/v1/explore/saved');
  }

  public async saveDestination(
    slug: string,
    notes?: string
  ): Promise<ApiResponseEnvelope<SavedDestinationStatus>> {
    return this.request<ApiResponseEnvelope<SavedDestinationStatus>>(
      `/api/v1/explore/saved/${encodeURIComponent(slug)}`,
      {
        method: 'POST',
        body: notes ? JSON.stringify({ notes }) : undefined,
      }
    );
  }

  public async unsaveDestination(slug: string): Promise<ApiResponseEnvelope<SavedDestinationStatus>> {
    return this.request<ApiResponseEnvelope<SavedDestinationStatus>>(
      `/api/v1/explore/saved/${encodeURIComponent(slug)}`,
      {
        method: 'DELETE',
      }
    );
  }

  // -----------------------------------------------------------
  // AI Inspiration Analysis & Approval Queue
  // -----------------------------------------------------------

  public async getInspirationQuota(): Promise<ApiResponseEnvelope<InspirationQuota>> {
    return this.request<ApiResponseEnvelope<InspirationQuota>>('/api/v1/inspirations/quota');
  }

  public async getInspirations(params?: {
    trip_id?: string;
    approval_status?: InspirationApprovalStatus;
  }): Promise<ApiResponseEnvelope<InspirationSource[]>> {
    const query = new URLSearchParams();
    if (params?.trip_id) query.set('trip_id', params.trip_id);
    if (params?.approval_status) query.set('approval_status', params.approval_status);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return this.request<ApiResponseEnvelope<InspirationSource[]>>(`/api/v1/inspirations${suffix}`);
  }

  public async analyzeInspirationUrl(
    data: AnalyzeInspirationUrlRequest
  ): Promise<ApiResponseEnvelope<InspirationSource>> {
    return this.request<ApiResponseEnvelope<InspirationSource>>('/api/v1/inspirations/analyze', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async uploadInspirationMedia(
    data: UploadInspirationMediaRequest
  ): Promise<ApiResponseEnvelope<InspirationSource>> {
    return this.request<ApiResponseEnvelope<InspirationSource>>('/api/v1/inspirations/upload', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async updateInspirationFindingStatus(
    findingId: string,
    approvalStatus: InspirationApprovalStatus,
    tripId?: string
  ): Promise<ApiResponseEnvelope<InspirationFinding>> {
    return this.request<ApiResponseEnvelope<InspirationFinding>>(
      `/api/v1/inspirations/findings/${encodeURIComponent(findingId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          approval_status: approvalStatus,
          ...(tripId ? { trip_id: tripId } : {}),
        }),
      }
    );
  }

  public async applyFindingToTrip(
    findingId: string,
    tripId: string,
    dayNumber?: number
  ): Promise<ApiResponseEnvelope<ApplyFindingToTripResponse>> {
    return this.request<ApiResponseEnvelope<ApplyFindingToTripResponse>>(
      `/api/v1/inspirations/findings/${encodeURIComponent(findingId)}/apply-to-trip`,
      {
        method: 'POST',
        body: JSON.stringify({
          trip_id: tripId,
          ...(dayNumber !== undefined ? { day_number: dayNumber } : {}),
        }),
      }
    );
  }

  public async applyFindingsBatch(
    data: BatchApplyFindingsRequest
  ): Promise<ApiResponseEnvelope<BatchApplyFindingsResponse>> {
    return this.request<ApiResponseEnvelope<BatchApplyFindingsResponse>>(
      '/api/v1/inspirations/apply-batch',
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  }

  public async deleteInspirationSource(
    sourceId: string
  ): Promise<ApiResponseEnvelope<MutationResult>> {
    return this.request<ApiResponseEnvelope<MutationResult>>(
      `/api/v1/inspirations/${encodeURIComponent(sourceId)}`,
      {
        method: 'DELETE',
      }
    );
  }

  // -----------------------------------------------------------
  // Trips
  // -----------------------------------------------------------

  public async getTrips(): Promise<ApiResponseEnvelope<Trip[]>> {
    return this.request<ApiResponseEnvelope<Trip[]>>('/api/v1/trips');
  }

  public async getTripById(id: string): Promise<ApiResponseEnvelope<Trip>> {
    return this.request<ApiResponseEnvelope<Trip>>(`/api/v1/trips/${encodeURIComponent(id)}`);
  }

  public async createTrip(data: CreateTripRequest): Promise<ApiResponseEnvelope<Trip>> {
    return this.request<ApiResponseEnvelope<Trip>>('/api/v1/trips', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async updateTrip(id: string, data: UpdateTripRequest): Promise<ApiResponseEnvelope<Trip>> {
    return this.request<ApiResponseEnvelope<Trip>>(`/api/v1/trips/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public async deleteTrip(id: string): Promise<ApiResponseEnvelope<MutationResult>> {
    return this.request<ApiResponseEnvelope<MutationResult>>(`/api/v1/trips/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public async getTripBudget(tripId: string): Promise<ApiResponseEnvelope<BudgetBreakdown>> {
    return this.request<ApiResponseEnvelope<BudgetBreakdown>>(`/api/v1/trips/${encodeURIComponent(tripId)}/budget`);
  }

  public async getTripAccommodations(
    tripId: string
  ): Promise<ApiResponseEnvelope<AccommodationOption[]>> {
    return this.request<ApiResponseEnvelope<AccommodationOption[]>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/accommodations`
    );
  }

  public async selectTripAccommodation(
    tripId: string,
    optionId: string
  ): Promise<ApiResponseEnvelope<AccommodationSelectionResponse>> {
    return this.request<ApiResponseEnvelope<AccommodationSelectionResponse>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/accommodations/${encodeURIComponent(optionId)}/select`,
      { method: 'POST' }
    );
  }

  public async getTripTransportation(
    tripId: string
  ): Promise<ApiResponseEnvelope<TransportationOption[]>> {
    return this.request<ApiResponseEnvelope<TransportationOption[]>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/transportation`
    );
  }

  public async selectTripTransportation(
    tripId: string,
    optionId: string
  ): Promise<ApiResponseEnvelope<TransportationSelectionResponse>> {
    return this.request<ApiResponseEnvelope<TransportationSelectionResponse>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/transportation/${encodeURIComponent(optionId)}/select`,
      { method: 'POST' }
    );
  }

  // -----------------------------------------------------------
  // Itinerary Days
  // -----------------------------------------------------------

  public async getItineraryDays(tripId: string): Promise<ApiResponseEnvelope<ItineraryDay[]>> {
    return this.request<ApiResponseEnvelope<ItineraryDay[]>>(`/api/v1/trips/${encodeURIComponent(tripId)}/days`);
  }

  public async getItineraryDay(tripId: string, dayId: string): Promise<ApiResponseEnvelope<ItineraryDay>> {
    return this.request<ApiResponseEnvelope<ItineraryDay>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}`
    );
  }

  public async createItineraryDay(
    tripId: string,
    data: CreateItineraryDayRequest
  ): Promise<ApiResponseEnvelope<ItineraryDay>> {
    return this.request<ApiResponseEnvelope<ItineraryDay>>(`/api/v1/trips/${encodeURIComponent(tripId)}/days`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public async updateItineraryDay(
    tripId: string,
    dayId: string,
    data: UpdateItineraryDayRequest
  ): Promise<ApiResponseEnvelope<ItineraryDay>> {
    return this.request<ApiResponseEnvelope<ItineraryDay>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    );
  }

  public async deleteItineraryDay(tripId: string, dayId: string): Promise<ApiResponseEnvelope<MutationResult>> {
    return this.request<ApiResponseEnvelope<MutationResult>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}`,
      {
        method: 'DELETE',
      }
    );
  }

  // -----------------------------------------------------------
  // Activities
  // -----------------------------------------------------------

  public async getActivities(tripId: string, dayId: string): Promise<ApiResponseEnvelope<Activity[]>> {
    return this.request<ApiResponseEnvelope<Activity[]>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/activities`
    );
  }

  public async getActivity(
    tripId: string,
    dayId: string,
    activityId: string
  ): Promise<ApiResponseEnvelope<Activity>> {
    return this.request<ApiResponseEnvelope<Activity>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/activities/${encodeURIComponent(
        activityId
      )}`
    );
  }

  public async createActivity(
    tripId: string,
    dayId: string,
    data: CreateActivityRequest
  ): Promise<ApiResponseEnvelope<Activity>> {
    return this.request<ApiResponseEnvelope<Activity>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/activities`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  }

  public async updateActivity(
    tripId: string,
    dayId: string,
    activityId: string,
    data: UpdateActivityRequest
  ): Promise<ApiResponseEnvelope<Activity>> {
    return this.request<ApiResponseEnvelope<Activity>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/activities/${encodeURIComponent(
        activityId
      )}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    );
  }

  public async deleteActivity(
    tripId: string,
    dayId: string,
    activityId: string
  ): Promise<ApiResponseEnvelope<MutationResult>> {
    return this.request<ApiResponseEnvelope<MutationResult>>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/days/${encodeURIComponent(dayId)}/activities/${encodeURIComponent(
        activityId
      )}`,
      {
        method: 'DELETE',
      }
    );
  }

  // -----------------------------------------------------------
  // Weather
  // -----------------------------------------------------------

  public async getWeatherForecast(
    params: WeatherForecastParams
  ): Promise<ApiResponseEnvelope<WeatherForecast[]>> {
    const query = new URLSearchParams({
      latitude: params.latitude.toString(),
      longitude: params.longitude.toString(),
      start_date: params.start_date,
      end_date: params.end_date,
    });
    return this.request<ApiResponseEnvelope<WeatherForecast[]>>(`/api/v1/weather/forecast?${query.toString()}`);
  }

  // -----------------------------------------------------------
  // Places & Geocoding
  // -----------------------------------------------------------

  public async geocodeDestination(
    city: string,
    country: string
  ): Promise<ApiResponseEnvelope<GeocodedLocation>> {
    const query = new URLSearchParams({ city, country });
    return this.request<ApiResponseEnvelope<GeocodedLocation>>(`/api/v1/places/geocode?${query.toString()}`);
  }

  public async searchPlaces(
    queryText: string,
    city: string,
    limit: number = 10
  ): Promise<ApiResponseEnvelope<PlaceItem[]>> {
    const query = new URLSearchParams({
      query: queryText,
      city,
      limit: limit.toString(),
    });
    return this.request<ApiResponseEnvelope<PlaceItem[]>>(`/api/v1/places/search?${query.toString()}`);
  }

  // -----------------------------------------------------------
  // AI Travel Agents & Realtime Streaming
  // -----------------------------------------------------------

  public async generateTripPlan(
    tripId: string,
    data: TripPlanRequest = {}
  ): Promise<ApiResponseEnvelope<TripPlanGenerationResponse>> {
    return this.request<ApiResponseEnvelope<TripPlanGenerationResponse>>(
      `/api/v1/agents/trips/${encodeURIComponent(tripId)}/plan`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  }

  public async getAgentRun(runId: string): Promise<ApiResponseEnvelope<AgentRun>> {
    return this.request<ApiResponseEnvelope<AgentRun>>(`/api/v1/agents/runs/${encodeURIComponent(runId)}`);
  }

  public async getAgentRunEvents(runId: string): Promise<ApiResponseEnvelope<AgentEvent[]>> {
    return this.request<ApiResponseEnvelope<AgentEvent[]>>(
      `/api/v1/agents/runs/${encodeURIComponent(runId)}/events`
    );
  }

  public streamAgentRun(
    runId: string,
    onEvent: (event: AgentEvent) => void,
    onError?: (error: Error) => void,
    tripId?: string
  ): () => void {
    const query = tripId ? `?trip_id=${encodeURIComponent(tripId)}` : '';
    const url = `${this.baseUrl}/api/v1/agents/runs/${encodeURIComponent(runId)}/stream${query}`;
    const controller = new AbortController();

    (async () => {
      try {
        const headers: Record<string, string> = {
          Accept: 'text/event-stream',
          ...this.customHeaders,
        };
        if (this.getAuthToken) {
          const token = await this.getAuthToken();
          if (token) {
            headers['Authorization'] = `Bearer ${token}`;
          }
        }

        const response = await fetch(url, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new ApiClientError(`SSE connection failed (${response.status})`, response.status);
        }
        if (!response.body) {
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const rawBlock = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);

            const dataLines = rawBlock
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trimStart());

            if (dataLines.length > 0) {
              try {
                const parsed = JSON.parse(dataLines.join('\n')) as unknown;
                onEvent(toCamelCase<AgentEvent>(parsed));
              } catch (parseErr) {
                if (onError) {
                  onError(
                    parseErr instanceof Error
                      ? parseErr
                      : new Error('Failed to parse SSE payload')
                  );
                }
              }
            }

            boundary = buffer.indexOf('\n\n');
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        if (onError) {
          onError(err instanceof Error ? err : new Error('SSE stream disconnected'));
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }
}
