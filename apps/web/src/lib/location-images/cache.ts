import { LocationImageQuery, ResolvedLocationImage } from './types';

const STORAGE_KEY = 'roamly_loc_img_v1';
const POSITIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const NEGATIVE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 350;

const memoryCache = new Map<string, ResolvedLocationImage>();
const inflightRequests = new Map<string, Promise<ResolvedLocationImage>>();
let storageHydrated = false;

export function buildImageCacheKey(query: LocationImageQuery): string {
  return [
    (query.name || '').trim().toLowerCase(),
    (query.city || '').trim().toLowerCase(),
    (query.country || '').trim().toLowerCase(),
    query.isDestinationLevel ? 'dest' : 'entity',
    query.allowDestinationContext ? 'ctx1' : 'ctx0',
  ].join('|');
}

function hydrateFromStorage(): void {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, ResolvedLocationImage>;
    const now = Date.now();
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value.cachedAt !== 'number') continue;
      const ttl = value.url ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
      if (now - value.cachedAt < ttl) {
        memoryCache.set(key, value);
      }
    }
  } catch {
    // Ignore storage read errors safely
  }
}

function persistToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryCache.entries());
    const trimmed =
      entries.length > MAX_CACHE_ENTRIES
        ? entries.slice(entries.length - MAX_CACHE_ENTRIES)
        : entries;
    const obj: Record<string, ResolvedLocationImage> = {};
    for (const [k, v] of trimmed) {
      obj[k] = v;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota/storage write failures safely
  }
}

export function getCachedLocationImage(
  query: LocationImageQuery,
  excludedUrls?: Set<string>
): ResolvedLocationImage | null {
  hydrateFromStorage();
  const key = buildImageCacheKey(query);
  const entry = memoryCache.get(key);
  if (!entry) return null;

  const ttl = entry.url ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
  if (Date.now() - entry.cachedAt >= ttl) {
    memoryCache.delete(key);
    return null;
  }

  if (entry.url && excludedUrls?.has(entry.url)) {
    return null;
  }
  return entry;
}

export function setCachedLocationImage(
  query: LocationImageQuery,
  value: ResolvedLocationImage
): void {
  hydrateFromStorage();
  const key = buildImageCacheKey(query);
  memoryCache.set(key, value);
  persistToStorage();
}

export async function withImageRequestDedup(
  dedupKey: string,
  fetcher: () => Promise<ResolvedLocationImage>
): Promise<ResolvedLocationImage> {
  const existing = inflightRequests.get(dedupKey);
  if (existing) return existing;

  const promise = fetcher().finally(() => {
    inflightRequests.delete(dedupKey);
  });
  inflightRequests.set(dedupKey, promise);
  return promise;
}
