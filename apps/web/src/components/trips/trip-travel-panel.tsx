'use client';

import React from 'react';
import {
  ArrowRight,
  Bus,
  Car,
  Check,
  Compass,
  ExternalLink,
  Info,
  Plane,
  Sparkles,
  Train,
} from 'lucide-react';
import { Coordinates, TransportationOption } from '@roamly/shared-types';
import { formatMoney } from '@roamly/shared-utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DrivingRouteMap } from '@/components/maps/driving-route-map';
import { cn } from '@/lib/utils';

export type ArrivalTravelMode = 'flight' | 'drive' | 'train' | 'bus' | 'auto';

const MODE_OPTIONS: {
  id: ArrivalTravelMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'flight', label: 'Flying', Icon: Plane },
  { id: 'drive', label: 'Driving', Icon: Car },
  { id: 'train', label: 'Train / Rail', Icon: Train },
  { id: 'bus', label: 'Bus / Coach', Icon: Bus },
  { id: 'auto', label: 'Flexible', Icon: Compass },
];

export interface TripTravelPanelProps {
  destinationName: string;
  originName?: string | null;
  originCoordinates?: Coordinates | null;
  destinationCoordinates?: Coordinates | null;
  startDate: string;
  endDate: string;
  arrivalTravelMode: ArrivalTravelMode;
  switchingMode?: boolean;
  transportationOptions: TransportationOption[];
  selectingTransitId?: string | null;
  onChangeArrivalTravelMode: (mode: ArrivalTravelMode) => void;
  onSelectTransportation: (optionId: string) => void;
  onGeneratePlan: () => void;
  onEditOrigin?: () => void;
}

interface LegSummary {
  date?: string;
  depart?: string;
  arrive?: string;
  summary?: string;
}

interface LocalGuideInfo {
  airport_transfer_tip?: string;
  airportTransferTip?: string;
  transit_card_tip?: string;
  transitCardTip?: string;
  walking_and_rideshare_tip?: string;
  walkingAndRideshareTip?: string;
}

function getTransportIcon(mode: string) {
  const m = mode.toLowerCase();
  if (m === 'flight') return Plane;
  if (m === 'train' || m === 'subway') return Train;
  if (m === 'drive' || m === 'rideshare') return Car;
  return Bus;
}

export function TripTravelPanel({
  destinationName,
  originName,
  originCoordinates,
  destinationCoordinates,
  startDate,
  endDate,
  arrivalTravelMode,
  switchingMode,
  transportationOptions,
  selectingTransitId,
  onChangeArrivalTravelMode,
  onSelectTransportation,
  onGeneratePlan,
  onEditOrigin,
}: TripTravelPanelProps) {
  const arrivalOptions = transportationOptions.filter(
    (opt) => (opt.provenanceMetadata?.travelScope || opt.provenanceMetadata?.travel_scope || 'arrival_departure') === 'arrival_departure'
  );
  const localOptions = transportationOptions.filter(
    (opt) => (opt.provenanceMetadata?.travelScope || opt.provenanceMetadata?.travel_scope) === 'local_transit'
  );

  const selectedArrival = arrivalOptions.find((o) => o.selected) || arrivalOptions[0];
  const isDrivingActive =
    arrivalTravelMode === 'drive' || selectedArrival?.mode.toLowerCase() === 'drive';

  const driveRoadKm =
    typeof selectedArrival?.provenanceMetadata?.roadDistanceKm === 'number'
      ? selectedArrival.provenanceMetadata.roadDistanceKm
      : typeof selectedArrival?.provenanceMetadata?.road_distance_km === 'number'
      ? selectedArrival.provenanceMetadata.road_distance_km
      : undefined;

  const driveHours =
    typeof selectedArrival?.provenanceMetadata?.estimatedDriveHours === 'number'
      ? selectedArrival.provenanceMetadata.estimatedDriveHours
      : typeof selectedArrival?.provenanceMetadata?.estimated_drive_hours === 'number'
      ? selectedArrival.provenanceMetadata.estimated_drive_hours
      : undefined;

  const localGuideRaw = (localOptions[0]?.provenanceMetadata?.localGuide ||
    localOptions[0]?.provenanceMetadata?.local_guide) as LocalGuideInfo | undefined;

  const airportTip =
    localGuideRaw?.airportTransferTip ||
    localGuideRaw?.airport_transfer_tip ||
    `Rail or express airport shuttles typically reach central ${destinationName} in 25–45 minutes.`;
  const cardTip =
    localGuideRaw?.transitCardTip ||
    localGuideRaw?.transit_card_tip ||
    `Pick up a contactless transit card on Day 1 for easy metro, tram, and bus hops.`;
  const walkTip =
    localGuideRaw?.walkingAndRideshareTip ||
    localGuideRaw?.walking_and_rideshare_tip ||
    `Cluster daytime sights into walkable loops and use rideshares for evening dining.`;

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar */}
      <Card>
        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5C43]">
              Initial Travel Mode
            </div>
            <p className="text-xs text-[#5C616B]">
              Choose how you&apos;re traveling to {destinationName} ({startDate} – {endDate}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.Icon;
              const active = arrivalTravelMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={switchingMode}
                  onClick={() => onChangeArrivalTravelMode(opt.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
                    active
                      ? 'bg-[#0F5C43] text-white border-[#0F5C43]'
                      : 'bg-white text-[#5C616B] border-[#DDD7CE] hover:bg-[#F3EFE9] hover:text-[#16181D]'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section 1: Initial Arrival & Departure */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                {isDrivingActive ? (
                  <Car className="w-5 h-5 text-[#0F5C43]" />
                ) : (
                  <Plane className="w-5 h-5 text-[#0F5C43]" />
                )}
                Getting There &amp; Back ({originName || 'Departure'} ↔ {destinationName})
              </CardTitle>
              <CardDescription>
                Compare round-trip options matched to your chosen mode and party size.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-[11px]">
              Round-trip estimates
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isDrivingActive && (
            <DrivingRouteMap
              originName={originName}
              originCoordinates={originCoordinates}
              destinationName={destinationName}
              destinationCoordinates={destinationCoordinates}
              fallbackDistanceKm={driveRoadKm}
              estimatedHours={driveHours}
              onEditOrigin={onEditOrigin}
            />
          )}

          {arrivalOptions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DDD7CE] bg-[#FAF8F5] p-6 text-center space-y-3">
              <p className="text-xs text-[#5C616B]">
                Generate your trip plan to inspect tailored arrival and departure options.
              </p>
              <Button type="button" size="sm" onClick={onGeneratePlan} className="gap-1.5">
                <Sparkles className="w-4 h-4" />
                Generate Travel Options
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {arrivalOptions.map((option) => {
                const ModeIcon = getTransportIcon(option.mode);
                const isBusy = selectingTransitId === option.id;
                const outbound = (option.provenanceMetadata?.outboundLeg ||
                  option.provenanceMetadata?.outbound_leg) as LegSummary | undefined;
                const returnLeg = (option.provenanceMetadata?.returnLeg ||
                  option.provenanceMetadata?.return_leg) as LegSummary | undefined;
                const notes =
                  typeof option.provenanceMetadata?.notes === 'string'
                    ? option.provenanceMetadata.notes
                    : 'Round-trip estimate calibrated by route and party size.';

                return (
                  <div
                    key={option.id}
                    className={cn(
                      'rounded-2xl border p-4 transition-colors space-y-3',
                      option.selected
                        ? 'border-[#0F5C43] bg-[#EAF5F0]/60'
                        : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                    )}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-[#F3EFE9] text-[#0F5C43] flex items-center justify-center shrink-0 mt-0.5">
                          <ModeIcon className="w-4 h-4" />
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-display text-base font-semibold text-[#16181D]">
                              {option.carrierOrProvider || `${option.originName} to ${option.destinationName}`}
                            </h4>
                            <Badge variant="secondary" className="capitalize text-[10px]">
                              {option.mode}
                            </Badge>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5C616B]">
                            <div className="rounded-lg bg-[#FAF8F5] border border-[#E8E4DD] px-2.5 py-1.5">
                              <span className="font-semibold text-[#16181D]">Outbound:</span>{' '}
                              {outbound?.summary || `${option.originName} -> ${option.destinationName}`}
                            </div>
                            <div className="rounded-lg bg-[#FAF8F5] border border-[#E8E4DD] px-2.5 py-1.5">
                              <span className="font-semibold text-[#16181D]">Return:</span>{' '}
                              {returnLeg?.summary || `${option.destinationName} -> ${option.originName}`}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 tabular-nums">
                        <div className="font-display text-lg font-semibold text-[#0F5C43]">
                          {formatMoney(option.estimatedCost)}
                        </div>
                        <div className="text-[11px] text-[#5C616B]">Round-trip total</div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#F0ECE5] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#7A7E87]">{notes}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {option.bookingUrl && (
                          <a
                            href={option.bookingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C43] hover:underline px-2"
                          >
                            Check Live Route / Fares
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant={option.selected ? 'default' : 'outline'}
                          disabled={option.selected || isBusy}
                          onClick={() => onSelectTransportation(option.id)}
                          className="h-8 gap-1 text-xs"
                        >
                          {option.selected && <Check className="w-3.5 h-3.5" />}
                          {isBusy ? 'Updating...' : option.selected ? 'Selected' : 'Select Travel'}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 2: Internal Local Travel */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Train className="w-5 h-5 text-[#0F5C43]" />
                Internal Travel (Getting Around {destinationName})
              </CardTitle>
              <CardDescription>
                How local transit works on the ground plus selectable mobility options included in your budget.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Practical Getting Around Guide */}
          <div className="rounded-2xl border border-[#C6E5D7] bg-[#EAF5F0]/55 p-4 space-y-2.5">
            <div className="text-xs font-semibold text-[#0B4633] flex items-center gap-1.5">
              <Info className="w-4 h-4 shrink-0" />
              How getting around {destinationName} works
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#363A43]">
              <div className="rounded-xl bg-white/80 border border-[#E8E4DD] p-3 space-y-1">
                <div className="font-semibold text-[#16181D]">Airport / Hub Transfer</div>
                <p className="leading-relaxed">{airportTip}</p>
              </div>
              <div className="rounded-xl bg-white/80 border border-[#E8E4DD] p-3 space-y-1">
                <div className="font-semibold text-[#16181D]">Day-to-Day Transit</div>
                <p className="leading-relaxed">{cardTip}</p>
              </div>
              <div className="rounded-xl bg-white/80 border border-[#E8E4DD] p-3 space-y-1">
                <div className="font-semibold text-[#16181D]">Walking &amp; Evenings</div>
                <p className="leading-relaxed">{walkTip}</p>
              </div>
            </div>
          </div>

          {localOptions.length === 0 ? (
            <p className="text-xs text-[#5C616B]">
              Generate your trip plan above to compare internal local mobility options.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {localOptions.map((option) => {
                const ModeIcon = getTransportIcon(option.mode);
                const isBusy = selectingTransitId === option.id;
                const notes =
                  typeof option.provenanceMetadata?.notes === 'string'
                    ? option.provenanceMetadata.notes
                    : 'Local mobility estimate.';

                return (
                  <div
                    key={option.id}
                    className={cn(
                      'rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-colors',
                      option.selected
                        ? 'border-[#0F5C43] bg-[#EAF5F0]/60'
                        : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-8 w-8 rounded-lg bg-[#F3EFE9] text-[#0F5C43] flex items-center justify-center">
                          <ModeIcon className="w-4 h-4" />
                        </div>
                        <span className="font-display text-base font-semibold text-[#0F5C43] tabular-nums">
                          {formatMoney(option.estimatedCost)}
                        </span>
                      </div>
                      <h4 className="font-display text-sm font-semibold text-[#16181D]">
                        {option.destinationName}
                      </h4>
                      <p className="text-xs text-[#5C616B] leading-relaxed">{notes}</p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={option.selected ? 'default' : 'outline'}
                      disabled={option.selected || isBusy}
                      onClick={() => onSelectTransportation(option.id)}
                      className="w-full h-8 gap-1 text-xs"
                    >
                      {option.selected && <Check className="w-3.5 h-3.5" />}
                      {isBusy ? 'Updating...' : option.selected ? 'Selected Local Mode' : 'Choose Mode'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {selectedArrival && (
            <div className="text-xs text-[#5C616B] flex items-center gap-1.5 pt-1">
              <ArrowRight className="w-3.5 h-3.5 text-[#0F5C43]" />
              Both your selected Arrival/Departure route and Local Mobility mode are included in your Transportation budget.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
