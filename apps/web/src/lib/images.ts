import { matchCuratedDestinationPhoto } from '@/lib/location-images/curated-registry';

export interface ImageMetadata {
  url: string;
  credit: string;
  creditUrl?: string;
  alt: string;
}

export interface CuratedDestinationOption {
  city: string;
  country: string;
  badge: string;
  vibe: string;
  suggestedDays: number;
  suggestedBudgetUSD: number;
  image: ImageMetadata | null;
}

export function getDestinationImage(city: string, country?: string): ImageMetadata | null {
  const match = matchCuratedDestinationPhoto(city, country);
  if (!match) return null;
  return {
    url: match.url,
    credit: match.attribution,
    alt: match.alt,
  };
}

function buildOption(
  city: string,
  country: string,
  badge: string,
  vibe: string,
  suggestedDays: number,
  suggestedBudgetUSD: number
): CuratedDestinationOption {
  return {
    city,
    country,
    badge,
    vibe,
    suggestedDays,
    suggestedBudgetUSD,
    image: getDestinationImage(city, country),
  };
}

export const CURATED_DESTINATIONS: CuratedDestinationOption[] = [
  buildOption(
    'Kyoto',
    'Japan',
    'Culture & Temples',
    'Zen gardens, ancient shrines, matcha tea, and peaceful bamboo groves.',
    5,
    2400
  ),
  buildOption(
    'Tokyo',
    'Japan',
    'Vibrant Megacity',
    'Illuminated avenues, historic Asakusa, neighborhood dining, and seamless rail.',
    7,
    2800
  ),
  buildOption(
    'Paris',
    'France',
    'Art & Architecture',
    'Boulevard bistros, world-class museums, Seine walks, and historic quarters.',
    6,
    3000
  ),
  buildOption(
    'Rome',
    'Italy',
    'Ancient Wonders',
    'Colosseum ruins, espresso plazas, Vatican masterpieces, and Trastevere dining.',
    5,
    2200
  ),
  buildOption(
    'Barcelona',
    'Spain',
    'Coast & Gaudi',
    'Gothic Quarter alleyways, Mediterranean tapas, beach sunsets, and architecture.',
    5,
    2100
  ),
  buildOption(
    'Lisbon',
    'Portugal',
    'Scenic Value & Trams',
    'Miradouro viewpoints, pastel de nata, coastal breezes, and hillside charm.',
    4,
    1600
  ),
  buildOption(
    'Amsterdam',
    'Netherlands',
    'Canals & Cycling',
    'Canal boat cruises, Van Gogh treasures, cycling paths, and open-air markets.',
    4,
    2000
  ),
  buildOption(
    'Bali',
    'Indonesia',
    'Tropical Wellness',
    'Ubud jungle sanctuaries, coastal cliff temples, surf beaches, and retreat villas.',
    7,
    1500
  ),
];
