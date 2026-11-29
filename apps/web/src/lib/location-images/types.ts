export type ImageResolutionLevel =
  | 'exact_entity'
  | 'verified_alt'
  | 'destination_context'
  | 'category_placeholder'
  | 'image_free';

export interface LocationImageQuery {
  name: string;
  city?: string;
  country?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  category?: string;
  isDestinationLevel?: boolean;
  allowDestinationContext?: boolean;
  preferImageFreeFallback?: boolean;
  knownImageUrl?: string | null;
  knownAttribution?: string | null;
}

export interface ResolvedLocationImage {
  url: string | null;
  level: ImageResolutionLevel;
  source: 'curated_registry' | 'wikimedia' | 'provided' | 'category_svg' | 'none';
  entityName: string;
  attribution?: string;
  license?: string;
  pageUrl?: string;
  width?: number;
  height?: number;
  alt: string;
  isContextual: boolean;
  verified: boolean;
  cachedAt: number;
}
