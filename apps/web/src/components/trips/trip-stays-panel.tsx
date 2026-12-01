'use client';

import React from 'react';
import { Bed, Calendar, Check, ExternalLink, MapPin, Sparkles, Star } from 'lucide-react';
import { AccommodationOption, BudgetBreakdown } from '@roamly/shared-types';
import { formatMoney } from '@roamly/shared-utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface TripStaysPanelProps {
  destinationName: string;
  accommodations: AccommodationOption[];
  budget: BudgetBreakdown | null;
  selectingStayId?: string | null;
  onSelectAccommodation: (optionId: string) => void;
  onGeneratePlan: () => void;
}

export function TripStaysPanel({
  destinationName,
  accommodations,
  budget,
  selectingStayId,
  onSelectAccommodation,
  onGeneratePlan,
}: TripStaysPanelProps) {
  const lodgingBudget = budget?.categories.find((c) => c.category === 'lodging');
  const selectedStay = accommodations.find((s) => s.selected);

  return (
    <div className="space-y-6">
      {/* Lodging Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#7A7E87]">
              Selected Stay
            </div>
            <div className="font-display text-base font-semibold text-[#16181D] truncate">
              {selectedStay ? selectedStay.name : 'Not selected yet'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#7A7E87]">
              Lodging Total
            </div>
            <div className="font-display text-xl font-semibold text-[#0F5C43] tabular-nums">
              {lodgingBudget ? formatMoney(lodgingBudget.estimatedSpent) : '—'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-[#7A7E87]">
              Target Allocation
            </div>
            <div className="font-display text-xl font-semibold text-[#16181D] tabular-nums">
              {lodgingBudget ? formatMoney(lodgingBudget.allocated) : '—'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Stay Comparison Cards */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Bed className="w-5 h-5 text-[#0F5C43]" />
                Recommended Stays in {destinationName}
              </CardTitle>
              <CardDescription>
                Compare neighborhoods, nightly rates, and amenities. Selecting a stay updates your trip budget automatically.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-[11px]">
              Budget-calibrated estimates
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {accommodations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DDD7CE] bg-[#FAF8F5] p-6 text-center space-y-3">
              <p className="text-xs text-[#5C616B]">
                Generate your trip plan to compare value, central boutique, and upscale stays in {destinationName}.
              </p>
              <Button type="button" size="sm" onClick={onGeneratePlan} className="gap-1.5">
                <Sparkles className="w-4 h-4" />
                Generate Stay Options
              </Button>
            </div>
          ) : (
            accommodations.map((stay) => {
              const isBusy = selectingStayId === stay.id;
              const notes =
                typeof stay.provenanceMetadata?.notes === 'string'
                  ? stay.provenanceMetadata.notes
                  : 'Estimated rate calibrated to trip budget and nights.';
              const nights =
                typeof stay.provenanceMetadata?.nights === 'number'
                  ? stay.provenanceMetadata.nights
                  : null;

              return (
                <div
                  key={stay.id}
                  className={cn(
                    'rounded-2xl border p-4 sm:p-5 transition-colors space-y-3',
                    stay.selected
                      ? 'border-[#0F5C43] bg-[#EAF5F0]/60'
                      : 'border-[#E8E4DD] bg-white hover:border-[#CFC7BA]'
                  )}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-base sm:text-lg font-semibold text-[#16181D]">
                          {stay.name}
                        </h4>
                        <Badge variant="secondary" className="capitalize text-[10px]">
                          {stay.type}
                        </Badge>
                        {stay.rating != null && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#C86D3B]">
                            <Star className="w-3 h-3 fill-[#C86D3B]" />
                            {stay.rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C616B]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#0F5C43] shrink-0" />
                          {stay.address}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#0F5C43] shrink-0" />
                          {stay.checkInDate} → {stay.checkOutDate}
                          {nights ? ` (${nights} ${nights === 1 ? 'night' : 'nights'})` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 tabular-nums">
                      <div className="font-display text-lg font-semibold text-[#0F5C43]">
                        {formatMoney(stay.totalPrice)}
                      </div>
                      <div className="text-[11px] text-[#5C616B]">
                        {formatMoney(stay.pricePerNight)} / night
                      </div>
                    </div>
                  </div>

                  {Array.isArray(stay.amenities) && stay.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {stay.amenities.map((amenity) => (
                        <Badge key={amenity} variant="outline" className="text-[10px]">
                          {amenity}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#F0ECE5] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#7A7E87]">{notes}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {stay.bookingUrl && (
                        <a
                          href={stay.bookingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C43] hover:underline px-2"
                        >
                          Search Live Rates
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant={stay.selected ? 'default' : 'outline'}
                        disabled={stay.selected || isBusy}
                        onClick={() => onSelectAccommodation(stay.id)}
                        className="h-8 gap-1 text-xs"
                      >
                        {stay.selected && <Check className="w-3.5 h-3.5" />}
                        {isBusy ? 'Updating...' : stay.selected ? 'Selected Stay' : 'Select Stay'}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
