import { describe, it, expect } from 'vitest';
import {
  isRejectedImageAsset,
  normalizePlaceQuery,
  scoreImageCandidate,
} from '../src/image-scoring';

describe('Location Image Candidate Scoring & Geographic Verification', () => {
  it('accepts exact famous landmark match with matching coordinates and city context', () => {
    const res = scoreImageCandidate(
      {
        name: 'Sensō-ji',
        city: 'Tokyo',
        country: 'Japan',
        latitude: 35.7148,
        longitude: 139.7967,
      },
      {
        title: 'Sensō-ji',
        description: 'Ancient Buddhist temple located in Asakusa, Tokyo, Japan',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Senso-ji_01.jpg/800px-Senso-ji_01.jpg',
        width: 800,
        height: 533,
        latitude: 35.7147,
        longitude: 139.7966,
      }
    );

    expect(res.accepted).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(0.85);
    expect(res.distanceKm).toBeLessThan(1);
  });

  it('rejects identical place names from the wrong city/country (Central Park collision)', () => {
    const res = scoreImageCandidate(
      {
        name: 'Central Park',
        city: 'Burnaby',
        country: 'Canada',
        latitude: 49.2281,
        longitude: -123.0155,
      },
      {
        title: 'Central Park',
        description: 'Urban park in Manhattan, New York City, United States',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/f/f1/Global_Citizen_Festival_Central_Park_New_York_City_from_NYonAir_%2815351915006%29.jpg',
        width: 1000,
        height: 667,
        latitude: 40.7826,
        longitude: -73.9656,
      }
    );

    expect(res.accepted).toBe(false);
  });

  it('rejects same-country landmark in a different city (>35km distance)', () => {
    const res = scoreImageCandidate(
      {
        name: 'Kinkaku-ji Temple',
        city: 'Kyoto',
        country: 'Japan',
        latitude: 35.0394,
        longitude: 135.7292,
      },
      {
        title: 'Meiji Jingu Temple',
        description: 'Shinto shrine in Shibuya, Tokyo, Japan',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/03/Meiji_Shrine_Tokyo.jpg',
        width: 800,
        height: 600,
        latitude: 35.6764,
        longitude: 139.6993,
      }
    );

    expect(res.accepted).toBe(false);
  });

  it('handles accented and non-English place names cleanly', () => {
    const res = scoreImageCandidate(
      {
        name: 'Sagrada Família',
        city: 'Barcelona',
        country: 'Spain',
        latitude: 41.4036,
        longitude: 2.1744,
      },
      {
        title: 'Sagrada Familia',
        description: 'Minor basilica in Eixample, Barcelona, Catalonia, Spain',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/e/e1/Sagrada_Familia_Barcelona.jpg',
        width: 900,
        height: 650,
        latitude: 41.4036,
        longitude: 2.1744,
      }
    );

    expect(res.accepted).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(0.85);
  });

  it('flags synthetic generic planner activities so unrelated photos are never fetched', () => {
    const q1 = normalizePlaceQuery('Relaxed Café & Rest Break in Shanghai', 'Shanghai', 'China');
    expect(q1.isGenericSyntheticStop).toBe(true);

    const q2 = normalizePlaceQuery('Local Culinary & Dining Stop in Rome', 'Rome', 'Italy');
    expect(q2.isGenericSyntheticStop).toBe(true);

    const q3 = normalizePlaceQuery('Visit Fushimi Inari Taisha', 'Kyoto', 'Japan');
    expect(q3.isGenericSyntheticStop).toBe(false);
    expect(q3.cleanName).toBe('Fushimi Inari Taisha');
  });

  it('rejects maps, flags, SVGs, coat of arms, and low-res thumbnails', () => {
    expect(isRejectedImageAsset('https://upload.wikimedia.org/wikipedia/commons/9/9e/Flag_of_Japan.svg')).toBe(true);
    expect(isRejectedImageAsset('Kyoto locator_map of Kansai.png')).toBe(true);

    const lowRes = scoreImageCandidate(
      {
        name: 'Colosseum',
        city: 'Rome',
        country: 'Italy',
        latitude: 41.8902,
        longitude: 12.4922,
      },
      {
        title: 'Colosseum',
        description: 'Amphitheatre in Rome, Italy',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/5/53/Colosseum_in_Rome.jpg',
        width: 180,
        height: 120,
        latitude: 41.8902,
        longitude: 12.4922,
      }
    );
    expect(lowRes.accepted).toBe(false);
    expect(lowRes.reason).toMatch(/resolution/i);
  });
});
