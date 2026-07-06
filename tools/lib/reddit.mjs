import './env.mjs';

/**
 * Reddit Data API client (OAuth2 client-credentials) plus the legacy public
 * JSON fallback.
 *
 * Reddit deprecated unauthenticated `*.json` endpoints around May 2026, so the
 * OAuth path is the primary free provider. Register a "script" app at
 * https://www.reddit.com/prefs/apps to obtain REDDIT_CLIENT_ID /
 * REDDIT_CLIENT_SECRET. The free tier allows ~100 queries/minute per client
 * id; this framework's volume is far below that.
 */

const REDDIT_TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';
const REDDIT_OAUTH_BASE = 'https://oauth.reddit.com';
const REDDIT_PUBLIC_BASE = 'https://www.reddit.com';

// Reddit requires a specific, descriptive User-Agent, otherwise it returns 429/403.
function redditUserAgent() {
  return process.env.SEC_USER_AGENT || 'stock-analysis-framework/1.0 (contact@example.com)';
}

// Access token cached for the process lifetime (tokens last ~24h; runs last minutes).
let cachedToken = null;

/** Test hook: clear the process-level token cache. */
export function resetRedditTokenCache() {
  cachedToken = null;
}

/**
 * Get (and cache) an app-only OAuth access token via client_credentials.
 *
 * @param {{fetcher?: Function}} options Injectable fetch implementation for offline tests.
 * @returns {Promise<string>} Bearer token for oauth.reddit.com requests.
 * @throws {Error} When credentials are missing or the token request fails.
 */
export async function getRedditAccessToken({ fetcher = fetch } = {}) {
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET are not set.');
  }
  // Refresh one minute early to avoid using a token at the edge of expiry.
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) return cachedToken.token;

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await fetcher(REDDIT_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': redditUserAgent()
    },
    body: 'grant_type=client_credentials'
  });
  if (!response.ok) throw new Error(`Reddit token request failed: ${response.status}`);
  const data = await response.json();
  if (!data.access_token) throw new Error('Reddit token response missing access_token.');
  cachedToken = {
    token: data.access_token,
    expiresAtMs: Date.now() + Number(data.expires_in || 3600) * 1000
  };
  return cachedToken.token;
}

/**
 * Build the search or listing path shared by the OAuth and public endpoints.
 *
 * Two modes:
 * - query present  -> subreddit-restricted or site-wide search, newest-relevant first.
 * - query absent   -> subreddit listing (hot/top/new), used by discovery scans.
 *
 * @returns {{pathname: string, params: URLSearchParams}}
 */
function buildRedditRequest({ query, subreddit, listing = 'hot', sort = 'relevance', time = 'week', limit = 25 }) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('raw_json', '1');
  if (query) {
    params.set('q', query);
    params.set('sort', sort);
    params.set('t', time);
    if (subreddit) {
      params.set('restrict_sr', '1');
      return { pathname: `/r/${subreddit}/search`, params };
    }
    return { pathname: '/search', params };
  }
  if (!subreddit) throw new Error('Reddit listing requests require a subreddit when no query is given.');
  if (listing === 'top') params.set('t', time);
  return { pathname: `/r/${subreddit}/${listing}`, params };
}

/** Extract the raw post objects from a Reddit listing response. */
function listingChildren(data) {
  if (!data?.data?.children) return [];
  return data.data.children.map((child) => child.data).filter(Boolean);
}

/**
 * Fetch posts via the authenticated OAuth API (primary free provider).
 *
 * @param {object} options query/subreddit/listing/sort/time/limit plus injectable fetcher.
 * @returns {Promise<{sourceUrl: string, posts: Array<object>}>} Raw (un-normalized) post objects.
 */
export async function fetchRedditOauthPosts({ fetcher = fetch, ...request } = {}) {
  const token = await getRedditAccessToken({ fetcher });
  const { pathname, params } = buildRedditRequest(request);
  const url = `${REDDIT_OAUTH_BASE}${pathname}?${params.toString()}`;
  const response = await fetcher(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': redditUserAgent()
    }
  });
  if (!response.ok) throw new Error(`Reddit OAuth request failed: ${response.status} (${pathname})`);
  const data = await response.json();
  return { sourceUrl: url, posts: listingChildren(data) };
}

/**
 * Fetch posts via the legacy unauthenticated `.json` endpoint.
 *
 * Deprecated by Reddit (may return 403/429); kept only as a last-ditch
 * fallback so keyless setups degrade instead of hard-failing.
 */
export async function fetchRedditPublicPosts({ fetcher = fetch, ...request } = {}) {
  const { pathname, params } = buildRedditRequest(request);
  const url = `${REDDIT_PUBLIC_BASE}${pathname}.json?${params.toString()}`;
  const response = await fetcher(url, {
    headers: { 'User-Agent': redditUserAgent() }
  });
  if (!response.ok) throw new Error(`Reddit public JSON request failed: ${response.status} (${pathname})`);
  const data = await response.json();
  return { sourceUrl: url, posts: listingChildren(data) };
}

/**
 * Normalize a raw Reddit post into the shared social item schema.
 *
 * The same listing shape is returned by the OAuth API, the public endpoint,
 * and (after its own mapping) TikHub, so this is the single place Reddit
 * fields become framework fields.
 *
 * @param {object} raw Reddit post object (a listing child's `.data`).
 * @param {{query?: string, collectedVia?: string}} context Provenance recorded on the item.
 * @returns {object} Normalized social item (see social.mjs schema notes).
 */
export function normalizeRedditPost(raw, { query = '', collectedVia = 'reddit-oauth' } = {}) {
  const text = raw.selftext || '';
  const upvoteRatio = Number(raw.upvote_ratio);
  return {
    id: `reddit-${raw.id}`,
    platform: 'Reddit',
    subreddit: raw.subreddit_name_prefixed || (raw.subreddit ? `r/${raw.subreddit}` : ''),
    title: raw.title || '',
    text,
    summary: text ? text.slice(0, 300) + (text.length > 300 ? '...' : '') : '',
    author: raw.author || '',
    score: Number(raw.score ?? 0),
    numComments: Number(raw.num_comments ?? 0),
    likes: Number(raw.score ?? 0),
    reposts: 0,
    views: null,
    upvoteRatio: Number.isFinite(upvoteRatio) ? upvoteRatio : null,
    url: `https://reddit.com${raw.permalink}`,
    publishedAt: raw.created_utc ? new Date(raw.created_utc * 1000).toISOString() : null,
    collectedVia,
    dataQuality: 'full',
    query,
    tier: '3A'
  };
}
