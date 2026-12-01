'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Car, Clock, ExternalLink, MapPin, Navigation, Route } from 'lucide-react';
import { Coordinates } from '@roamly/shared-types';
import { calculateHaversineDistanceKm } from '@roamly/shared-utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface DrivingRouteMapProps {
  originName?: string | null;
  originCoordinates?: Coordinates | null;
  destinationName: string;
  destinationCoordinates?: Coordinates | null;
  fallbackDistanceKm?: number;
  estimatedHours?: number;
  onEditOrigin?: () => void;
}

interface OsrmRouteResult {
  distanceKm: number;
  durationHours: number;
  coords: [number, number][]; // [lon, lat]
}

function isValidCoord(c?: Coordinates | null): c is Coordinates {
  if (!c) return false;
  return (
    Number.isFinite(c.latitude) &&
    Number.isFinite(c.longitude) &&
    (Math.abs(c.latitude) > 0.001 || Math.abs(c.longitude) > 0.001)
  );
}

export function DrivingRouteMap({
  originName,
  originCoordinates,
  destinationName,
  destinationCoordinates,
  fallbackDistanceKm,
  estimatedHours,
  onEditOrigin,
}: DrivingRouteMapProps) {
  const [osrmRoute, setOsrmRoute] = useState<OsrmRouteResult | null>(null);
  const [routeNote, setRouteNote] = useState<string | null>(null);

  const hasOrigin = Boolean(originName && originName.trim()) && isValidCoord(originCoordinates);
  const hasDest = isValidCoord(destinationCoordinates);

  useEffect(() => {
    if (!hasOrigin || !hasDest || !originCoordinates || !destinationCoordinates) {
      setOsrmRoute(null);
      setRouteNote(null);
      return;
    }

    const controller = new AbortController();
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${originCoordinates.longitude},${originCoordinates.latitude};` +
      `${destinationCoordinates.longitude},${destinationCoordinates.latitude}` +
      `?overview=simplified&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('Route lookup unavailable');
        const json = (await res.json()) as {
          code?: string;
          routes?: {
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: [number, number][] };
          }[];
        };
        const first = json.routes?.[0];
        if (first && typeof first.distance === 'number' && typeof first.duration === 'number') {
          setOsrmRoute({
            distanceKm: Math.round((first.distance / 1000) * 10) / 10,
            durationHours: Math.round((first.duration / 3600) * 10) / 10,
            coords: Array.isArray(first.geometry?.coordinates) ? first.geometry.coordinates : [],
          });
          setRouteNote(null);
        } else {
          setOsrmRoute(null);
          setRouteNote('No direct drivable highway corridor found — showing straight-line corridor estimate.');
        }
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setOsrmRoute(null);
        setRouteNote(null);
      });

    return () => controller.abort();
  }, [hasOrigin, hasDest, originCoordinates, destinationCoordinates]);

  const computedStats = useMemo(() => {
    if (osrmRoute) {
      return {
        distanceKm: osrmRoute.distanceKm,
        distanceMi: Math.round(osrmRoute.distanceKm * 0.621371),
        durationHours: osrmRoute.durationHours,
        isLiveOsrm: true,
      };
    }
    let estKm = fallbackDistanceKm || 0;
    if (estKm <= 0 && hasOrigin && hasDest && originCoordinates && destinationCoordinates) {
      estKm = Math.round(
        calculateHaversineDistanceKm(originCoordinates, destinationCoordinates) * 1.22 * 10
      ) / 10;
    }
    const estHrs =
      estimatedHours && estimatedHours > 0
        ? estimatedHours
        : estKm > 0
        ? Math.max(0.8, Math.round((estKm / 85.0) * 10) / 10)
        : 0;
    return {
      distanceKm: estKm,
      distanceMi: Math.round(estKm * 0.621371),
      durationHours: estHrs,
      isLiveOsrm: false,
    };
  }, [
    osrmRoute,
    fallbackDistanceKm,
    estimatedHours,
    hasOrigin,
    hasDest,
    originCoordinates,
    destinationCoordinates,
  ]);

  const mapLinks = useMemo(() => {
    if (!hasOrigin || !hasDest || !originCoordinates || !destinationCoordinates) {
      return null;
    }
    const lats = [originCoordinates.latitude, destinationCoordinates.latitude];
    const lngs = [originCoordinates.longitude, destinationCoordinates.longitude];
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latPad = Math.max(0.25, (maxLat - minLat) * 0.28);
    const lngPad = Math.max(0.25, (maxLng - minLng) * 0.28);
    const bbox = `${(minLng - lngPad).toFixed(4)},${(minLat - latPad).toFixed(4)},${(
      maxLng + lngPad
    ).toFixed(4)},${(maxLat + latPad).toFixed(4)}`;

    const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${destinationCoordinates.latitude.toFixed(
      4
    )},${destinationCoordinates.longitude.toFixed(4)}`;
    const osmDirectionsUrl = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${originCoordinates.latitude}%2C${originCoordinates.longitude}%3B${destinationCoordinates.latitude}%2C${destinationCoordinates.longitude}`;
    const googleDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
      originName || ''
    )}&destination=${encodeURIComponent(destinationName)}&travelmode=driving`;

    return { embedUrl, osmDirectionsUrl, googleDirectionsUrl };
  }, [hasOrigin, hasDest, originCoordinates, destinationCoordinates, originName, destinationName]);

  const polylineSvgPath = useMemo(() => {
    const pts = osrmRoute?.coords;
    if (!pts || pts.length < 2) return null;
    const lngs = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLng = Math.max(0.001, maxLng - minLng);
    const spanLat = Math.max(0.001, maxLat - minLat);

    return pts
      .map(([lon, lat], idx) => {
        const x = 12 + ((lon - minLng) / spanLng) * 196;
        const y = 52 - ((lat - minLat) / spanLat) * 40;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [osrmRoute]);

  if (!hasOrigin || !hasDest || !mapLinks) {
    return (
      <div className="rounded-2xl border border-[#E8E4DD] bg-[#FAF8F5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="font-display text-base font-semibold text-[#16181D]">
              Add your departure city to preview your driving route
            </h4>
            <p className="text-xs text-[#5C616B]">
              Once an origin city is set, Roamly maps the highway corridor, distance, and estimated drive time to {destinationName}.
            </p>
          </div>
        </div>
        {onEditOrigin && (
          <Button type="button" size="sm" variant="outline" onClick={onEditOrigin} className="shrink-0">
            Add Departure City
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#E8E4DD] bg-white overflow-hidden shadow-xs">
      <div className="px-5 py-3.5 bg-[#FAF8F5] border-b border-[#E8E4DD] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-[#EAF5F0] text-[#0F5C43] flex items-center justify-center shrink-0">
            <Route className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#16181D] truncate">
              Driving Route: {originName} → {destinationName}
            </div>
            <div className="text-xs text-[#5C616B] flex flex-wrap items-center gap-3 mt-0.5 tabular-nums">
              {computedStats.distanceKm > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-[#0F5C43]" />
                  ~{computedStats.distanceMi.toLocaleString()} mi ({computedStats.distanceKm.toLocaleString()} km) one way
                </span>
              )}
              {computedStats.durationHours > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#C86D3B]" />
                  ~{computedStats.durationHours} hrs drive
                </span>
              )}
              <Badge variant={computedStats.isLiveOsrm ? 'success' : 'secondary'} className="text-[10px]">
                {computedStats.isLiveOsrm ? 'OSRM Road Route' : 'Corridor Estimate'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs shrink-0">
          <a
            href={mapLinks.osmDirectionsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#0F5C43] hover:underline"
          >
            OSM Route
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={mapLinks.googleDirectionsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#0F5C43] hover:underline"
          >
            Google Maps
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="relative h-64 sm:h-72 bg-[#F3EFE9]">
        <iframe
          title={`Driving corridor from ${originName} to ${destinationName}`}
          src={mapLinks.embedUrl}
          className="w-full h-full border-0 dark:brightness-[0.86] dark:contrast-[1.05]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />

        {polylineSvgPath && (
          <div className="hidden sm:flex glass-float rounded-xl px-3 py-2 absolute bottom-3 left-3 items-center gap-3">
            <svg viewBox="0 0 220 64" className="w-28 h-9" aria-hidden="true">
              <path
                d={polylineSvgPath}
                fill="none"
                stroke="#0F5C43"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="text-[11px] leading-tight">
              <div className="font-semibold text-[#16181D] flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#0F5C43]" />
                Highway Path
              </div>
              <div className="text-[#5C616B]">Round-trip: ~{Math.round(computedStats.distanceMi * 2)} mi</div>
            </div>
          </div>
        )}
      </div>

      {routeNote && (
        <div className="px-4 py-2 text-[11px] text-[#5C616B] bg-[#FAF8F5] border-t border-[#E8E4DD]">
          {routeNote}
        </div>
      )}
    </div>
  );
}
