'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Bed,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Compass,
  Loader2,
  RefreshCw,
  Train,
  Wallet,
} from 'lucide-react';
import { TripPlanGenerationResponse } from '@roamly/api-client';
import { AgentEvent } from '@roamly/shared-types';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type PlanningStepKey =
  | 'weather'
  | 'accommodation'
  | 'transportation'
  | 'itinerary'
  | 'budget';

interface TravelerMilestone {
  key: PlanningStepKey;
  title: string;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const TRAVELER_MILESTONES: TravelerMilestone[] = [
  {
    key: 'weather',
    title: 'Checking destination & local forecast',
    subtitle: 'Grounding highlights, weather conditions, and wardrobe essentials',
    Icon: CloudSun,
  },
  {
    key: 'accommodation',
    title: 'Comparing stays & neighborhood options',
    subtitle: 'Calibrating nightly hotel and apartment estimates to your budget',
    Icon: Bed,
  },
  {
    key: 'transportation',
    title: 'Estimating arrival & local transit',
    subtitle: 'Sizing route fares and local mobility options for your group',
    Icon: Train,
  },
  {
    key: 'itinerary',
    title: 'Curating daily stops & pacing',
    subtitle: 'Balancing dining, rest windows, highlights, and pinned spots',
    Icon: Compass,
  },
  {
    key: 'budget',
    title: 'Balancing total budget & saving workspace',
    subtitle: 'Combining stays, transit, and activities into one deterministic total',
    Icon: Wallet,
  },
];

function mapEventToMilestone(event: AgentEvent): PlanningStepKey {
  const stage = (event.stageName || '').toLowerCase();
  const role = (event.agentRole || '').toLowerCase();
  if (
    stage.includes('weather') ||
    stage.includes('destination') ||
    stage.includes('planning_started') ||
    role.includes('weather') ||
    role === 'destination_discovery' ||
    role === 'orchestrator'
  ) {
    return 'weather';
  }
  if (stage.includes('accommodation') || role === 'accommodation') {
    return 'accommodation';
  }
  if (stage.includes('transportation') || role === 'transportation') {
    return 'transportation';
  }
  if (stage.includes('budget') || stage.includes('persist') || role === 'budget') {
    return 'budget';
  }
  return 'itinerary';
}

export interface PlanningProgressProps {
  destinationName: string;
  isRunning: boolean;
  events: AgentEvent[];
  error?: string | null;
  onRetry?: () => void;
  onDismissError?: () => void;
  className?: string;
}

export function PlanningProgress({
  destinationName,
  isRunning,
  events,
  error,
  onRetry,
  onDismissError,
  className,
}: PlanningProgressProps) {
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const stepStates: Record<PlanningStepKey, 'pending' | 'active' | 'done' | 'failed'> = {
    weather: 'pending',
    accommodation: 'pending',
    transportation: 'pending',
    itinerary: 'pending',
    budget: 'pending',
  };

  for (const ev of events) {
    const key = mapEventToMilestone(ev);
    if (ev.status === 'failed') {
      stepStates[key] = 'failed';
    } else if (ev.status === 'completed') {
      stepStates[key] = 'done';
    } else if (ev.status === 'started' || ev.status === 'in_progress') {
      if (stepStates[key] !== 'done') {
        stepStates[key] = 'active';
      }
    }
  }

  // Ensure monotonic clarity along ordered workflow milestones
  const order: PlanningStepKey[] = [
    'weather',
    'accommodation',
    'transportation',
    'itinerary',
    'budget',
  ];
  let highestReached = -1;
  order.forEach((key, idx) => {
    if (stepStates[key] !== 'pending') {
      highestReached = idx;
    }
  });
  if (isRunning && highestReached === -1) {
    stepStates.weather = 'active';
  } else {
    for (let i = 0; i < highestReached; i += 1) {
      const k = order[i];
      if (stepStates[k] === 'pending' || stepStates[k] === 'active') {
        stepStates[k] = 'done';
      }
    }
  }

  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const allCompleted =
    !isRunning && !error && stepStates.budget === 'done' && events.length > 0;

  return (
    <div
      className={cn(
        'glass-float rounded-2xl border border-[#DDD7CE] p-5 sm:p-6 shadow-md space-y-5',
        className
      )}
      role="status"
      aria-live="polite"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0F5C43]">
            {error ? (
              <AlertCircle className="w-4 h-4 text-[#C93B3B]" />
            ) : isRunning ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#0F5C43]" />
            ) : (
              <CalendarCheck2 className="w-4 h-4 text-[#0F5C43]" />
            )}
            <span>
              {error
                ? 'Needs attention'
                : isRunning
                ? `Designing ${destinationName}`
                : `${destinationName} plan ready`}
            </span>
          </div>
          <h3 className="font-display text-xl font-semibold text-[#16181D]">
            {error
              ? 'We hit a snag preparing your itinerary'
              : isRunning
              ? 'Crafting your personalized itinerary'
              : 'Your trip workspace has been updated'}
          </h3>
          {latestEvent && !error && (
            <p className="text-xs text-[#5C616B]">{latestEvent.message}</p>
          )}
        </div>
      </div>

      {/* Traveler Milestones */}
      <div className="space-y-2.5">
        {TRAVELER_MILESTONES.map((milestone) => {
          const state = stepStates[milestone.key];
          const StepIcon = milestone.Icon;

          return (
            <div
              key={milestone.key}
              className={cn(
                'flex items-start gap-3.5 rounded-xl border px-4 py-3 transition-colors',
                state === 'active'
                  ? 'bg-white border-[#0F5C43]/35 shadow-xs'
                  : state === 'done'
                  ? 'bg-[#EAF5F0]/60 border-[#C6E5D7]'
                  : state === 'failed'
                  ? 'bg-[#FDF4F4] border-[#F2CACA]'
                  : 'bg-white/60 border-[#E8E4DD] opacity-75'
              )}
            >
              <div
                className={cn(
                  'h-8 w-8 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                  state === 'done'
                    ? 'bg-[#0F5C43] text-white'
                    : state === 'active'
                    ? 'bg-[#EAF5F0] text-[#0F5C43]'
                    : state === 'failed'
                    ? 'bg-[#C93B3B] text-white'
                    : 'bg-[#F3EFE9] text-[#7A7E87]'
                )}
              >
                {state === 'done' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : state === 'active' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : state === 'failed' ? (
                  <AlertCircle className="w-4 h-4" />
                ) : (
                  <StepIcon className="w-4 h-4" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#16181D]">{milestone.title}</div>
                <p className="text-xs text-[#5C616B] mt-0.5">{milestone.subtitle}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recoverable error */}
      {error && (
        <div className="rounded-xl border border-[#F2CACA] bg-[#FDF4F4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#7A1E1E] leading-relaxed">{error}</p>
          <div className="flex items-center gap-2 shrink-0">
            {onDismissError && (
              <Button type="button" size="sm" variant="ghost" onClick={onDismissError}>
                Dismiss
              </Button>
            )}
            {onRetry && (
              <Button type="button" size="sm" onClick={onRetry} className="gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" />
                Try Again
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Optional collapsed technical log */}
      {events.length > 0 && (
        <div className="pt-1 border-t border-[#E8E4DD]">
          <button
            type="button"
            onClick={() => setShowTechnicalDetails((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C616B] hover:text-[#16181D] transition-colors"
          >
            {showTechnicalDetails ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Hide step log
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                View step updates ({events.length})
              </>
            )}
          </button>

          {showTechnicalDetails && (
            <div className="mt-3 max-h-40 overflow-y-auto rounded-xl bg-white/80 border border-[#E8E4DD] p-3 space-y-1.5 text-xs">
              {events.map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-2 text-[#363A43]">
                  <span className="truncate">{ev.message}</span>
                  <span className="text-[11px] text-[#7A7E87] shrink-0 capitalize">
                    {ev.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {allCompleted && (
        <div className="text-xs text-[#0B4633] font-medium">
          Plan finalized and saved to your itinerary workspace.
        </div>
      )}
    </div>
  );
}

/**
 * Coordinates authenticated SSE progress streaming alongside `generateTripPlan`
 * so callers receive live traveler milestones.
 */
export async function runTripPlanWithProgress(
  tripId: string,
  options: {
    preferences?: Record<string, unknown>;
    onEvent: (event: AgentEvent) => void;
  }
): Promise<TripPlanGenerationResponse> {
  const runId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  let unsubscribe: (() => void) | null = null;
  try {
    unsubscribe = apiClient.streamAgentRun(
      runId,
      (ev) => {
        options.onEvent(ev);
      },
      () => {
        // SSE may close cleanly or disconnect; the POST call returns the authoritative result.
      },
      tripId
    );
  } catch {
    unsubscribe = null;
  }

  try {
    const res = await apiClient.generateTripPlan(tripId, {
      preferences: options.preferences,
      run_id: runId,
    });
    return res.data;
  } finally {
    if (unsubscribe) {
      unsubscribe();
    }
  }
}
