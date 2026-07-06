import './env.mjs';
import { cachedFetchJson } from './fetch-cache.mjs';
import { normalizeRedditPost } from './reddit.mjs';

/**
 * TikHub.io client — fallback provider for X (Twitter) and Reddit posts.
 *
 * Verified contract (https://api.tikhub.io/openapi.json, docs.tikhub.io):
 *   Auth: `Authorization: Bearer <TIKHUB_API_KEY>`; base https://api.tikhub.io; ~10 QPS.
 *   Envelope: { code, message, data, ... } — payload under `data`; code !== 200 is an error.
 *   X search:      GET /api/v1/twitter/web/fetch_search_timeline?keyword=&search_type=Latest&cursor=
 *   Reddit search:  GET /api/v1/reddit/app/fetch_dynamic_search?query=&search_type=post&sort=&time_range=&after=
 *   Reddit listing: GET /api/v1/reddit/app/fetch_subreddit_feed?subreddit_name=&sort=&after=
 *
 * IMPORTANT: TikHub does not document the inner `data` shape (it proxies the
 * platforms' internal GraphQL). The extractors below parse the known shapes
 * defensively and throw a clear "unrecognized shape" error otherwise — the
 * social chain records that as a provider failure and falls through, and the
 * fix is confined to this file once a live sample is captured.
 *
 * Pricing is pay-per-request (~$0.001), so calls run through the shared fetch
 * cache and a per-process request budget (TIKHUB_MAX_REQUESTS_PER_RUN, default 25).
 */

function tikHubBase() {
  return process.env.TIKHUB_BASE_URL || 'https://api.tikhub.io';
}

// Per-process request counter (CLI tools are one process per run).
let requestsUsed = 0;

/** Test hook / new-run hook: reset the request budget counter. */
export function resetTikHubBudget() {
  requestsUsed = 0;
}

/** Number of billable TikHub network requests made by this process. */
export function tikHubRequestsUsed() {
  return requestsUsed;
}

/** Max billable requests per process, from env (default 25). */
function maxRequestsPerRun() {
  const configured = Number(process.env.TIKHUB_MAX_REQUESTS_PER_RUN ?? 25);
  return Number.isFinite(configured) && configured > 0 ? configured : 25;
}

/** Budget-accounting fetch wrapper; only invoked on cache misses. */
function budgetedFetcher(baseFetcher) {
  return async (url, options) => {
    if (requestsUsed >= maxRequestsPerRun()) {
      throw new Error(`TikHub request budget exhausted (${maxRequestsPerRun()} per run; raise TIKHUB_MAX_REQUESTS_PER_RUN to override).`);
    }
    requestsUsed += 1;
    return baseFetcher(url, options);
  };
}

/** GET a TikHub endpoint, unwrap the response envelope, and return `data`. */
async function fetchTikHubData(pathname, params, { fetcher = fetch, cacheTtlMs, cacheDir } = {}) {
  if (!process.env.TIKHUB_API_KEY) throw new Error('TIKHUB_API_KEY is not set.');
  const url = new URL(pathname, tikHubBase());
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const { data: envelope } = await cachedFetchJson(url, {
    headers: { Authorization: `Bearer ${process.env.TIKHUB_API_KEY}` },
    fetcher: budgetedFetcher(fetcher),
    ...(cacheTtlMs !== undefined ? { ttlMs: cacheTtlMs } : {}),
    ...(cacheDir ? { dir: cacheDir } : {})
  });
  if (envelope?.code !== 200) {
    throw new Error(`TikHub error ${envelope?.code}: ${envelope?.message || 'no message'} (${pathname})`);
  }
  // Keys travel in headers, so recording the URL is safe.
  return { sourceUrl: url.toString(), data: envelope.data };
}

/** Parse the legacy Twitter date string to ISO, or null. */
function parseTwitterDate(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/**
 * Extract tweets from the X Web GraphQL SearchTimeline payload TikHub proxies.
 * Returns { tweets: [rawResult], nextCursor } or throws on unrecognized shape.
 */
export function extractTikHubXTimeline(data) {
  const instructions = data?.search_by_raw_query?.search_timeline?.timeline?.instructions;
  if (!Array.isArray(instructions)) {
    throw new Error(`TikHub X response shape unrecognized (expected search_by_raw_query.search_timeline.timeline.instructions): ${JSON.stringify(data).slice(0, 160)}`);
  }
  const tweets = [];
  let nextCursor = null;
  for (const instruction of instructions) {
    for (const entry of instruction?.entries || []) {
      const content = entry?.content;
      if (!content) continue;
      if (content.entryType === 'TimelineTimelineCursor' && content.cursorType === 'Bottom') {
        nextCursor = content.value || null;
        continue;
      }
      const result = content.itemContent?.tweet_results?.result;
      if (result?.legacy) tweets.push(result);
    }
  }
  return { tweets, nextCursor };
}

/** Normalize one GraphQL tweet result into the shared social item schema. */
export function normalizeTikHubXPost(result, query) {
  const legacy = result.legacy || {};
  const userLegacy = result.core?.user_results?.result?.legacy || {};
  const text = legacy.full_text || '';
  const screenName = userLegacy.screen_name || '';
  const views = Number(result.views?.count);
  return {
    id: `x-${result.rest_id}`,
    platform: 'X (Twitter)',
    subreddit: '',
    title: screenName ? `@${screenName}` : 'X post',
    text,
    summary: text.length > 300 ? `${text.slice(0, 300)}...` : text,
    author: screenName,
    authorFollowers: Number.isFinite(Number(userLegacy.followers_count)) ? Number(userLegacy.followers_count) : null,
    score: null,
    numComments: Number(legacy.reply_count ?? 0),
    likes: Number(legacy.favorite_count ?? 0),
    reposts: Number(legacy.retweet_count ?? 0),
    views: Number.isFinite(views) ? views : null,
    url: screenName && result.rest_id ? `https://x.com/${screenName}/status/${result.rest_id}` : '',
    publishedAt: parseTwitterDate(legacy.created_at),
    collectedVia: 'tikhub-x',
    dataQuality: 'full',
    query,
    tier: '3A'
  };
}

/**
 * Search X posts via TikHub's proxied SearchTimeline endpoint.
 *
 * @param {string} query Search keyword (cashtags pass through as text).
 * @param {object} options limit / fetcher / cacheTtlMs / cacheDir as elsewhere.
 * @returns {Promise<{sourceUrl: string, items: Array<object>}>}
 */
export async function fetchTikHubXPosts(query, { limit = 20, fetcher = fetch, cacheTtlMs, cacheDir } = {}) {
  const items = [];
  const maxPages = Math.max(1, Math.ceil(limit / 20));
  let cursor = '';
  let firstUrl = null;

  for (let page = 0; page < maxPages; page += 1) {
    const { sourceUrl, data } = await fetchTikHubData('/api/v1/twitter/web/fetch_search_timeline', {
      keyword: query,
      search_type: 'Latest',
      cursor
    }, { fetcher, cacheTtlMs, cacheDir });
    if (!firstUrl) firstUrl = sourceUrl;
    const { tweets, nextCursor } = extractTikHubXTimeline(data);
    items.push(...tweets.map((tweet) => normalizeTikHubXPost(tweet, query)));
    if (items.length >= limit || !nextCursor) break;
    cursor = nextCursor;
  }

  return { sourceUrl: firstUrl, items: items.slice(0, limit) };
}

/**
 * Extract Reddit posts from a TikHub Reddit payload.
 *
 * Handles the classic listing shape (`data.children[].data`) if TikHub
 * returns it; throws a clear error otherwise so the chain falls through.
 * (TikHub's Reddit endpoints proxy Reddit's mobile GraphQL and the exact
 * shape is undocumented — extend this extractor from a live sample.)
 */
export function extractTikHubRedditPosts(data) {
  if (Array.isArray(data?.data?.children)) {
    return data.data.children.map((child) => child.data).filter(Boolean);
  }
  if (Array.isArray(data?.children)) {
    return data.children.map((child) => child.data).filter(Boolean);
  }
  throw new Error(`TikHub Reddit response shape unrecognized (capture a live sample and extend extractTikHubRedditPosts): ${JSON.stringify(data).slice(0, 160)}`);
}

/**
 * Fetch Reddit posts via TikHub (search when `query` given, subreddit feed otherwise).
 *
 * @param {object} options
 * @param {string} [options.query] Search query (uses fetch_dynamic_search).
 * @param {string} [options.subreddit] Subreddit for feed mode (uses fetch_subreddit_feed).
 * @param {string} [options.listing] Feed sort for listing mode: hot | top | new.
 * @param {string} [options.time] Search time_range: hour | day | week | month | year | all.
 * @param {number} [options.limit] Max posts to return (TikHub pages are cursor-based; one page fetched).
 * @returns {Promise<{sourceUrl: string, items: Array<object>}>}
 */
export async function fetchTikHubRedditPosts({
  query,
  subreddit,
  listing = 'hot',
  time = 'week',
  limit = 25,
  fetcher = fetch,
  cacheTtlMs,
  cacheDir
} = {}) {
  let response;
  if (query) {
    response = await fetchTikHubData('/api/v1/reddit/app/fetch_dynamic_search', {
      query: subreddit ? `subreddit:${subreddit} ${query}` : query,
      search_type: 'post',
      sort: 'RELEVANCE',
      time_range: time
    }, { fetcher, cacheTtlMs, cacheDir });
  } else {
    if (!subreddit) throw new Error('TikHub Reddit feed requests require a subreddit when no query is given.');
    response = await fetchTikHubData('/api/v1/reddit/app/fetch_subreddit_feed', {
      subreddit_name: subreddit,
      sort: listing.toUpperCase()
    }, { fetcher, cacheTtlMs, cacheDir });
  }
  const posts = extractTikHubRedditPosts(response.data);
  return {
    sourceUrl: response.sourceUrl,
    items: posts.slice(0, limit).map((post) => normalizeRedditPost(post, { query: query || `r/${subreddit}`, collectedVia: 'tikhub-reddit' }))
  };
}
