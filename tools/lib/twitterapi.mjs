import './env.mjs';
import { cachedFetchJson } from './fetch-cache.mjs';

/**
 * twitterapi.io client — primary paid provider for X (Twitter) posts.
 *
 * Contract (verified against https://docs.twitterapi.io/api-reference/openapi.json):
 *   GET https://api.twitterapi.io/twitter/tweet/advanced_search
 *     ?query=<X advanced search syntax>&queryType=Latest&cursor=<opaque>
 *   Header: x-api-key: <TWITTERAPI_IO_KEY>
 *   200 -> { tweets: [Tweet], has_next_page: bool, next_cursor: string }
 *   Tweet: { id, url, text, createdAt ("Tue Dec 10 07:00:30 +0000 2024"),
 *            likeCount, retweetCount, replyCount, quoteCount, viewCount,
 *            author: { userName, name, followers, ... } }
 *   Errors: non-200 with { error, message }. ~20 tweets per page.
 *
 * Search is metered by the configured service. Calls run through the
 * shared fetch cache and a per-process request budget
 * (TWITTERAPI_MAX_REQUESTS_PER_RUN, default 25).
 */

function searchConfig() {
  const origin = process.env.X_SEARCH_ORIGIN?.trim();
  const key = process.env.X_SEARCH_KEY?.trim();
  if (!origin && !key) {
    if (!process.env.TWITTERAPI_IO_KEY) throw new Error('TWITTERAPI_IO_KEY is not set.');
    return { base: 'https://api.twitterapi.io', key: process.env.TWITTERAPI_IO_KEY };
  }
  if (!origin || !key) throw new Error('Configure X_SEARCH_ORIGIN and X_SEARCH_KEY together.');
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.href !== base.origin + '/') {
    throw new Error('X_SEARCH_ORIGIN must be an HTTPS origin.');
  }
  return { base: base.origin, key };
}

// Per-process request counter (CLI tools are one process per run).
let requestsUsed = 0;

/** Test hook / new-run hook: reset the request budget counter. */
export function resetTwitterApiBudget() {
  requestsUsed = 0;
}

/** Number of billable twitterapi.io network requests made by this process. */
export function twitterApiRequestsUsed() {
  return requestsUsed;
}

/** Max billable requests per process, from env (default 25). */
function maxRequestsPerRun() {
  const configured = Number(process.env.TWITTERAPI_MAX_REQUESTS_PER_RUN ?? 25);
  return Number.isFinite(configured) && configured > 0 ? configured : 25;
}

/**
 * Wrap a fetch implementation with budget accounting. The wrapper only runs
 * on cache misses (cachedFetchJson invokes the fetcher lazily), so cache hits
 * never consume budget.
 */
function budgetedFetcher(baseFetcher) {
  return async (url, options) => {
    if (requestsUsed >= maxRequestsPerRun()) {
      throw new Error(`twitterapi.io request budget exhausted (${maxRequestsPerRun()} per run; raise TWITTERAPI_MAX_REQUESTS_PER_RUN to override).`);
    }
    requestsUsed += 1;
    return baseFetcher(url, { ...options, redirect: 'error' });
  };
}

/** Parse the legacy Twitter date string ("Tue Dec 10 07:00:30 +0000 2024") to ISO, or null. */
function parseTwitterDate(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/**
 * Normalize one twitterapi.io Tweet into the shared social item schema.
 *
 * @param {object} tweet Raw tweet from the `tweets` array.
 * @param {string} query The search query, recorded for provenance.
 * @returns {object} Normalized social item (dataQuality 'full').
 */
export function normalizeTwitterApiPost(tweet, query) {
  const author = tweet.author || {};
  const text = tweet.text || '';
  return {
    id: `x-${tweet.id}`,
    platform: 'X (Twitter)',
    subreddit: '',
    title: author.userName ? `@${author.userName}` : 'X post',
    text,
    summary: text.length > 300 ? `${text.slice(0, 300)}...` : text,
    author: author.userName || '',
    authorFollowers: Number.isFinite(Number(author.followers)) ? Number(author.followers) : null,
    score: null,
    numComments: Number(tweet.replyCount ?? 0),
    likes: Number(tweet.likeCount ?? 0),
    reposts: Number(tweet.retweetCount ?? 0),
    views: Number(tweet.viewCount ?? 0),
    url: tweet.url || (author.userName && tweet.id ? `https://x.com/${author.userName}/status/${tweet.id}` : ''),
    publishedAt: parseTwitterDate(tweet.createdAt),
    collectedVia: 'twitterapi',
    dataQuality: 'full',
    query,
    tier: '3A'
  };
}

/**
 * Search X posts via twitterapi.io advanced search, following cursors until
 * `limit` posts are collected or pages run out.
 *
 * @param {string} query X advanced-search query (cashtags and operators pass through).
 * @param {object} options
 * @param {number} [options.limit] Target number of posts (pages hold ~20).
 * @param {number} [options.sinceTime] Unix-seconds lower bound (appended as since_time:).
 * @param {number} [options.untilTime] Unix-seconds upper bound (appended as until_time:).
 * @param {Function} [options.fetcher] Injectable fetch for offline tests.
 * @param {number} [options.cacheTtlMs] Cache TTL override (tests pass 0 to disable).
 * @param {string} [options.cacheDir] Cache directory override.
 * @returns {Promise<{sourceUrl: string, items: Array<object>}>}
 * @throws {Error} On missing key, non-200 response, malformed body, or exhausted budget.
 */
export async function fetchTwitterApiPosts(query, {
  limit = 20,
  sinceTime,
  untilTime,
  fetcher = fetch,
  cacheTtlMs,
  cacheDir
} = {}) {
  const { base, key } = searchConfig();

  // Time bounds ride inside the query string per the twitterapi.io contract
  // (since:/until: date forms are explicitly unsupported; unix forms are).
  let fullQuery = query;
  if (Number.isFinite(sinceTime)) fullQuery += ` since_time:${sinceTime}`;
  if (Number.isFinite(untilTime)) fullQuery += ` until_time:${untilTime}`;

  const items = [];
  const maxPages = Math.max(1, Math.ceil(limit / 20));
  const guardedFetcher = budgetedFetcher(fetcher);
  const seen = new Set();
  let cursor = '';
  let firstUrl = null;

  for (let page = 0; page < maxPages; page += 1) {
    const url = new URL('/twitter/tweet/advanced_search', base);
    url.searchParams.set('query', fullQuery);
    url.searchParams.set('queryType', 'Latest');
    url.searchParams.set('cursor', cursor);
    if (!firstUrl) firstUrl = url.toString(); // Key travels in a header, so URLs are safe to record.

    const { data } = await cachedFetchJson(url, {
      headers: { 'x-api-key': key },
      fetcher: guardedFetcher,
      ...(cacheTtlMs !== undefined ? { ttlMs: cacheTtlMs } : {}),
      ...(cacheDir ? { dir: cacheDir } : {})
    });
    if (data?.status === 'error' || !Array.isArray(data?.tweets)) {
      throw new Error('Invalid advanced search response.');
    }
    items.push(...data.tweets.map((tweet) => normalizeTwitterApiPost(tweet, query)));
    if (items.length >= limit || !data.has_next_page || !data.next_cursor || seen.has(data.next_cursor)) break;
    seen.add(data.next_cursor);
    cursor = data.next_cursor;
  }

  return { sourceUrl: firstUrl, items: items.slice(0, limit) };
}
