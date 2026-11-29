import { normalizePlaceQuery, scoreImageCandidate, RawWikiCandidate } from '@roamly/shared-utils';
import { LocationImageQuery, ResolvedLocationImage } from './types';

interface WikiApiPage {
  pageid?: number;
  title?: string;
  fullurl?: string;
  description?: string;
  thumbnail?: {
    source: string;
    width: number;
    height: number;
  };
  original?: {
    source: string;
    width: number;
    height: number;
  };
  coordinates?: Array<{
    lat: number;
    lon: number;
  }>;
}

interface WikiApiResponse {
  query?: {
    pages?: Record<string, WikiApiPage>;
  };
}

let rateLimitCooldownUntil = 0;

export async function fetchVerifiedWikimediaPhotos(
  query: LocationImageQuery,
  excludedUrls?: Set<string>
): Promise<ResolvedLocationImage[]> {
  if (Date.now() < rateLimitCooldownUntil) {
    return [];
  }

  const normalized = normalizePlaceQuery(query.name, query.city, query.country);
  if (normalized.isGenericSyntheticStop && !query.isDestinationLevel) {
    return [];
  }

  const searchTerms = [normalized.cleanName, query.city, query.country]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' ')
    .trim();

  if (!searchTerms) return [];

  const params = new URLSearchParams({
    origin: '*',
    format: 'json',
    action: 'query',
    generator: 'search',
    gsrsearch: searchTerms,
    gsrlimit: '6',
    prop: 'pageimages|coordinates|description|info',
    inprop: 'url',
    piprop: 'thumbnail|original',
    pithumbsize: '900',
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const response = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`, {
      signal: controller.signal,
    });

    if (response.status === 429) {
      rateLimitCooldownUntil = Date.now() + 60_000;
      return [];
    }
    if (!response.ok) return [];

    const data = (await response.json()) as WikiApiResponse;
    const pages = Object.values(data.query?.pages || {});
    if (pages.length === 0) return [];

    const scoredResults: Array<{ score: number; image: ResolvedLocationImage }> = [];

    for (const page of pages) {
      const thumbUrl = page.thumbnail?.source;
      const origUrl = page.original?.source;
      const chosenUrl = thumbUrl || origUrl;
      if (!chosenUrl || excludedUrls?.has(chosenUrl)) continue;

      const coord = page.coordinates?.[0];
      const rawCandidate: RawWikiCandidate = {
        title: page.title || '',
        description: page.description,
        imageUrl: chosenUrl,
        width: page.thumbnail?.width ?? page.original?.width,
        height: page.thumbnail?.height ?? page.original?.height,
        latitude: coord?.lat,
        longitude: coord?.lon,
        pageUrl: page.fullurl,
      };

      const evaluation = scoreImageCandidate(
        {
          name: query.name,
          city: query.city,
          country: query.country,
          latitude: query.latitude,
          longitude: query.longitude,
          isDestinationLevel: query.isDestinationLevel,
        },
        rawCandidate
      );

      if (!evaluation.accepted) continue;

      const level = scoredResults.length === 0 ? 'exact_entity' : 'verified_alt';
      scoredResults.push({
        score: evaluation.score,
        image: {
          url: chosenUrl,
          level,
          source: 'wikimedia',
          entityName: page.title || normalized.cleanName,
          attribution: `Wikipedia / Wikimedia Commons — ${page.title || normalized.cleanName}`,
          license: 'CC BY-SA / Public Domain',
          pageUrl: page.fullurl,
          width: rawCandidate.width,
          height: rawCandidate.height,
          alt: `${page.title || query.name}${query.city ? ` in ${query.city}` : ''}`,
          isContextual: false,
          verified: true,
          cachedAt: Date.now(),
        },
      });
    }

    scoredResults.sort((a, b) => b.score - a.score);
    return scoredResults.map((entry, idx) => ({
      ...entry.image,
      level: idx === 0 ? 'exact_entity' : 'verified_alt',
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}
