import { calculateHaversineDistanceKm } from './geo';

export interface CandidateEvalQuery {
  name: string;
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  isDestinationLevel?: boolean;
}

export interface RawWikiCandidate {
  title: string;
  description?: string;
  imageUrl?: string;
  width?: number;
  height?: number;
  latitude?: number;
  longitude?: number;
  attribution?: string;
  license?: string;
  pageUrl?: string;
}

export interface CandidateScoreResult {
  accepted: boolean;
  score: number;
  reason: string;
  distanceKm?: number;
}

export interface NormalizedPlaceQuery {
  cleanName: string;
  isGenericSyntheticStop: boolean;
  significantTokens: string[];
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  return calculateHaversineDistanceKm(
    { latitude: lat1, longitude: lon1 },
    { latitude: lat2, longitude: lon2 }
  );
}

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ōō]/gi, 'o')
    .replace(/[ūū]/gi, 'u');
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'at', 'on', 'and', 'to', 'for', 'near', 'by', 'around',
  'de', 'del', 'la', 'le', 'les', 'du', 'des', 'el', 'al', 'di', 'da', 'do',
]);

const SYNTHETIC_ACTIVITY_CUES = [
  'rest break',
  'dining stop',
  'culinary & dining',
  'cafe & rest',
  'walking tour',
  'morning tour',
  'afternoon tour',
  'breakfast stop',
  'lunch stop',
  'dinner stop',
  'street food &',
  'photo spot',
  'free time',
  'check-in',
  'airport transfer',
  'regional street food',
  'neighborhood artisan bistro',
  'craft workshops',
  'morning architecture & heritage walk',
];

const GENERIC_NOUNS = new Set([
  'relaxed', 'cafe', 'coffee', 'tea', 'rest', 'break', 'local', 'culinary', 'dining', 'stop',
  'morning', 'afternoon', 'evening', 'midday', 'lunch', 'dinner', 'breakfast', 'walking', 'walk',
  'tour', 'guided', 'street', 'food', 'regional', 'artisan', 'bistro', 'spot', 'highlights',
  'highlight', 'added', 'inspiration', 'exploration', 'discovery', 'experience', 'visit', 'explore',
  'historic', 'quarter', 'neighborhood', 'district', 'traditional', 'promenade', 'tasting',
  'casual', 'counter', 'eatery', 'shops', 'independent', 'contemporary', 'scenic', 'panoramic',
]);

export function normalizePlaceQuery(
  rawName: string,
  city?: string,
  country?: string
): NormalizedPlaceQuery {
  let clean = (rawName || '').trim();

  // Strip common synthetic planner action prefixes
  clean = clean.replace(
    /^(visit|explore|discover|tour of|guided tour of|morning at|afternoon at|evening at|walk through|stay at)\s+/i,
    ''
  );
  if (city) {
    const escapedCity = city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`\\s+in\\s+${escapedCity}$`, 'i'), '').trim();
  }

  const lowerRaw = stripDiacritics(rawName || '').toLowerCase();
  const hasSyntheticCue = SYNTHETIC_ACTIVITY_CUES.some((cue) => lowerRaw.includes(cue));

  const cityTokens = new Set(
    stripDiacritics(city || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2)
  );
  const countryTokens = new Set(
    stripDiacritics(country || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2)
  );

  const normalizedWords = stripDiacritics(clean)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));

  const entitySpecificWords = normalizedWords.filter(
    (w) => !GENERIC_NOUNS.has(w) && !cityTokens.has(w) && !countryTokens.has(w)
  );

  const isGenericSyntheticStop =
    clean.length < 3 ||
    (hasSyntheticCue && entitySpecificWords.length === 0) ||
    (normalizedWords.length === 1 && GENERIC_NOUNS.has(normalizedWords[0]));

  const significantTokens =
    entitySpecificWords.length > 0 ? entitySpecificWords : normalizedWords;

  return {
    cleanName: clean || rawName.trim(),
    isGenericSyntheticStop,
    significantTokens,
  };
}

const REJECTED_ASSET_PATTERNS = [
  '.svg',
  '.gif',
  '.tif',
  '.tiff',
  '.pdf',
  'flag_of',
  'coat_of_arms',
  'locator_map',
  'location_map',
  'map_of',
  '_map.',
  'route_map',
  'logo',
  'icon',
  'seal_of',
  'emblem_of',
  'diagram',
  'plan_of',
  'floorplan',
  'signature',
  'plaque',
  'postage_stamp',
  'commons-logo',
  'watermark',
  'collage',
  'montage',
  'blank_map',
  'wikivoyage',
];

export function isRejectedImageAsset(urlOrTitle: string): boolean {
  const lower = (urlOrTitle || '').toLowerCase();
  return REJECTED_ASSET_PATTERNS.some((pat) => lower.includes(pat));
}

const NON_PLACE_DESCRIPTION_TERMS = [
  'disambiguation',
  'surname',
  'given name',
  'species of',
  'genus of',
  'musical album',
  'studio album',
  'television series',
  'feature film',
  'video game',
  'dish made',
  'type of noodle',
  'brand of',
];

const CONFLICTING_COUNTRIES = [
  'united states',
  'canada',
  'united kingdom',
  'france',
  'japan',
  'italy',
  'spain',
  'portugal',
  'germany',
  'china',
  'india',
  'australia',
  'brazil',
  'mexico',
  'netherlands',
  'iceland',
  'singapore',
  'indonesia',
  'thailand',
  'greece',
  'switzerland',
  'austria',
  'turkey',
  'egypt',
  'morocco',
  'peru',
];

export function scoreImageCandidate(
  query: CandidateEvalQuery,
  candidate: RawWikiCandidate
): CandidateScoreResult {
  if (!candidate.imageUrl) {
    return { accepted: false, score: 0, reason: 'Missing candidate image URL' };
  }
  if (isRejectedImageAsset(candidate.imageUrl) || isRejectedImageAsset(candidate.title)) {
    return { accepted: false, score: 0, reason: 'Rejected non-photographic asset (map/flag/logo/svg)' };
  }

  if (candidate.width !== undefined && candidate.height !== undefined) {
    if (candidate.width < 320 || candidate.height < 200) {
      return { accepted: false, score: 0, reason: 'Image resolution too low' };
    }
    const aspect = candidate.width / Math.max(1, candidate.height);
    if (aspect > 3.8 || aspect < 0.45) {
      return { accepted: false, score: 0, reason: 'Extreme aspect ratio rejected' };
    }
  }

  const descLower = stripDiacritics(candidate.description || '').toLowerCase();
  const titleLower = stripDiacritics(candidate.title || '').toLowerCase();

  if (NON_PLACE_DESCRIPTION_TERMS.some((term) => descLower.includes(term))) {
    return { accepted: false, score: 0, reason: 'Candidate is a non-geographic concept article' };
  }

  // Conflicting country detection
  const targetCountryLower = stripDiacritics(query.country || '').toLowerCase();
  if (targetCountryLower) {
    for (const countryName of CONFLICTING_COUNTRIES) {
      if (
        countryName !== targetCountryLower &&
        !targetCountryLower.includes(countryName) &&
        (descLower.includes(countryName) || titleLower.includes(countryName))
      ) {
        return {
          accepted: false,
          score: 0,
          reason: `Geographic conflict: candidate references '${countryName}' instead of '${query.country}'`,
        };
      }
    }
  }

  // Coordinate mismatch gate
  let distanceKm: number | undefined;
  let geoScore = 0;
  let geoConfirmed = false;

  if (
    query.latitude !== undefined &&
    query.longitude !== undefined &&
    candidate.latitude !== undefined &&
    candidate.longitude !== undefined
  ) {
    distanceKm = haversineDistanceKm(
      query.latitude,
      query.longitude,
      candidate.latitude,
      candidate.longitude
    );
    const maxRadius = query.isDestinationLevel ? 80 : 35;
    if (distanceKm > maxRadius) {
      return {
        accepted: false,
        score: 0,
        distanceKm,
        reason: `Coordinate mismatch: ${distanceKm} km away exceeds ${maxRadius} km threshold`,
      };
    }
    geoConfirmed = true;
    if (distanceKm <= 5) {
      geoScore = 0.35;
    } else if (distanceKm <= 20) {
      geoScore = 0.25;
    } else {
      geoScore = 0.15;
    }
  }

  const normalized = normalizePlaceQuery(query.name, query.city, query.country);
  if (normalized.isGenericSyntheticStop && !query.isDestinationLevel) {
    return { accepted: false, score: 0, reason: 'Generic synthetic stop skipped' };
  }

  const combinedMeta = `${titleLower} ${descLower}`;
  const targetCityLower = stripDiacritics(query.city || '').toLowerCase();

  if (targetCityLower && combinedMeta.includes(targetCityLower)) {
    geoConfirmed = true;
    if (geoScore === 0) geoScore = 0.2;
  } else if (targetCountryLower && combinedMeta.includes(targetCountryLower)) {
    geoConfirmed = true;
    if (geoScore === 0) geoScore = 0.15;
  }

  const tokens = normalized.significantTokens;
  let nameScore = 0;
  if (tokens.length > 0) {
    const matchedCount = tokens.filter((tok) => titleLower.includes(tok)).length;
    const overlapRatio = matchedCount / tokens.length;
    if (overlapRatio < 0.5) {
      return {
        accepted: false,
        score: overlapRatio * 0.4,
        distanceKm,
        reason: 'Insufficient place-name match in candidate title',
      };
    }
    nameScore = 0.35 + overlapRatio * 0.25;
  } else if (query.isDestinationLevel && targetCityLower && titleLower.includes(targetCityLower)) {
    nameScore = 0.55;
  } else {
    return { accepted: false, score: 0, distanceKm, reason: 'No matching query tokens' };
  }

  if (!geoConfirmed && !query.isDestinationLevel) {
    return {
      accepted: false,
      score: nameScore,
      distanceKm,
      reason: 'Missing geographic confirmation (no matching coordinates, city, or country)',
    };
  }

  const descriptionBonus = candidate.description && candidate.description.length > 8 ? 0.08 : 0;
  const totalScore = Math.min(1, Math.round((nameScore + geoScore + descriptionBonus) * 100) / 100);

  return {
    accepted: totalScore >= 0.65,
    score: totalScore,
    distanceKm,
    reason: totalScore >= 0.65 ? 'Verified geographic & name match' : 'Score below threshold',
  };
}
