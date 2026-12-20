import './env.mjs';
import { fetchRedditOauthPosts, fetchRedditPublicPosts, normalizeRedditPost } from './reddit.mjs';
import { fetchTikHubRedditPosts, fetchTikHubXPosts } from './tikhub.mjs';
import { fetchTwitterApiPosts } from './twitterapi.mjs';

/**
 * Social provider chains for X (Twitter) and Reddit.
 *
 * Mirrors the market.mjs provider-chain idiom: try each configured provider in
 * order, record `failures` (attempted but errored) and `skippedSources`
 * (not configured), and never throw — an empty result with recorded skips is
 * the worst case, so the collection pipeline keeps running without keys.
 *
 * Normalized item schema (superset of the original social lead shape):
 *   { id, platform, subreddit, title, text, summary, author, score,
 *     numComments, likes, reposts, views, url, publishedAt, collectedVia,
 *     dataQuality: 'full' | 'index-only', query, tier: '3A' }
 *
 * `dataQuality: 'index-only'` marks items from search indexes (Google CSE)
 * that have no engagement metrics or timestamps — the agent must not treat
 * those fields as observed data. Nothing is fabricated anymore.
 *
 * Chains (order = quality first, legacy last):
 *   X:      twitterapi.io -> TikHub -> Google CSE (index-only)
 *   Reddit: official OAuth API -> TikHub -> legacy public .json (deprecated)
 */

/** Failure record shape shared with tools/lib/market.mjs. */
function providerFailure(source, attemptedMethod, error, fallback) {
  return {
    source,
    attemptedMethod,
    error: error.message,
    impact: `${source} did not provide social posts for this run.`,
    fallback,
    severity: 'warning'
  };
}

/** Skip record shape shared with tools/lib/market.mjs. */
function providerSkipped(source, attemptedMethod, reason, fallback) {
  return {
    source,
    attemptedMethod,
    reason,
    impact: `${source} social collection was skipped.`,
    fallback: fallback || 'Use the next configured social data provider.'
  };
}

/**
 * Normalize a Google CSE result into the shared social item schema.
 * CSE returns search-index metadata only (title/link/snippet), so engagement
 * and timestamps are explicitly null and dataQuality is 'index-only'.
 */
function normalizeCseResult(item, index, query) {
  return {
    id: `x-cse-${index}-${item.link}`,
    platform: 'X (Twitter)',
    subreddit: '',
    title: item.title || 'X post',
    text: item.snippet || '',
    summary: item.snippet || '',
    author: '',
    score: null,
    numComments: null,
    likes: null,
    reposts: null,
    views: null,
    url: item.link,
    publishedAt: null,
    collectedVia: 'google-cse',
    dataQuality: 'index-only',
    query,
    tier: '3A'
  };
}

/** Google CSE search scoped to x.com — free-tier fallback when no paid X provider is configured. */
async function fetchCseXResults(query, { limit = 10, fetcher = fetch } = {}) {
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', process.env.GOOGLE_API_KEY);
  url.searchParams.set('cx', process.env.GOOGLE_CSE_ID);
  url.searchParams.set('q', `site:x.com "${query}"`);
  url.searchParams.set('num', String(Math.min(limit, 10)));
  const response = await fetcher(url.toString(), {});
  if (!response.ok) throw new Error(`Google CSE API responded with status ${response.status}`);
  const data = await response.json();
  const sourceUrl = 'https://www.googleapis.com/customsearch/v1';
  return { sourceUrl, items: (data.items || []).map((item, index) => normalizeCseResult(item, index, query)) };
}

/**
 * Fetch X (Twitter) posts through the provider chain.
 *
 * @param {string} query Search query (cashtag, ticker, or phrase).
 * @param {object} options
 * @param {number} [options.limit] Target number of posts.
 * @param {number} [options.sinceTime] Unix seconds lower bound (twitterapi.io only).
 * @param {number} [options.untilTime] Unix seconds upper bound (twitterapi.io only).
 * @param {Function} [options.fetcher] Injectable fetch for offline tests.
 * @returns {Promise<{provider: string|null, sourceUrl: string|null, items: Array, failures: Array, skippedSources: Array}>}
 */
export async function fetchXPostsWithSource(query, { limit = 20, sinceTime, untilTime, fetcher = fetch } = {}) {
  const failures = [];
  const skippedSources = [];

  if (process.env.TWITTERAPI_IO_KEY || process.env.X_SEARCH_KEY || process.env.X_SEARCH_ORIGIN) {
    try {
      const { sourceUrl, items } = await fetchTwitterApiPosts(query, { limit, sinceTime, untilTime, fetcher });
      return { provider: 'twitterapi', sourceUrl, items, failures, skippedSources };
    } catch (error) {
      failures.push(providerFailure('X advanced search', 'advanced tweet search', error, 'Use TikHub X search or Google CSE fallback.'));
    }
  } else {
    skippedSources.push(providerSkipped(
      'twitterapi.io',
      'advanced tweet search',
      'TWITTERAPI_IO_KEY is not set.',
      'Set X_SEARCH_ORIGIN and X_SEARCH_KEY for compatible advanced search.'
    ));
  }

  if (process.env.TIKHUB_API_KEY) {
    try {
      const { sourceUrl, items } = await fetchTikHubXPosts(query, { limit, fetcher });
      return { provider: 'tikhub-x', sourceUrl, items, failures, skippedSources };
    } catch (error) {
      failures.push(providerFailure('TikHub X API', 'X search posts', error, 'Use Google CSE fallback.'));
    }
  } else {
    skippedSources.push(providerSkipped(
      'TikHub X API',
      'X search posts',
      'TIKHUB_API_KEY is not set.',
      'Add TIKHUB_API_KEY to .env as a fallback X post provider.'
    ));
  }

  if (process.env.GOOGLE_API_KEY && process.env.GOOGLE_CSE_ID) {
    try {
      const { sourceUrl, items } = await fetchCseXResults(query, { limit, fetcher });
      return { provider: 'google-cse', sourceUrl, items, failures, skippedSources };
    } catch (error) {
      failures.push(providerFailure('Google CSE (x.com)', 'Custom Search API', error, 'No further X providers configured.'));
    }
  } else {
    skippedSources.push(providerSkipped(
      'Google CSE (x.com)',
      'Custom Search API',
      'GOOGLE_API_KEY or GOOGLE_CSE_ID is not configured in .env',
      'Add GOOGLE_API_KEY and GOOGLE_CSE_ID to .env to enable index-only X leads.'
    ));
  }

  return { provider: null, sourceUrl: null, items: [], failures, skippedSources };
}

/**
 * Fetch Reddit posts through the provider chain.
 *
 * @param {string} query Search query; empty string requests a subreddit listing instead.
 * @param {object} options
 * @param {string} [options.subreddit] Restrict to one subreddit (required for listing mode).
 * @param {string} [options.listing] Listing type when no query: hot | top | new.
 * @param {string} [options.sort] Search sort: relevance | hot | top | new.
 * @param {string} [options.time] Search/top window: hour | day | week | month | year | all.
 * @param {number} [options.limit] Max posts to return.
 * @param {Function} [options.fetcher] Injectable fetch for offline tests.
 * @returns {Promise<{provider: string|null, sourceUrl: string|null, items: Array, failures: Array, skippedSources: Array}>}
 */
export async function fetchRedditPostsWithSource(query, {
  subreddit,
  listing = 'hot',
  sort = 'relevance',
  time = 'week',
  limit = 15,
  fetcher = fetch
} = {}) {
  const failures = [];
  const skippedSources = [];
  const request = { query, subreddit, listing, sort, time, limit, fetcher };

  if (process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET) {
    try {
      const { sourceUrl, posts } = await fetchRedditOauthPosts(request);
      return {
        provider: 'reddit-oauth',
        sourceUrl,
        items: posts.map((post) => normalizeRedditPost(post, { query, collectedVia: 'reddit-oauth' })),
        failures,
        skippedSources
      };
    } catch (error) {
      failures.push(providerFailure('Reddit OAuth API', 'oauth.reddit.com search/listing', error, 'Use TikHub Reddit endpoints or the legacy public JSON endpoint.'));
    }
  } else {
    skippedSources.push(providerSkipped(
      'Reddit OAuth API',
      'oauth.reddit.com search/listing',
      'REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET are not set.',
      'Create a script app at reddit.com/prefs/apps and add the credentials to .env (the unauthenticated endpoint is deprecated).'
    ));
  }

  if (process.env.TIKHUB_API_KEY) {
    try {
      const { sourceUrl, items } = await fetchTikHubRedditPosts({ query, subreddit, listing, time, limit, fetcher });
      return { provider: 'tikhub-reddit', sourceUrl, items, failures, skippedSources };
    } catch (error) {
      failures.push(providerFailure('TikHub Reddit API', 'Reddit search/listing', error, 'Use the legacy public JSON endpoint.'));
    }
  } else {
    skippedSources.push(providerSkipped(
      'TikHub Reddit API',
      'Reddit search/listing',
      'TIKHUB_API_KEY is not set.',
      'Add TIKHUB_API_KEY to .env as a fallback Reddit provider.'
    ));
  }

  // Legacy last-ditch path: Reddit deprecated unauthenticated .json endpoints
  // (~May 2026); this may 403/429 but keeps keyless setups degrading softly.
  try {
    const { sourceUrl, posts } = await fetchRedditPublicPosts(request);
    return {
      provider: 'reddit-public-json',
      sourceUrl,
      items: posts.map((post) => normalizeRedditPost(post, { query, collectedVia: 'reddit-public-json' })),
      failures,
      skippedSources
    };
  } catch (error) {
    failures.push(providerFailure('Reddit public JSON', 'legacy unauthenticated .json endpoint (deprecated)', error, 'Configure REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET.'));
  }

  return { provider: null, sourceUrl: null, items: [], failures, skippedSources };
}

/**
 * De-duplicate social items by URL, keeping the first occurrence.
 * Items without a URL are always kept (nothing to collide on).
 */
export function dedupeByUrl(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item.url) return true;
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

/** Render one item's engagement metrics; index-only items are labeled, never faked. */
function engagementCell(item) {
  if (item.dataQuality === 'index-only') return 'n/a (index-only)';
  const parts = [];
  if (Number.isFinite(item.score) && item.platform === 'Reddit') parts.push(`Score ${item.score}`);
  if (Number.isFinite(item.likes) && item.platform !== 'Reddit') parts.push(`${item.likes} likes`);
  if (Number.isFinite(item.reposts) && item.reposts > 0) parts.push(`${item.reposts} reposts`);
  if (Number.isFinite(item.numComments)) parts.push(`${item.numComments} comments`);
  if (Number.isFinite(item.views) && item.views > 0) parts.push(`${item.views} views`);
  return parts.join(' · ') || 'n/a';
}

/** Escape table-breaking characters in markdown cells. */
function mdCell(value) {
  return String(value ?? '').replaceAll('|', '-').replaceAll('\n', ' ');
}

/**
 * Render collected social items into the processed markdown digest.
 *
 * @param {object} input
 * @param {string} input.ticker Ticker symbol.
 * @param {string} input.company Company name from profile.json.
 * @param {string} input.date ISO run date.
 * @param {Array} input.items Normalized social items (see schema above).
 * @param {Array} input.failures Provider failure records.
 * @param {Array} input.skippedSources Provider skip records.
 * @returns {string} Markdown document.
 */
export function renderSocialLeadsMarkdown({ ticker, company, date, items = [], failures = [], skippedSources = [] }) {
  const md = [
    `# Social Media & Community Leads - ${ticker} - ${date}`,
    `*Company*: ${company}`,
    '',
    '> Tier 3A lead-only sources: use for edge hypotheses and watch items, never as decision-grade evidence on their own.',
    '',
    '## Community Leads Summary',
    '',
    '| Platform | Source / Subreddit | Title / Snippet | Author | Engagement | Published | Quality | Link |',
    '|---|---|---|---|---|---|---|---|'
  ];

  for (const item of items) {
    const desc = item.summary ? `**${item.title}** - ${item.summary}` : item.title;
    const cells = [
      mdCell(item.platform),
      mdCell(item.subreddit || item.collectedVia),
      mdCell(desc),
      mdCell(item.author || 'n/a'),
      mdCell(engagementCell(item)),
      mdCell(item.publishedAt ? item.publishedAt.slice(0, 10) : 'n/a'),
      mdCell(item.collectedVia ? `${item.dataQuality} (${item.collectedVia})` : item.dataQuality),
      `[Link](${item.url})`
    ];
    md.push(`| ${cells.join(' | ')} |`);
  }

  if (!items.length) md.push('| _none collected_ | | | | | | | |');

  if (failures.length) {
    md.push('', '## Collection failures', '', ...failures.map((f) => `- ${f.source}: ${f.error}`));
  }
  if (skippedSources.length) {
    md.push('', '## Skipped sources', '', ...skippedSources.map((s) => `- ${s.source}: ${s.reason}`));
  }

  return md.join('\n');
}

/**
 * Legacy wrapper: fetch Reddit leads as a bare item array.
 * @deprecated Prefer fetchRedditPostsWithSource for provider/skip visibility.
 */
export async function fetchRedditLeads(query, limit = 15) {
  return (await fetchRedditPostsWithSource(query, { limit })).items;
}

/**
 * Legacy wrapper: fetch X leads as a bare item array.
 * @deprecated Prefer fetchXPostsWithSource for provider/skip visibility.
 */
export async function fetchTwitterLeads(query, limit = 10) {
  return (await fetchXPostsWithSource(query, { limit })).items;
}
