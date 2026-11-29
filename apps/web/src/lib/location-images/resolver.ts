import { normalizePlaceQuery } from '@roamly/shared-utils';
import {
  getCachedLocationImage,
  setCachedLocationImage,
  withImageRequestDedup,
  buildImageCacheKey,
} from './cache';
import {
  matchCuratedDestinationPhoto,
  matchCuratedLandmarkPhoto,
} from './curated-registry';
import { fetchVerifiedWikimediaPhotos } from './wikimedia-provider';
import { LocationImageQuery, ResolvedLocationImage } from './types';

function makeFallbackResult(query: LocationImageQuery): ResolvedLocationImage {
  const level = query.preferImageFreeFallback ? 'image_free' : 'category_placeholder';
  return {
    url: null,
    level,
    source: query.preferImageFreeFallback ? 'none' : 'category_svg',
    entityName: query.name,
    alt: `${query.name}${query.city ? `, ${query.city}` : ''}`,
    isContextual: false,
    verified: false,
    cachedAt: Date.now(),
  };
}

function resolveCuratedSync(
  query: LocationImageQuery,
  excludedUrls?: Set<string>
): ResolvedLocationImage | null {
  // 0. If caller already supplied a verified destination/hero URL (e.g. from backend curated guide)
  if (query.knownImageUrl && !excludedUrls?.has(query.knownImageUrl)) {
    return {
      url: query.knownImageUrl,
      level: query.isDestinationLevel ? 'exact_entity' : 'verified_alt',
      source: 'provided',
      entityName: query.name,
      attribution: query.knownAttribution || undefined,
      alt: `${query.name}${query.country ? `, ${query.country}` : ''}`,
      isContextual: false,
      verified: true,
      cachedAt: Date.now(),
    };
  }

  // 1. Exact curated destination hero or curated landmark match
  if (query.isDestinationLevel) {
    const destMatch = matchCuratedDestinationPhoto(
      query.city || query.name,
      query.country,
      excludedUrls
    );
    if (destMatch) {
      return {
        url: destMatch.url,
        level: 'exact_entity',
        source: 'curated_registry',
        entityName: destMatch.city,
        attribution: destMatch.attribution,
        license: destMatch.license,
        alt: destMatch.alt,
        isContextual: false,
        verified: true,
        cachedAt: Date.now(),
      };
    }
  } else {
    const landmarkMatch = matchCuratedLandmarkPhoto(
      query.name,
      query.city,
      query.country,
      excludedUrls
    );
    if (landmarkMatch) {
      return {
        url: landmarkMatch.url,
        level: 'exact_entity',
        source: 'curated_registry',
        entityName: query.name,
        attribution: landmarkMatch.attribution,
        license: landmarkMatch.license,
        alt: landmarkMatch.alt,
        isContextual: false,
        verified: true,
        cachedAt: Date.now(),
      };
    }
  }

  return null;
}

export function getInitialLocationImageSync(
  query: LocationImageQuery,
  excludedUrls?: Set<string>
): ResolvedLocationImage | null {
  const curated = resolveCuratedSync(query, excludedUrls);
  if (curated) return curated;

  const cached = getCachedLocationImage(query, excludedUrls);
  if (cached) return cached;

  const normalized = normalizePlaceQuery(query.name, query.city, query.country);
  if (normalized.isGenericSyntheticStop && !query.isDestinationLevel) {
    return makeFallbackResult(query);
  }

  return null;
}

export async function resolveLocationImage(
  query: LocationImageQuery,
  excludedUrls?: Set<string>
): Promise<ResolvedLocationImage> {
  // Check Level 1 curated / provided synchronous matches
  const syncDirect = resolveCuratedSync(query, excludedUrls);
  if (syncDirect) return syncDirect;

  // Check persistent cache (including negative cache entries)
  const cached = getCachedLocationImage(query, excludedUrls);
  if (cached) return cached;

  const normalized = normalizePlaceQuery(query.name, query.city, query.country);
  if (normalized.isGenericSyntheticStop && !query.isDestinationLevel && !query.allowDestinationContext) {
    const fallback = makeFallbackResult(query);
    setCachedLocationImage(query, fallback);
    return fallback;
  }

  const dedupKey = `${buildImageCacheKey(query)}::ex=${Array.from(excludedUrls || []).sort().join(',')}`;

  return withImageRequestDedup(dedupKey, async () => {
    // Level 1 & Level 2: Scored Wikimedia / Wikipedia entity lookup
    if (!normalized.isGenericSyntheticStop || query.isDestinationLevel) {
      const wikiMatches = await fetchVerifiedWikimediaPhotos(query, excludedUrls);
      if (wikiMatches.length > 0) {
        setCachedLocationImage(query, wikiMatches[0]);
        return wikiMatches[0];
      }
    }

    // Level 3: Destination context photo (ONLY when explicitly permitted for headers/trip cards)
    if (query.allowDestinationContext && query.city) {
      const curatedContext = matchCuratedDestinationPhoto(query.city, query.country, excludedUrls);
      if (curatedContext) {
        const ctxResult: ResolvedLocationImage = {
          url: curatedContext.url,
          level: 'destination_context',
          source: 'curated_registry',
          entityName: curatedContext.city,
          attribution: curatedContext.attribution,
          license: curatedContext.license,
          alt: `${curatedContext.city}, ${curatedContext.country} (contextual destination view)`,
          isContextual: true,
          verified: true,
          cachedAt: Date.now(),
        };
        setCachedLocationImage(query, ctxResult);
        return ctxResult;
      }

      const cityWikiMatches = await fetchVerifiedWikimediaPhotos(
        {
          name: query.city,
          city: query.city,
          country: query.country,
          latitude: query.latitude,
          longitude: query.longitude,
          isDestinationLevel: true,
        },
        excludedUrls
      );
      if (cityWikiMatches.length > 0) {
        const ctxWiki: ResolvedLocationImage = {
          ...cityWikiMatches[0],
          level: 'destination_context',
          isContextual: true,
          alt: `${query.city}${query.country ? `, ${query.country}` : ''} (contextual destination view)`,
        };
        setCachedLocationImage(query, ctxWiki);
        return ctxWiki;
      }
    }

    // Level 4 & Level 5: Category-specific artwork or clean image-free placeholder
    const fallback = makeFallbackResult(query);
    setCachedLocationImage(query, fallback);
    return fallback;
  });
}
