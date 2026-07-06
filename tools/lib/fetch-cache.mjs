import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { repoRoot } from './fs-utils.mjs';

/**
 * Shared on-disk JSON cache for HTTP responses.
 *
 * Purpose: pay-per-request providers (TikHub, twitterapi.io) and slow-moving
 * feeds (FRED) should not be re-fetched on every run. Entries are stored as
 * one JSON file per key under `.cache/http/` (gitignored).
 *
 * TTL semantics: a ttl of 0 or less disables the cache entirely (no read, no
 * write) so `FETCH_CACHE_TTL_MINUTES=0` turns caching off globally.
 */

/** Resolve the cache directory: explicit option > FETCH_CACHE_DIR > repo default. */
function defaultCacheDir() {
  return process.env.FETCH_CACHE_DIR || path.join(repoRoot, '.cache', 'http');
}

/** Default TTL in milliseconds, from FETCH_CACHE_TTL_MINUTES (240 minutes when unset/invalid). */
export function defaultTtlMs() {
  const minutes = Number(process.env.FETCH_CACHE_TTL_MINUTES ?? 240);
  return Number.isFinite(minutes) ? minutes * 60_000 : 240 * 60_000;
}

/**
 * Deterministic cache key for a request.
 *
 * @param {string|URL} url Request URL (secrets should be excluded/redacted by the caller when possible).
 * @param {string} extra Optional discriminator (e.g. request body or auth identity) so equal URLs can cache separately.
 * @returns {string} 64-char hex sha256 digest.
 */
export function cacheKey(url, extra = '') {
  return createHash('sha256').update(`${String(url)}\n${extra}`).digest('hex');
}

/**
 * Read a cached entry if present and fresh.
 *
 * @param {string} key Cache key from cacheKey().
 * @param {number} ttlMs Freshness window in ms; <= 0 means "cache disabled" and always misses.
 * @param {{dir?: string}} options Optional cache directory override (used by tests).
 * @returns {Promise<{data: any, fetchedAt: string}|null>} The entry, or null on miss/expiry/corruption.
 */
export async function readCachedJson(key, ttlMs, { dir = defaultCacheDir() } = {}) {
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) return null;
  try {
    const entry = JSON.parse(await readFile(path.join(dir, `${key}.json`), 'utf8'));
    const ageMs = Date.now() - Date.parse(entry.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs > ttlMs) return null;
    return entry;
  } catch {
    // Missing file or corrupt JSON both count as a cache miss; never fail the caller.
    return null;
  }
}

/**
 * Write a cache entry (creates the cache directory on demand).
 *
 * @param {string} key Cache key from cacheKey().
 * @param {any} data JSON-serializable payload to store.
 * @param {{dir?: string}} options Optional cache directory override.
 * @returns {Promise<{data: any, fetchedAt: string}>} The stored entry.
 */
export async function writeCachedJson(key, data, { dir = defaultCacheDir() } = {}) {
  await mkdir(dir, { recursive: true });
  const entry = { fetchedAt: new Date().toISOString(), data };
  await writeFile(path.join(dir, `${key}.json`), `${JSON.stringify(entry)}\n`, 'utf8');
  return entry;
}

/**
 * Fetch JSON through the cache.
 *
 * @param {string|URL} url Request URL.
 * @param {object} options
 * @param {object} [options.headers] Request headers passed to the fetcher.
 * @param {number} [options.ttlMs] Freshness window; defaults from FETCH_CACHE_TTL_MINUTES.
 * @param {boolean} [options.bypass] Skip the cache read (still writes the fresh result).
 * @param {Function} [options.fetcher] Injectable fetch implementation (tests run offline with a stub).
 * @param {string} [options.dir] Cache directory override.
 * @param {string} [options.cacheKeyExtra] Extra key discriminator (e.g. redacted auth identity).
 * @returns {Promise<{data: any, fromCache: boolean, fetchedAt: string}>}
 * @throws {Error} When the network response is not ok (status included for debugging).
 */
export async function cachedFetchJson(url, {
  headers,
  ttlMs = defaultTtlMs(),
  bypass = false,
  fetcher = fetch,
  dir = defaultCacheDir(),
  cacheKeyExtra = ''
} = {}) {
  const key = cacheKey(url, cacheKeyExtra);
  if (!bypass) {
    const cached = await readCachedJson(key, ttlMs, { dir });
    if (cached) return { data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt };
  }
  const response = await fetcher(String(url), headers ? { headers } : {});
  if (!response.ok) throw new Error(`Request failed with status ${response.status} for ${String(url)}`);
  const data = await response.json();
  // ttl <= 0 disables writes too, so "cache off" leaves no files behind.
  const entry = ttlMs > 0 ? await writeCachedJson(key, data, { dir }) : { fetchedAt: new Date().toISOString(), data };
  return { data, fromCache: false, fetchedAt: entry.fetchedAt };
}
