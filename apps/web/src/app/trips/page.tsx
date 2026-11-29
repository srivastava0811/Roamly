'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Calendar,
  Compass,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { Trip } from '@roamly/shared-types';
import { calculateDaysBetween, formatMoney } from '@roamly/shared-utils';
import { apiClient } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { LocationImage } from '@/components/ui/location-image';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { ModalDialog } from '@/components/ui/dialog';

type TripFilterTab = 'all' | 'upcoming' | 'planned' | 'draft' | 'past';
type TripSortOrder = 'soonest' | 'updated';

const STATUS_BADGE_MAP: Record<string, { label: string; variant: 'success' | 'terracotta' | 'secondary' | 'outline' }> = {
  planned: { label: 'Planned', variant: 'success' },
  confirmed: { label: 'Confirmed', variant: 'success' },
  active: { label: 'On Trip', variant: 'success' },
  planning: { label: 'Planning', variant: 'terracotta' },
  proposed: { label: 'Proposed', variant: 'terracotta' },
  draft: { label: 'Draft', variant: 'secondary' },
  completed: { label: 'Completed', variant: 'outline' },
  archived: { label: 'Archived', variant: 'outline' },
};

export default function TripsListPage() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<TripFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<TripSortOrder>('soonest');

  const [tripToDelete, setTripToDelete] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push('/login');
        return;
      }
      const res = await apiClient.getTrips();
      setTrips(res.data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load your trips');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  const filteredTrips = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const query = searchQuery.trim().toLowerCase();

    const list = trips.filter((trip) => {
      if (query) {
        const haystack = `${trip.title} ${trip.destination.name} ${trip.destination.country}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (activeFilter === 'upcoming') {
        return trip.endDate >= today && trip.status !== 'completed' && trip.status !== 'archived';
      }
      if (activeFilter === 'planned') {
        return trip.status === 'planned' || trip.status === 'confirmed' || trip.status === 'active';
      }
      if (activeFilter === 'draft') {
        return trip.status === 'draft' || trip.status === 'planning';
      }
      if (activeFilter === 'past') {
        return trip.endDate < today || trip.status === 'completed' || trip.status === 'archived';
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'updated') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      return a.startDate.localeCompare(b.startDate);
    });
  }, [trips, activeFilter, searchQuery, sortOrder]);

  const handleConfirmDelete = async () => {
    if (!tripToDelete || deleting) return;
    setDeleting(true);
    try {
      await apiClient.deleteTrip(tripToDelete.id);
      setTrips((prev) => prev.filter((item) => item.id !== tripToDelete.id));
      setTripToDelete(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete trip');
      setTripToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#16181D]">
            My Trips
          </h1>
          <p className="text-sm text-[#5C616B]">
            Every trip workspace, daily itinerary, map, and budget plan in one calm library.
          </p>
        </div>
        <Link href="/trips/new">
          <Button className="gap-1.5">
            <Plus className="w-4 h-4" />
            Plan a Trip
          </Button>
        </Link>
      </div>

      {/* Filter & Search Bar */}
      <div className="glass-float rounded-2xl border border-[#E8E4DD] p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              { id: 'all', label: 'All Trips' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'planned', label: 'Planned' },
              { id: 'draft', label: 'Drafts' },
              { id: 'past', label: 'Past' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                activeFilter === tab.id
                  ? 'bg-[#0F5C43] text-white'
                  : 'text-[#5C616B] hover:bg-[#F3EFE9] hover:text-[#16181D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-56">
            <Search className="w-4 h-4 text-[#8B8E94] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by city or title..."
              className="pl-9 h-9 text-xs"
            />
          </div>
          <Select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as TripSortOrder)}
            aria-label="Sort trips"
            className="w-36 h-9 text-xs"
          >
            <option value="soonest">Soonest dates</option>
            <option value="updated">Recently edited</option>
          </Select>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadTrips} />}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          icon={<Compass className="w-5 h-5" />}
          title={trips.length === 0 ? 'No trips planned yet' : 'No matching trips'}
          description={
            trips.length === 0
              ? 'Start with a destination, travel dates, and optional inspiration videos to craft your first trip.'
              : 'Try switching filter tabs or clearing your search query.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {trips.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setActiveFilter('all');
                    setSearchQuery('');
                  }}
                >
                  Clear Filters
                </Button>
              )}
              <Link href="/trips/new">
                <Button className="gap-1.5">
                  <Plus className="w-4 h-4" />
                  Plan a Trip
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => {
            const statusInfo = STATUS_BADGE_MAP[trip.status] || {
              label: trip.status,
              variant: 'secondary' as const,
            };
            const dayCount = Math.max(1, calculateDaysBetween(trip.startDate, trip.endDate));

            return (
              <Card
                key={trip.id}
                className="overflow-hidden flex flex-col hover:border-[#CFC7BA] hover:shadow-md transition-all"
              >
                <div className="relative">
                  <LocationImage
                    query={{
                      name: trip.destination.name,
                      city: trip.destination.name,
                      country: trip.destination.country,
                      region: trip.destination.region,
                      latitude: trip.destination.coordinates?.latitude,
                      longitude: trip.destination.coordinates?.longitude,
                      knownImageUrl: trip.destination.heroImageUrl,
                      isDestinationLevel: true,
                      allowDestinationContext: true,
                    }}
                    aspectClassName="aspect-[16/10]"
                    showContextualBadge={false}
                    showAttribution={false}
                  >
                    <div className="absolute top-3 left-3">
                      <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setTripToDelete(trip);
                      }}
                      aria-label={`Delete ${trip.title}`}
                      className="absolute top-3 right-3 h-8 w-8 rounded-full glass-dark text-white/90 hover:text-white hover:bg-[#C93B3B] flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </LocationImage>
                </div>

                <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-[#0F5C43]">
                      {trip.destination.name}, {trip.destination.country}
                    </div>
                    <h2 className="font-display text-xl font-semibold text-[#16181D] line-clamp-1">
                      {trip.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C616B] pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {trip.startDate} · {dayCount} {dayCount === 1 ? 'day' : 'days'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {trip.partySize} {trip.partySize === 1 ? 'traveler' : 'travelers'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-between gap-3">
                    <div className="text-xs text-[#5C616B]">
                      {trip.totalBudget ? (
                        <span className="font-semibold text-[#16181D] tabular-nums">
                          {formatMoney(trip.totalBudget)}
                        </span>
                      ) : (
                        <span>Flexible budget</span>
                      )}
                    </div>
                    <Link href={`/trips/${trip.id}`}>
                      <Button size="sm" variant="outline" className="gap-1.5">
                        Open Workspace
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Delete confirmation */}
      <ModalDialog
        open={Boolean(tripToDelete)}
        onClose={() => {
          if (!deleting) setTripToDelete(null);
        }}
        title="Delete Trip"
        description="This permanently removes the trip, itinerary days, and budget history."
      >
        <div className="space-y-5">
          <p className="text-sm text-[#363A43] leading-relaxed">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-[#16181D]">{tripToDelete?.title}</span>? This
            cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTripToDelete(null)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete Trip'}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
