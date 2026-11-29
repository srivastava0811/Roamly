'use client';

import React, { useMemo } from 'react';
import { Compass, ExternalLink, MapPin, Navigation } from 'lucide-react';
import { Activity, Coordinates, ItineraryDay } from '@roamly/shared-types';
import { calculateHaversineDistanceKm } from '@roamly/shared-utils';
import { cn } from '@/lib/utils';

export interface TripMapPanelProps {
  destinationName: string;
  destinationCoordinates?: Coordinates | null;
  days: ItineraryDay[];
  selectedDayId: string | 'all';
  onSelectDayId: (dayId: string | 'all') => void;
  focusedActivityId?: string | null;
  onFocusActivity?: (activity: Activity) => void;
  className?: string;
}

interface PlottedStop {
  dayNumber: number;
  dayId: string;
  activity: Activity;
  distanceFromPrevKm: number | null;
}

function hasValidCoordinates(coords?: Coordinates | null): coords is Coordinates {
  if (!coords) return false;
  return (
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    (Math.abs(coords.latitude) > 0.001 || Math.abs(coords.longitude) > 0.001)
  );
}

export function TripMapPanel({
  destinationName,
  destinationCoordinates,
  days,
  selectedDayId,
  onSelectDayId,
  focusedActivityId,
  onFocusActivity,
  className,
}: TripMapPanelProps) {
  const orderedDays = useMemo(
    () => [...days].sort((a, b) => a.dayNumber - b.dayNumber),
    [days]
  );

  const plottedStops = useMemo<PlottedStop[]>(() => {
    const targetDays =
      selectedDayId === 'all'
        ? orderedDays
        : orderedDays.filter((day) => day.id === selectedDayId);

    const stops: PlottedStop[] = [];
    let previousCoords: Coordinates | null = null;

    for (const day of targetDays) {
      const sortedActivities = [...(day.activities || [])].sort(
        (a, b) => a.orderIndex - b.orderIndex
      );
      for (const act of sortedActivities) {
        const valid = hasValidCoordinates(act.coordinates);
        let distanceFromPrevKm: number | null = null;
        if (valid && previousCoords) {
          distanceFromPrevKm = calculateHaversineDistanceKm(previousCoords, act.coordinates);
        }
        if (valid) {
          previousCoords = act.coordinates;
        }
        stops.push({
          dayNumber: day.dayNumber,
          dayId: day.id,
          activity: act,
          distanceFromPrevKm,
        });
      }
    }

    return stops;
  }, [orderedDays, selectedDayId]);

  const focusedStop = useMemo(
    () => plottedStops.find((s) => s.activity.id === focusedActivityId) || null,
    [plottedStops, focusedActivityId]
  );

  const mapConfig = useMemo(() => {
    const validStops = plottedStops.filter((s) => hasValidCoordinates(s.activity.coordinates));

    const markerStop =
      (focusedStop && hasValidCoordinates(focusedStop.activity.coordinates) ? focusedStop : null) ||
      validStops[0] ||
      null;

    const fallbackCenter = hasValidCoordinates(destinationCoordinates)
      ? destinationCoordinates
      : { latitude: 35.0116, longitude: 135.7681 };

    if (markerStop && focusedStop) {
      const { latitude, longitude } = markerStop.activity.coordinates;
      const delta = 0.012;
      const bbox = `${(longitude - delta).toFixed(5)},${(latitude - delta).toFixed(5)},${(
        longitude + delta
      ).toFixed(5)},${(latitude + delta).toFixed(5)}`;
      return {
        embedUrl: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude.toFixed(
          5
        )},${longitude.toFixed(5)}`,
        externalUrl: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`,
        hasPins: true,
      };
    }

    if (validStops.length > 0) {
      const lats = validStops.map((s) => s.activity.coordinates.latitude);
      const lngs = validStops.map((s) => s.activity.coordinates.longitude);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const latPad = Math.max(0.015, (maxLat - minLat) * 0.28);
      const lngPad = Math.max(0.015, (maxLng - minLng) * 0.28);

      const primary = validStops[0].activity.coordinates;
      const bbox = `${(minLng - lngPad).toFixed(5)},${(minLat - latPad).toFixed(5)},${(
        maxLng + lngPad
      ).toFixed(5)},${(maxLat + latPad).toFixed(5)}`;

      return {
        embedUrl: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${primary.latitude.toFixed(
          5
        )},${primary.longitude.toFixed(5)}`,
        externalUrl: `https://www.openstreetmap.org/?mlat=${primary.latitude}&mlon=${primary.longitude}#map=13/${primary.latitude}/${primary.longitude}`,
        hasPins: true,
      };
    }

    const delta = 0.04;
    const bbox = `${(fallbackCenter.longitude - delta).toFixed(5)},${(
      fallbackCenter.latitude - delta
    ).toFixed(5)},${(fallbackCenter.longitude + delta).toFixed(5)},${(
      fallbackCenter.latitude + delta
    ).toFixed(5)}`;

    return {
      embedUrl: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${fallbackCenter.latitude.toFixed(
        5
      )},${fallbackCenter.longitude.toFixed(5)}`,
      externalUrl: `https://www.openstreetmap.org/?mlat=${fallbackCenter.latitude}&mlon=${fallbackCenter.longitude}#map=12/${fallbackCenter.latitude}/${fallbackCenter.longitude}`,
      hasPins: false,
    };
  }, [plottedStops, focusedStop, destinationCoordinates]);

  return (
    <div
      className={cn(
        'rounded-2xl border border-[#E8E4DD] bg-white shadow-xs overflow-hidden flex flex-col',
        className
      )}
    >
      {/* Map Header */}
      <div className="px-4 py-3 border-b border-[#E8E4DD] bg-[#FAF8F5] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 rounded-lg bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-[#16181D] truncate">
              {destinationName} Route Map
            </h3>
            <p className="text-[11px] text-[#5C616B]">
              {focusedStop
                ? `Focused: ${focusedStop.activity.name}`
                : `${plottedStops.length} ${plottedStops.length === 1 ? 'stop' : 'stops'} plotted`}
            </p>
          </div>
        </div>

        <a
          href={mapConfig.externalUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C43] hover:underline shrink-0"
        >
          Open Map
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Day Filter Strip */}
      {orderedDays.length > 0 && (
        <div className="px-3 py-2 border-b border-[#F0ECE5] flex items-center gap-1.5 overflow-x-auto bg-white">
          <button
            type="button"
            onClick={() => onSelectDayId('all')}
            className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              selectedDayId === 'all'
                ? 'bg-[#0F5C43] text-white'
                : 'bg-[#F3EFE9] text-[#5C616B] hover:text-[#16181D]'
            }`}
          >
            All Days
          </button>
          {orderedDays.map((day) => (
            <button
              key={day.id}
              type="button"
              onClick={() => onSelectDayId(day.id)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                selectedDayId === day.id
                  ? 'bg-[#0F5C43] text-white'
                  : 'bg-[#F3EFE9] text-[#5C616B] hover:text-[#16181D]'
              }`}
            >
              Day {day.dayNumber}
            </button>
          ))}
        </div>
      )}

      {/* Embedded OpenStreetMap */}
      <div className="relative h-64 sm:h-72 bg-[#F3EFE9]">
        <iframe
          title={`${destinationName} interactive route map`}
          src={mapConfig.embedUrl}
          className="w-full h-full border-0 dark:brightness-[0.86] dark:contrast-[1.05]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      {/* Interactive Stop Sequence + Haversine Leg Distances */}
      <div className="p-3 max-h-64 overflow-y-auto divide-y divide-[#F3EFE9]">
        {plottedStops.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#5C616B]">
            Add activities or generate an itinerary to inspect route hops.
          </div>
        ) : (
          plottedStops.map((stop, index) => {
            const isFocused = stop.activity.id === focusedActivityId;
            const valid = hasValidCoordinates(stop.activity.coordinates);
            return (
              <button
                key={stop.activity.id}
                type="button"
                onClick={() => onFocusActivity?.(stop.activity)}
                className={cn(
                  'w-full text-left py-2.5 px-2.5 rounded-xl flex items-start justify-between gap-2 transition-colors',
                  isFocused ? 'bg-[#EAF5F0]' : 'hover:bg-[#FAF8F5]'
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={cn(
                      'h-5 w-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5',
                      isFocused
                        ? 'bg-[#0F5C43] text-white'
                        : 'bg-[#F3EFE9] text-[#16181D]'
                    )}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#16181D] truncate">
                      {stop.activity.name}
                    </div>
                    <div className="text-[11px] text-[#5C616B] flex items-center gap-1.5 mt-0.5">
                      <span>Day {stop.dayNumber}</span>
                      {stop.activity.startTime && <span>· {stop.activity.startTime}</span>}
                      {stop.distanceFromPrevKm !== null && (
                        <span className="inline-flex items-center gap-0.5 text-[#0F5C43] font-medium">
                          · <Navigation className="w-2.5 h-2.5" />
                          {stop.distanceFromPrevKm.toFixed(1)} km hop
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {valid && (
                  <MapPin
                    className={cn(
                      'w-3.5 h-3.5 shrink-0 mt-1',
                      isFocused ? 'text-[#0F5C43]' : 'text-[#8B8E94]'
                    )}
                  />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
