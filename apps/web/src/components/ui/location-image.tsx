'use client';

import * as React from 'react';
import {
  Bed,
  Compass,
  Landmark,
  MapPin,
  ShoppingBag,
  Sparkles,
  Train,
  Trees,
  Utensils,
} from 'lucide-react';
import {
  getInitialLocationImageSync,
  LocationImageQuery,
  resolveLocationImage,
  ResolvedLocationImage,
} from '@/lib/location-images';
import { cn } from '@/lib/utils';

export interface LocationImageProps {
  query: LocationImageQuery;
  aspectClassName?: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  showAttribution?: boolean;
  showContextualBadge?: boolean;
  fallbackMode?: 'category_art' | 'compact_icon' | 'image_free';
  children?: React.ReactNode;
}

interface CategoryVisualConfig {
  bg: string;
  accent: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

function getCategoryVisualConfig(category?: string): CategoryVisualConfig {
  const cat = (category || '').toLowerCase();
  if (cat.includes('dining') || cat.includes('food') || cat.includes('restaurant')) {
    return {
      bg: 'from-[#FBF1EB] to-[#F4E1D4] dark:from-[#2B1E17] dark:to-[#211712]',
      accent: 'text-[#8F421F] dark:text-[#F4AE86]',
      label: 'Local Dining',
      Icon: Utensils,
    };
  }
  if (cat.includes('culture') || cat.includes('museum') || cat.includes('landmark')) {
    return {
      bg: 'from-[#EAF5F0] to-[#D7ECE2] dark:from-[#162922] dark:to-[#11201B]',
      accent: 'text-[#0B4633] dark:text-[#7CE2BC]',
      label: 'Culture & Heritage',
      Icon: Landmark,
    };
  }
  if (cat.includes('outdoor') || cat.includes('park') || cat.includes('nature') || cat.includes('beach')) {
    return {
      bg: 'from-[#EAF5F0] to-[#DCEBE5] dark:from-[#162922] dark:to-[#11201B]',
      accent: 'text-[#0F5C43] dark:text-[#5ED3A8]',
      label: 'Outdoors & Scenic',
      Icon: Trees,
    };
  }
  if (cat.includes('relax') || cat.includes('cafe') || cat.includes('spa')) {
    return {
      bg: 'from-[#F5EFE8] to-[#EBE1D5] dark:from-[#2B1E17] dark:to-[#211712]',
      accent: 'text-[#72351B] dark:text-[#F4AE86]',
      label: 'Rest & Café',
      Icon: Sparkles,
    };
  }
  if (cat.includes('shop')) {
    return {
      bg: 'from-[#F3EFE9] to-[#E6DFD3] dark:from-[#1C2128] dark:to-[#151920]',
      accent: 'text-[#5C616B] dark:text-[#CBD2DC]',
      label: 'Markets & Shops',
      Icon: ShoppingBag,
    };
  }
  if (cat.includes('lodging') || cat.includes('hotel')) {
    return {
      bg: 'from-[#EEF1F5] to-[#E1E6EE] dark:from-[#1C2128] dark:to-[#151920]',
      accent: 'text-[#334155] dark:text-[#CBD2DC]',
      label: 'Stay',
      Icon: Bed,
    };
  }
  if (cat.includes('transport') || cat.includes('transit')) {
    return {
      bg: 'from-[#EEF2F6] to-[#DFEAEE] dark:from-[#162922] dark:to-[#11201B]',
      accent: 'text-[#0F5C43] dark:text-[#5ED3A8]',
      label: 'Transit',
      Icon: Train,
    };
  }
  return {
    bg: 'from-[#F3EFE9] to-[#E7E1D7] dark:from-[#162922] dark:to-[#11201B]',
    accent: 'text-[#0F5C43] dark:text-[#5ED3A8]',
    label: 'Sightseeing',
    Icon: Compass,
  };
}

export function LocationImage({
  query,
  aspectClassName = 'aspect-[16/10]',
  className,
  imgClassName,
  priority = false,
  showAttribution = false,
  showContextualBadge = true,
  fallbackMode = 'category_art',
  children,
}: LocationImageProps) {
  const excludedUrlsRef = React.useRef<Set<string>>(new Set());
  const queryKey = [
    query.name,
    query.city,
    query.country,
    query.latitude,
    query.longitude,
    query.category,
    query.isDestinationLevel,
    query.allowDestinationContext,
    query.knownImageUrl,
  ].join('|');

  const [resolved, setResolved] = React.useState<ResolvedLocationImage | null>(() =>
    getInitialLocationImageSync(query, excludedUrlsRef.current)
  );
  const [resolving, setResolving] = React.useState<boolean>(() => resolved === null);

  React.useEffect(() => {
    let active = true;
    excludedUrlsRef.current.clear();

    const syncHit = getInitialLocationImageSync(query, excludedUrlsRef.current);
    if (syncHit) {
      setResolved(syncHit);
      setResolving(false);
      return;
    }

    setResolving(true);
    void resolveLocationImage(query, excludedUrlsRef.current).then((res) => {
      if (!active) return;
      setResolved(res);
      setResolving(false);
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  const handleImageError = async () => {
    if (resolved?.url) {
      excludedUrlsRef.current.add(resolved.url);
    }
    const next = await resolveLocationImage(query, excludedUrlsRef.current);
    setResolved(next);
    setResolving(false);
  };

  if (!resolving && !resolved?.url && fallbackMode === 'image_free') {
    return null;
  }

  const catVisual = getCategoryVisualConfig(query.category);
  const Icon = catVisual.Icon;

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[#F3EFE9] select-none',
        aspectClassName,
        className
      )}
    >
      {resolving && !resolved ? (
        <div className="roamly-skeleton absolute inset-0 w-full h-full" />
      ) : resolved?.url ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolved.url}
            alt={resolved.alt}
            loading={priority ? 'eager' : 'lazy'}
            onError={handleImageError}
            className={cn('h-full w-full object-cover transition-opacity duration-300', imgClassName)}
          />
          {showContextualBadge && resolved.isContextual && (
            <div className="absolute top-2.5 left-2.5 z-10 glass-dark rounded-md px-2 py-0.5 text-[10px] font-medium flex items-center gap-1">
              <MapPin className="w-2.5 h-2.5 shrink-0" />
              <span>Contextual · {query.city || resolved.entityName}</span>
            </div>
          )}
          {showAttribution && resolved.attribution && (
            <div className="hidden sm:block absolute bottom-2.5 right-2.5 z-10 glass-dark rounded-md px-2 py-0.5 text-[10px] max-w-[260px] truncate">
              {resolved.attribution}
            </div>
          )}
        </>
      ) : fallbackMode === 'compact_icon' ? (
        <div
          className={cn(
            'w-full h-full bg-gradient-to-br flex items-center justify-center',
            catVisual.bg
          )}
        >
          <Icon className={cn('w-6 h-6', catVisual.accent)} />
        </div>
      ) : (
        <div
          className={cn(
            'w-full h-full bg-gradient-to-br flex flex-col items-center justify-center gap-1.5 p-3 text-center',
            catVisual.bg
          )}
        >
          <div className="h-9 w-9 rounded-xl bg-white/75 dark:bg-white/10 border border-white/60 dark:border-white/15 flex items-center justify-center shadow-xs">
            <Icon className={cn('w-4 h-4', catVisual.accent)} />
          </div>
          <span className={cn('text-[10px] font-medium tracking-wide', catVisual.accent)}>
            {catVisual.label}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
