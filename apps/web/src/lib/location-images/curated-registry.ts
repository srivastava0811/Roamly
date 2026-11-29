export interface CuratedPlacePhoto {
  id: string;
  city: string;
  country: string;
  aliases?: string[];
  latitude: number;
  longitude: number;
  url: string;
  attribution: string;
  license: string;
  alt: string;
  isDestinationHero: boolean;
  landmarkTerms?: string[];
}

export const CURATED_LOCATION_PHOTOS: CuratedPlacePhoto[] = [
  {
    id: 'kyoto-city',
    city: 'Kyoto',
    country: 'Japan',
    latitude: 35.0116,
    longitude: 135.7681,
    url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Su San Lee on Unsplash',
    license: 'Unsplash License',
    alt: 'Yasaka Pagoda and traditional wooden streetscape in Kyoto, Japan',
    isDestinationHero: true,
    landmarkTerms: ['yasaka pagoda', 'higashiyama'],
  },
  {
    id: 'tokyo-city',
    city: 'Tokyo',
    country: 'Japan',
    latitude: 35.6762,
    longitude: 139.6503,
    url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Pawel Nolbert on Unsplash',
    license: 'Unsplash License',
    alt: 'Illuminated skyline and Tokyo Tower at dusk in Tokyo, Japan',
    isDestinationHero: true,
    landmarkTerms: ['tokyo tower'],
  },
  {
    id: 'osaka-city',
    city: 'Osaka',
    country: 'Japan',
    latitude: 34.6937,
    longitude: 135.5023,
    url: 'https://images.unsplash.com/photo-1590559899731-a382839e5549?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Alexander Smagin on Unsplash',
    license: 'Unsplash License',
    alt: 'Osaka illuminated canal district in Japan',
    isDestinationHero: true,
    landmarkTerms: ['dotonbori'],
  },
  {
    id: 'paris-city',
    city: 'Paris',
    country: 'France',
    latitude: 48.8566,
    longitude: 2.3522,
    url: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Chris Karidis on Unsplash',
    license: 'Unsplash License',
    alt: 'Eiffel Tower rising over Parisian rooftops',
    isDestinationHero: true,
    landmarkTerms: ['eiffel tower', 'tour eiffel', 'champ de mars'],
  },
  {
    id: 'rome-city',
    city: 'Rome',
    country: 'Italy',
    latitude: 41.9028,
    longitude: 12.4964,
    url: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by David Köhler on Unsplash',
    license: 'Unsplash License',
    alt: 'The historic Colosseum amphitheatre in Rome, Italy',
    isDestinationHero: true,
    landmarkTerms: ['colosseum', 'colosseo'],
  },
  {
    id: 'venice-city',
    city: 'Venice',
    country: 'Italy',
    latitude: 45.4408,
    longitude: 12.3155,
    url: 'https://images.unsplash.com/photo-1514890547357-a9ee288728e0?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Henrique Ferreira on Unsplash',
    license: 'Unsplash License',
    alt: 'Grand Canal and historic waterfront buildings in Venice, Italy',
    isDestinationHero: true,
    landmarkTerms: ['grand canal', 'rialto'],
  },
  {
    id: 'florence-city',
    city: 'Florence',
    country: 'Italy',
    latitude: 43.7696,
    longitude: 11.2558,
    url: 'https://images.unsplash.com/photo-1543429258-922296f0066a?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Jonathan Körner on Unsplash',
    license: 'Unsplash License',
    alt: 'Duomo dome and terracotta roofs of Florence, Italy',
    isDestinationHero: true,
    landmarkTerms: ['duomo', 'santa maria del fiore'],
  },
  {
    id: 'barcelona-city',
    city: 'Barcelona',
    country: 'Spain',
    latitude: 41.3874,
    longitude: 2.1686,
    url: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Enric Cruz López on Unsplash',
    license: 'Unsplash License',
    alt: 'Aerial cityscape of Eixample and Barcelona waterfront, Spain',
    isDestinationHero: true,
  },
  {
    id: 'madrid-city',
    city: 'Madrid',
    country: 'Spain',
    latitude: 40.4168,
    longitude: -3.7038,
    url: 'https://images.unsplash.com/photo-1539037116277-4db20889f2d4?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Florian Wehde on Unsplash',
    license: 'Unsplash License',
    alt: 'Historic Gran Via architecture at twilight in Madrid, Spain',
    isDestinationHero: true,
    landmarkTerms: ['gran via'],
  },
  {
    id: 'lisbon-city',
    city: 'Lisbon',
    country: 'Portugal',
    latitude: 38.7223,
    longitude: -9.1393,
    url: 'https://images.unsplash.com/photo-1509840841025-9088ba78a826?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Aayush Gupta on Unsplash',
    license: 'Unsplash License',
    alt: 'Classic yellow tram on hillside tracks in Lisbon, Portugal',
    isDestinationHero: true,
    landmarkTerms: ['tram 28', 'alfama'],
  },
  {
    id: 'new-york-city',
    city: 'New York',
    country: 'United States',
    aliases: ['nyc', 'manhattan', 'new york city'],
    latitude: 40.7128,
    longitude: -74.006,
    url: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Lerone Pieters on Unsplash',
    license: 'Unsplash License',
    alt: 'Manhattan street view and skyline towers in New York',
    isDestinationHero: true,
  },
  {
    id: 'london-city',
    city: 'London',
    country: 'United Kingdom',
    latitude: 51.5072,
    longitude: -0.1276,
    url: 'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Benjamin Davies on Unsplash',
    license: 'Unsplash License',
    alt: 'Tower Bridge spanning the River Thames in London',
    isDestinationHero: true,
    landmarkTerms: ['tower bridge', 'thames'],
  },
  {
    id: 'bali-city',
    city: 'Bali',
    country: 'Indonesia',
    aliases: ['ubud', 'denpasar'],
    latitude: -8.4095,
    longitude: 115.1889,
    url: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Oliver Sjöström on Unsplash',
    license: 'Unsplash License',
    alt: 'Lush green rice terraces and palms in Ubud, Bali',
    isDestinationHero: true,
    landmarkTerms: ['tegallalang', 'rice terrace'],
  },
  {
    id: 'amsterdam-city',
    city: 'Amsterdam',
    country: 'Netherlands',
    latitude: 52.3676,
    longitude: 4.9041,
    url: 'https://images.unsplash.com/photo-1512470876302-972faa2aa9a4?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Adrien Olichon on Unsplash',
    license: 'Unsplash License',
    alt: 'Historic canal-side gabled houses and bridge in Amsterdam',
    isDestinationHero: true,
  },
  {
    id: 'reykjavik-city',
    city: 'Reykjavik',
    country: 'Iceland',
    aliases: ['iceland', 'reykjavík'],
    latitude: 64.1466,
    longitude: -21.9426,
    url: 'https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Jon Flobrant on Unsplash',
    license: 'Unsplash License',
    alt: 'Dramatic waterfall and volcanic cliffs in Iceland',
    isDestinationHero: true,
  },
  {
    id: 'singapore-city',
    city: 'Singapore',
    country: 'Singapore',
    latitude: 1.3521,
    longitude: 103.8198,
    url: 'https://images.unsplash.com/photo-1525625293386-3f8f99389edd?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Victor He on Unsplash',
    license: 'Unsplash License',
    alt: 'Gardens by the Bay Supertrees and Marina skyline in Singapore',
    isDestinationHero: true,
    landmarkTerms: ['gardens by the bay', 'supertree', 'marina bay'],
  },
  {
    id: 'shanghai-city',
    city: 'Shanghai',
    country: 'China',
    latitude: 31.2304,
    longitude: 121.4737,
    url: 'https://images.unsplash.com/photo-1548919973-5cef591cdbc9?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Edward He on Unsplash',
    license: 'Unsplash License',
    alt: 'Pudong skyline across the Huangpu River from the Bund in Shanghai',
    isDestinationHero: true,
    landmarkTerms: ['the bund', 'pudong', 'oriental pearl'],
  },
  {
    id: 'seoul-city',
    city: 'Seoul',
    country: 'South Korea',
    latitude: 37.5665,
    longitude: 126.978,
    url: 'https://images.unsplash.com/photo-1538485399081-7191377e8241?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Ciaran O Brien on Unsplash',
    license: 'Unsplash License',
    alt: 'Historic Bukchon rooftops with Namsan Seoul Tower in the background',
    isDestinationHero: true,
  },
  {
    id: 'bangkok-city',
    city: 'Bangkok',
    country: 'Thailand',
    latitude: 13.7563,
    longitude: 100.5018,
    url: 'https://images.unsplash.com/photo-1508009603885-50cf7c579365?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Mathew Schwartz on Unsplash',
    license: 'Unsplash License',
    alt: 'Wat Arun riverside spire and Chao Phraya boats in Bangkok',
    isDestinationHero: true,
    landmarkTerms: ['wat arun'],
  },
  {
    id: 'prague-city',
    city: 'Prague',
    country: 'Czech Republic',
    latitude: 50.0755,
    longitude: 14.4378,
    url: 'https://images.unsplash.com/photo-1541849546-216549ae216d?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Anthony Delanoix on Unsplash',
    license: 'Unsplash License',
    alt: 'Charles Bridge and Old Town spires across the Vltava in Prague',
    isDestinationHero: true,
    landmarkTerms: ['charles bridge'],
  },
  {
    id: 'vienna-city',
    city: 'Vienna',
    country: 'Austria',
    latitude: 48.2082,
    longitude: 16.3738,
    url: 'https://images.unsplash.com/photo-1516550893923-42d28e5677af?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Leyre on Unsplash',
    license: 'Unsplash License',
    alt: 'Historic palace facades and boulevards in Vienna, Austria',
    isDestinationHero: true,
  },
  {
    id: 'santorini-city',
    city: 'Santorini',
    country: 'Greece',
    aliases: ['oia', 'fira'],
    latitude: 36.3932,
    longitude: 25.4615,
    url: 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Ryan Spencer on Unsplash',
    license: 'Unsplash License',
    alt: 'Whitewashed cliffside buildings overlooking the Aegean caldera in Santorini',
    isDestinationHero: true,
    landmarkTerms: ['oia', 'caldera'],
  },
  {
    id: 'istanbul-city',
    city: 'Istanbul',
    country: 'Turkey',
    latitude: 41.0082,
    longitude: 28.9784,
    url: 'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Anna Berdnik on Unsplash',
    license: 'Unsplash License',
    alt: 'Historic mosque domes along the Bosphorus strait in Istanbul',
    isDestinationHero: true,
  },
  {
    id: 'marrakech-city',
    city: 'Marrakech',
    country: 'Morocco',
    latitude: 31.6295,
    longitude: -7.9811,
    url: 'https://images.unsplash.com/photo-1597212618440-806262de4f6b?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Louis Hansel on Unsplash',
    license: 'Unsplash License',
    alt: 'Warm terracotta courtyard walls and palms in Marrakech, Morocco',
    isDestinationHero: true,
  },
  {
    id: 'sydney-city',
    city: 'Sydney',
    country: 'Australia',
    latitude: -33.8688,
    longitude: 151.2093,
    url: 'https://images.unsplash.com/photo-1506973035872-a4ec16b8e8d9?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Dan Freeman on Unsplash',
    license: 'Unsplash License',
    alt: 'Sydney Opera House and harbor waterfront in Australia',
    isDestinationHero: true,
    landmarkTerms: ['opera house', 'harbour bridge'],
  },
  {
    id: 'san-francisco-city',
    city: 'San Francisco',
    country: 'United States',
    latitude: 37.7749,
    longitude: -122.4194,
    url: 'https://images.unsplash.com/photo-1501594907352-04cda38ebc29?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Joseph Barrientos on Unsplash',
    license: 'Unsplash License',
    alt: 'Golden Gate Bridge spanning San Francisco Bay at sunrise',
    isDestinationHero: true,
    landmarkTerms: ['golden gate bridge'],
  },
  {
    id: 'zurich-city',
    city: 'Zurich',
    country: 'Switzerland',
    aliases: ['zürich'],
    latitude: 47.3769,
    longitude: 8.5417,
    url: 'https://images.unsplash.com/photo-1515488764276-beab7607c1e6?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Henrique Ferreira on Unsplash',
    license: 'Unsplash License',
    alt: 'Limmat riverfront and church spires in Zurich, Switzerland',
    isDestinationHero: true,
  },
  {
    id: 'cusco-city',
    city: 'Cusco',
    country: 'Peru',
    latitude: -13.5319,
    longitude: -71.9675,
    url: 'https://images.unsplash.com/photo-1526392060635-9d6019884377?auto=format&fit=crop&w=1200&q=80',
    attribution: 'Photo by Willian Justen de Vasconcellos on Unsplash',
    license: 'Unsplash License',
    alt: 'Andean terraced citadel surrounded by misty peaks near Cusco, Peru',
    isDestinationHero: true,
    landmarkTerms: ['machu picchu', 'sacred valley'],
  },
];

export function matchCuratedDestinationPhoto(
  city?: string,
  country?: string,
  excludedUrls?: Set<string>
): CuratedPlacePhoto | null {
  const normCity = (city || '').trim().toLowerCase();
  if (!normCity) return null;
  const normCountry = (country || '').trim().toLowerCase();

  for (const entry of CURATED_LOCATION_PHOTOS) {
    if (excludedUrls?.has(entry.url)) continue;
    const entryCity = entry.city.toLowerCase();
    const cityMatches =
      normCity === entryCity ||
      entry.aliases?.some((a) => normCity === a.toLowerCase()) ||
      normCity.startsWith(`${entryCity},`);

    if (!cityMatches) continue;
    if (normCountry && entry.country.toLowerCase() !== normCountry) {
      // Allow common US aliases (USA / US)
      const isUsMatch =
        entry.country === 'United States' &&
        (normCountry === 'usa' || normCountry === 'us' || normCountry === 'united states of america');
      const isUkMatch =
        entry.country === 'United Kingdom' &&
        (normCountry === 'uk' || normCountry === 'england' || normCountry === 'scotland');
      if (!isUsMatch && !isUkMatch) continue;
    }
    return entry;
  }
  return null;
}

export function matchCuratedLandmarkPhoto(
  placeName: string,
  city?: string,
  country?: string,
  excludedUrls?: Set<string>
): CuratedPlacePhoto | null {
  const normPlace = (placeName || '').trim().toLowerCase();
  const normCity = (city || '').trim().toLowerCase();
  if (!normPlace || !normCity) return null;

  const cityMatch = matchCuratedDestinationPhoto(city, country, excludedUrls);
  if (!cityMatch || !cityMatch.landmarkTerms?.length) return null;

  const matched = cityMatch.landmarkTerms.some((term) => normPlace.includes(term));
  return matched ? cityMatch : null;
}
