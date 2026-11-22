/**
 * Verified royalty-free travel imagery via Unsplash CDN with photographer attribution.
 * Zero external API rate limits or latency; fallback mappings guarantee all cards render imagery cleanly.
 */

export interface ImageMetadata {
  url: string;
  credit: string;
  creditUrl?: string;
  alt: string;
}

const DESTINATION_IMAGE_REGISTRY: Record<string, ImageMetadata> = {
  kyoto: {
    url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Su San Lee on Unsplash',
    alt: 'Traditional pagoda and autumn trees in Kyoto, Japan',
  },
  tokyo: {
    url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Pawel Nolbert on Unsplash',
    alt: 'Tokyo illuminated streets and Tokyo Tower at twilight',
  },
  paris: {
    url: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Chris Karidis on Unsplash',
    alt: 'Eiffel Tower and Paris city view from above',
  },
  rome: {
    url: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by David Köhler on Unsplash',
    alt: 'The historic Roman Colosseum in warm sunlight',
  },
  barcelona: {
    url: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Enric Cruz López on Unsplash',
    alt: 'Aerial view of Barcelona city architecture and coast',
  },
  lisbon: {
    url: 'https://images.unsplash.com/photo-1509840841025-9088ba78a826?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Aayush Gupta on Unsplash',
    alt: 'Historic yellow tram on a cobblestone street in Lisbon',
  },
  'new york': {
    url: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Lerone Pieters on Unsplash',
    alt: 'New York City skyline with historic brick streets',
  },
  london: {
    url: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Benjamin Davies on Unsplash',
    alt: 'London Tower Bridge over the River Thames',
  },
  bali: {
    url: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Oliver Sjöström on Unsplash',
    alt: 'Tropical lush rice terraces in Ubud, Bali',
  },
  amsterdam: {
    url: 'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Adrien Olichon on Unsplash',
    alt: 'Historic canal houses and bicycles in Amsterdam',
  },
  reykjavik: {
    url: 'https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Jon Flobrant on Unsplash',
    alt: 'Iceland scenic waterfall and volcanic landscape',
  },
  singapore: {
    url: 'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1000&q=80',
    credit: 'Photo by Victor He on Unsplash',
    alt: 'Gardens by the Bay supertrees in Singapore',
  },
};

const CATEGORY_IMAGE_REGISTRY: Record<string, ImageMetadata> = {
  sightseeing: {
    url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Kalen Emsley on Unsplash',
    alt: 'Scenic road trip lookout and traveler',
  },
  dining: {
    url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Nick Karvounis on Unsplash',
    alt: 'Cozy restaurant dining table with local delicacies',
  },
  culture: {
    url: 'https://images.unsplash.com/photo-1566127444979-b3d2b654e3d7?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Mika Baumeister on Unsplash',
    alt: 'Art museum gallery and historic exhibition hall',
  },
  outdoor: {
    url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Sebastian Unrau on Unsplash',
    alt: 'Lush green forest walking trail',
  },
  relaxation: {
    url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Jared Rice on Unsplash',
    alt: 'Serene botanical garden and relaxation bench',
  },
  transportation: {
    url: 'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Matthew Henry on Unsplash',
    alt: 'Modern high-speed train on railway tracks',
  },
  lodging: {
    url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
    credit: 'Photo by Visual Stories on Unsplash',
    alt: 'Boutique hotel courtyard and cozy rooms',
  },
};

const DEFAULT_DESTINATION_IMAGE: ImageMetadata = {
  url: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1000&q=80',
  credit: 'Photo by Annie Spratt on Unsplash',
  alt: 'Scenic global travel destination',
};

const DEFAULT_ACTIVITY_IMAGE: ImageMetadata = {
  url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=600&q=80',
  credit: 'Photo by Kalen Emsley on Unsplash',
  alt: 'Travel adventure activity',
};

export function getDestinationImage(city: string, country?: string): ImageMetadata {
  const normalizedCity = city?.trim().toLowerCase() || '';
  if (normalizedCity in DESTINATION_IMAGE_REGISTRY) {
    return DESTINATION_IMAGE_REGISTRY[normalizedCity];
  }

  // Match partial substring (e.g., "Tokyo Metropolitan" -> "tokyo")
  for (const [key, val] of Object.entries(DESTINATION_IMAGE_REGISTRY)) {
    if (normalizedCity.includes(key) || (country && country.toLowerCase().includes(key))) {
      return val;
    }
  }

  return DEFAULT_DESTINATION_IMAGE;
}

export function getActivityImage(
  category: string,
  activityName?: string,
  locationName?: string
): ImageMetadata {
  const text = `${category} ${activityName || ''} ${locationName || ''}`.toLowerCase();

  if (text.includes('food') || text.includes('dining') || text.includes('ramen') || text.includes('market') || text.includes('restaurant') || text.includes('cafe')) {
    return CATEGORY_IMAGE_REGISTRY.dining;
  }
  if (text.includes('museum') || text.includes('temple') || text.includes('shrine') || text.includes('culture') || text.includes('history') || text.includes('palace') || text.includes('castle')) {
    return CATEGORY_IMAGE_REGISTRY.culture;
  }
  if (text.includes('park') || text.includes('hike') || text.includes('garden') || text.includes('trail') || text.includes('outdoor') || text.includes('beach') || text.includes('lake')) {
    return CATEGORY_IMAGE_REGISTRY.outdoor;
  }
  if (text.includes('train') || text.includes('transit') || text.includes('flight') || text.includes('metro') || text.includes('drive')) {
    return CATEGORY_IMAGE_REGISTRY.transportation;
  }
  if (text.includes('hotel') || text.includes('stay') || text.includes('check-in') || text.includes('lodging')) {
    return CATEGORY_IMAGE_REGISTRY.lodging;
  }
  if (text.includes('relax') || text.includes('tea') || text.includes('spa') || text.includes('onsen')) {
    return CATEGORY_IMAGE_REGISTRY.relaxation;
  }

  const normalizedCategory = category?.trim().toLowerCase() || 'sightseeing';
  return CATEGORY_IMAGE_REGISTRY[normalizedCategory] || DEFAULT_ACTIVITY_IMAGE;
}

export interface CuratedDestinationOption {
  city: string;
  country: string;
  badge: string;
  vibe: string;
  suggestedDays: number;
  suggestedBudgetUSD: number;
  image: ImageMetadata;
}

export const CURATED_DESTINATIONS: CuratedDestinationOption[] = [
  {
    city: 'Kyoto',
    country: 'Japan',
    badge: 'Culture & Temples',
    vibe: 'Zen gardens, ancient shrines, matcha tea, and peaceful bamboo groves.',
    suggestedDays: 5,
    suggestedBudgetUSD: 2400,
    image: DESTINATION_IMAGE_REGISTRY.kyoto,
  },
  {
    city: 'Tokyo',
    country: 'Japan',
    badge: 'Vibrant Megacity',
    vibe: 'Neon nightscapes, historic Asakusa, world-class food, and seamless rail.',
    suggestedDays: 7,
    suggestedBudgetUSD: 2800,
    image: DESTINATION_IMAGE_REGISTRY.tokyo,
  },
  {
    city: 'Paris',
    country: 'France',
    badge: 'Art & Architecture',
    vibe: 'Boulevard bistros, world-class museums, Seine walks, and historic quarters.',
    suggestedDays: 6,
    suggestedBudgetUSD: 3000,
    image: DESTINATION_IMAGE_REGISTRY.paris,
  },
  {
    city: 'Rome',
    country: 'Italy',
    badge: 'Ancient Wonders',
    vibe: 'Colosseum ruins, espresso plazas, Vatican masterpieces, and Trastevere dining.',
    suggestedDays: 5,
    suggestedBudgetUSD: 2200,
    image: DESTINATION_IMAGE_REGISTRY.rome,
  },
  {
    city: 'Barcelona',
    country: 'Spain',
    badge: 'Coast & Gaudi',
    vibe: 'Gothic Quarter alleyways, Mediterranean tapas, beach sunsets, and architecture.',
    suggestedDays: 5,
    suggestedBudgetUSD: 2100,
    image: DESTINATION_IMAGE_REGISTRY.barcelona,
  },
  {
    city: 'Lisbon',
    country: 'Portugal',
    badge: 'Scenic Value & Trams',
    vibe: 'Miradouro viewpoints, pastel de nata, coastal breezes, and budget-friendly charm.',
    suggestedDays: 4,
    suggestedBudgetUSD: 1600,
    image: DESTINATION_IMAGE_REGISTRY.lisbon,
  },
  {
    city: 'Amsterdam',
    country: 'Netherlands',
    badge: 'Canals & Cycling',
    vibe: 'Canal boat cruises, Van Gogh treasures, cycling paths, and open-air markets.',
    suggestedDays: 4,
    suggestedBudgetUSD: 2000,
    image: DESTINATION_IMAGE_REGISTRY.amsterdam,
  },
  {
    city: 'Bali',
    country: 'Indonesia',
    badge: 'Tropical Wellness',
    vibe: 'Ubud jungle sanctuaries, coastal cliff temples, surf beaches, and retreat villas.',
    suggestedDays: 7,
    suggestedBudgetUSD: 1500,
    image: DESTINATION_IMAGE_REGISTRY.bali,
  },
];
