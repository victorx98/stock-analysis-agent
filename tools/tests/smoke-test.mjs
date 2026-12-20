#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { collectionSteps, discoveryInitialSourceRows, discoverySteps, getTool, initialSourceRows } from '../lib/collection-tools.mjs';
import { extractTickerMentions, rankDiscoveryCandidates, renderDiscoveryScanMarkdown } from '../lib/discovery.mjs';
import { fetchFredSeries, filterMacroHeadlines, renderMacroContextMarkdown, summarizeFredSeries } from '../lib/macro.mjs';
import { upsertWatchlistEntry } from '../lib/watchlist.mjs';
import { summarizeCompanyInfo } from '../lib/company-info.mjs';
import { parseEnv } from '../lib/env.mjs';
import { cacheKey, cachedFetchJson, readCachedJson, writeCachedJson } from '../lib/fetch-cache.mjs';
import { computeTrendMetrics } from '../lib/market.mjs';
import { normalizeRedditPost } from '../lib/reddit.mjs';
import { createInitialDiscoveryRunMetadata, createInitialRunMetadata, initializeRunAudit, renderSourceInventory } from '../lib/run-audit.mjs';
import { summarizeRecentFilings } from '../lib/sec.mjs';
import { dedupeByUrl, fetchRedditPostsWithSource, fetchXPostsWithSource, renderSocialLeadsMarkdown } from '../lib/social.mjs';
import { fetchTikHubRedditPosts, fetchTikHubXPosts, resetTikHubBudget } from '../lib/tikhub.mjs';
import { fetchTwitterApiPosts, resetTwitterApiBudget, twitterApiRequestsUsed } from '../lib/twitterapi.mjs';

const prices = Array.from({ length: 260 }, (_, index) => ({
  date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
  close: 100 + index * 0.1,
  adjustedClose: 100 + index * 0.1,
  volume: 1000
}));
const metrics = computeTrendMetrics(prices);
assert.equal(metrics.trendLabel, 'uptrend');
assert.ok(metrics.sma20);
assert.ok(metrics.rsi14);

const filings = summarizeRecentFilings({ filings: { recent: { form: ['10-K'], filingDate: ['2026-01-01'], reportDate: ['2025-12-31'], accessionNumber: ['x'], primaryDocument: ['doc.htm'] } } });
assert.equal(filings[0].form, '10-K');

const runProfile = JSON.parse(readFileSync(new URL('../../config/run-profile.json', import.meta.url), 'utf8'));
assert.ok(runProfile.standardRunArtifacts.includes('valuation-analysis.md'));
assert.ok(runProfile.standardRunArtifacts.includes('leadership-analysis.md'));
assert.ok(runProfile.standardRunArtifacts.includes('insider-and-buybacks.md'));
assert.ok(runProfile.standardRunArtifacts.includes('thesis-review.md'));
assert.ok(runProfile.standardRunArtifacts.includes('edge-lab.md'));
assert.ok(runProfile.standardRunArtifacts.includes('social-analysis.md'));
assert.ok(runProfile.standardRunArtifacts.includes('macro-context.md'));
assert.ok(runProfile.conditionalRunArtifacts.includes('red-team.md'));
assert.equal(typeof runProfile.discoveryCadence, 'string');

const signalPolicy = JSON.parse(readFileSync(new URL('../../config/signal-policy.json', import.meta.url), 'utf8'));
assert.ok(signalPolicy.leadershipPolicy.requiredFields.includes('priorTrackRecord'));
assert.ok(signalPolicy.leadershipPolicy.requiredFields.includes('managementStyle'));
assert.ok(signalPolicy.leadershipPolicy.requiredFields.includes('currentCompanyGoal'));
assert.equal(signalPolicy.minimumEvidenceForDirectionalSignal.mustIncludeInsiderAndBuybackAssessment, true);
assert.equal(signalPolicy.minimumEvidenceForDirectionalSignal.mustIncludeEdgeAssessment, true);
assert.ok(signalPolicy.insiderAndBuybackPolicy.requiredFields.includes('managementTransactions'));
assert.ok(signalPolicy.insiderAndBuybackPolicy.requiredFields.includes('buybackProgram'));
assert.equal(signalPolicy.edgePolicy.required, true);
assert.ok(signalPolicy.edgePolicy.hypothesisStatuses.includes('verified_edge'));
assert.ok(signalPolicy.edgePolicy.hypothesisStatuses.includes('disproved'));
assert.ok(signalPolicy.edgePolicy.edgeStatusLabels.includes('unverified_leads'));
assert.ok(signalPolicy.edgePolicy.signalInfluenceLabels.includes('signal_driver'));

// --- Stage 2 policy layer: venturesome track, macro context, discovery policy ---
assert.deepEqual(signalPolicy.riskTracks, ['standard', 'venturesome']);
assert.equal(signalPolicy.venturesomePolicy.qualification.minEdgeStatus, 'partly_verified');
assert.equal(signalPolicy.venturesomePolicy.qualification.minAsymmetryRatio, 3.0);
assert.equal(signalPolicy.venturesomePolicy.qualification.directionMustRestOnVerifiedSubset, true);
assert.equal(signalPolicy.venturesomePolicy.qualification.mustNameMispricingMechanism, true);
assert.equal(signalPolicy.venturesomePolicy.qualification.mustPassRedTeam, true);
assert.deepEqual(signalPolicy.venturesomePolicy.constraints.allowedSignals, ['buy_watch', 'sell_watch', 'hold_neutral', 'insufficient_evidence']);
assert.equal(signalPolicy.venturesomePolicy.constraints.maxConfidence, 'medium');
assert.equal(signalPolicy.venturesomePolicy.constraints.killTriggersRequireDates, true);
assert.equal(signalPolicy.venturesomePolicy.constraints.firstKillCheckpointMaxDays, 90);
assert.equal(signalPolicy.venturesomePolicy.constraints.maxConcurrentVenturesome, 5);
assert.ok(signalPolicy.venturesomePolicy.redTeam.verdicts.includes('thesis_survives'));
assert.ok(signalPolicy.venturesomePolicy.redTeam.verdicts.includes('thesis_killed'));
assert.equal(signalPolicy.venturesomePolicy.redTeam.artifact, 'red-team.md');
assert.equal(signalPolicy.macroContextPolicy.staleAfterDays, 45);
assert.equal(signalPolicy.macroContextPolicy.exposureMaterialityPct, 15);
assert.ok(signalPolicy.macroContextPolicy.channelStates.includes('elevated'));
// The existing edge gates must remain verbatim — the venturesome track never weakens them.
assert.equal(signalPolicy.edgePolicy.gates.tier3AloneMaxInfluence, 'watch_item');

const discoveryPolicy = JSON.parse(readFileSync(new URL('../../config/discovery-policy.json', import.meta.url), 'utf8'));
assert.equal(discoveryPolicy.universeFloor.minMarketCapUsd, 100000000);
assert.equal(discoveryPolicy.universeFloor.minAvgDailyDollarVolumeUsd, 1000000);
assert.equal(discoveryPolicy.universeFloor.usListedOnly, true);
assert.equal(discoveryPolicy.substanceGate.minCheckableClaims, 2);
assert.equal(discoveryPolicy.substanceGate.minIndependentAuthors, 2);
assert.equal(discoveryPolicy.promotion.maxPerCycle, 3);
assert.equal(discoveryPolicy.promotion.minScore, 6);
assert.equal(discoveryPolicy.promotion.requiresMechanism, true);
assert.ok(discoveryPolicy.mispricingMechanisms.includes('forced_selling'));
assert.ok(discoveryPolicy.mispricingMechanisms.includes('coverage_neglect'));
assert.ok(discoveryPolicy.mispricingMechanisms.includes('information_latency'));
assert.equal(discoveryPolicy.maxConcurrentVenturesomeTickers, 5);
assert.equal(discoveryPolicy.pumpSuspectPattern.requiresNoTier12Event, true);

const rules10 = readFileSync(new URL('../../rules/10-discovery-and-venturesome-track.md', import.meta.url), 'utf8');
assert.ok(rules10.includes('## Venturesome qualification gates'));
assert.ok(rules10.includes('## Overlooked-fact hunting map'));
assert.ok(rules10.includes('## Prohibitions'));
assert.ok(rules10.includes('## Self-correction'));
assert.ok(rules10.includes('bound to its current best evidence, not to its origin'));

const rules11 = readFileSync(new URL('../../rules/11-macro-geo-context.md', import.meta.url), 'utf8');
assert.ok(rules11.includes('## Macro regime brief'));
assert.ok(rules11.includes('## Per-ticker application'));
assert.ok(rules11.includes('transmission channel'));

const redTeamSkill = readFileSync(new URL('../../.agents/skills/thesis-red-team/SKILL.md', import.meta.url), 'utf8');
assert.ok(redTeamSkill.includes('## Procedure'));
assert.ok(redTeamSkill.includes('thesis_survives'));
assert.ok(redTeamSkill.toLowerCase().includes('circular sourcing'));

assert.equal(getTool('fetch-sec').name, 'SEC filings collector');
assert.deepEqual(collectionSteps().map((tool) => tool.id), ['fetch-sec', 'fetch-company-info', 'fetch-news', 'fetch-social-leads', 'fetch-market', 'fetch-macro']);
assert.equal(getTool('fetch-company-info').name, 'Company info collector');
assert.ok(initialSourceRows('TEST', {}).some((source) => source.id === 'trusted-news'));
assert.ok(initialSourceRows('TEST', {}).some((source) => source.id === 'company-info'));
assert.ok(initialSourceRows('TEST', {}).some((source) => source.id === 'insider-transactions-buybacks'));
assert.ok(initialSourceRows('TEST', {}).some((source) => source.id === 'broad-lead-edge-sources'));

assert.deepEqual(parseEnv('FOO=bar\nQUOTED="baz qux"\nexport SKIP_COMMENT=value # comment\n'), {
  FOO: 'bar',
  QUOTED: 'baz qux',
  SKIP_COMMENT: 'value'
});

// --- fetch-cache: deterministic keys, round-trip, TTL expiry, injected fetcher ---
const cacheDir = mkdtempSync(path.join(tmpdir(), 'stock-fetch-cache-'));
try {
  const keyA = cacheKey('https://example.com/a?x=1');
  assert.equal(keyA, cacheKey('https://example.com/a?x=1'));
  assert.notEqual(keyA, cacheKey('https://example.com/a?x=2'));
  assert.notEqual(keyA, cacheKey('https://example.com/a?x=1', 'different-extra'));
  assert.match(keyA, /^[a-f0-9]{64}$/);

  await writeCachedJson(keyA, { hello: 'world' }, { dir: cacheDir });
  const cacheHit = await readCachedJson(keyA, 60_000, { dir: cacheDir });
  assert.deepEqual(cacheHit.data, { hello: 'world' });
  assert.ok(cacheHit.fetchedAt);
  assert.equal(await readCachedJson(keyA, -1, { dir: cacheDir }), null);
  assert.equal(await readCachedJson('0'.repeat(64), 60_000, { dir: cacheDir }), null);

  let cacheFetchCalls = 0;
  const countingFetcher = async () => {
    cacheFetchCalls += 1;
    return { ok: true, status: 200, json: async () => ({ n: cacheFetchCalls }) };
  };
  const firstFetch = await cachedFetchJson('https://example.com/cached', { ttlMs: 60_000, fetcher: countingFetcher, dir: cacheDir });
  assert.equal(firstFetch.data.n, 1);
  assert.equal(firstFetch.fromCache, false);
  const secondFetch = await cachedFetchJson('https://example.com/cached', { ttlMs: 60_000, fetcher: countingFetcher, dir: cacheDir });
  assert.equal(secondFetch.data.n, 1);
  assert.equal(secondFetch.fromCache, true);
  assert.equal(cacheFetchCalls, 1);
  const bypassedFetch = await cachedFetchJson('https://example.com/cached', { ttlMs: 0, fetcher: countingFetcher, dir: cacheDir });
  assert.equal(bypassedFetch.fromCache, false);
  assert.equal(cacheFetchCalls, 2);
} finally {
  rmSync(cacheDir, { recursive: true, force: true });
}

// --- reddit: normalizer maps real listing-child fields into the shared social item schema ---
const redditFixture = {
  id: 'abc123',
  subreddit: 'stocks',
  subreddit_name_prefixed: 'r/stocks',
  title: 'NVDA long thesis',
  author: 'value_hunter',
  score: 42,
  num_comments: 7,
  upvote_ratio: 0.93,
  permalink: '/r/stocks/comments/abc123/nvda_long_thesis/',
  created_utc: 1750000000,
  selftext: 'x'.repeat(400)
};
const normalizedReddit = normalizeRedditPost(redditFixture, { query: 'NVDA', collectedVia: 'reddit-oauth' });
assert.equal(normalizedReddit.id, 'reddit-abc123');
assert.equal(normalizedReddit.platform, 'Reddit');
assert.equal(normalizedReddit.subreddit, 'r/stocks');
assert.equal(normalizedReddit.author, 'value_hunter');
assert.equal(normalizedReddit.score, 42);
assert.equal(normalizedReddit.numComments, 7);
assert.equal(normalizedReddit.url, 'https://reddit.com/r/stocks/comments/abc123/nvda_long_thesis/');
assert.equal(normalizedReddit.publishedAt, new Date(1750000000 * 1000).toISOString());
assert.equal(normalizedReddit.text, 'x'.repeat(400));
assert.equal(normalizedReddit.summary.length, 303);
assert.equal(normalizedReddit.collectedVia, 'reddit-oauth');
assert.equal(normalizedReddit.dataQuality, 'full');
assert.equal(normalizedReddit.query, 'NVDA');
assert.equal(normalizedReddit.tier, '3A');

// --- social chains: deterministic keyless degradation + injected-fetcher provider paths ---
const savedSocialEnv = {};
for (const key of ['X_SEARCH_ORIGIN', 'X_SEARCH_KEY', 'TWITTERAPI_IO_KEY', 'TIKHUB_API_KEY', 'REDDIT_CLIENT_ID', 'REDDIT_CLIENT_SECRET', 'GOOGLE_API_KEY', 'GOOGLE_CSE_ID']) {
  savedSocialEnv[key] = process.env[key];
  delete process.env[key];
}
try {
  // Keyless X chain performs no network calls: all three providers are skipped.
  const keylessX = await fetchXPostsWithSource('NVDA');
  assert.deepEqual(keylessX.items, []);
  assert.equal(keylessX.provider, null);
  assert.equal(keylessX.skippedSources.length, 3);
  assert.ok(keylessX.skippedSources.every((skip) => skip.source && skip.reason && skip.fallback));

  // Keyless Reddit chain falls through to the legacy public JSON endpoint (injected fetcher keeps this offline).
  const legacyFetcher = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ data: { children: [{ data: redditFixture }] } })
  });
  const legacyReddit = await fetchRedditPostsWithSource('NVDA', { fetcher: legacyFetcher });
  assert.equal(legacyReddit.provider, 'reddit-public-json');
  assert.equal(legacyReddit.items.length, 1);
  assert.equal(legacyReddit.items[0].collectedVia, 'reddit-public-json');
  assert.equal(legacyReddit.skippedSources.length, 2);

  // With OAuth credentials the chain uses the token endpoint then the oauth.reddit.com listing.
  process.env.REDDIT_CLIENT_ID = 'test-client';
  process.env.REDDIT_CLIENT_SECRET = 'test-secret';
  const oauthUrls = [];
  const oauthFetcher = async (url, options = {}) => {
    oauthUrls.push(String(url));
    if (String(url).includes('/api/v1/access_token')) {
      assert.ok(String(options.headers.Authorization).startsWith('Basic '));
      return { ok: true, status: 200, json: async () => ({ access_token: 'test-token', expires_in: 86400 }) };
    }
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    return { ok: true, status: 200, json: async () => ({ data: { children: [{ data: redditFixture }] } }) };
  };
  const oauthReddit = await fetchRedditPostsWithSource('NVDA', { fetcher: oauthFetcher });
  assert.equal(oauthReddit.provider, 'reddit-oauth');
  assert.equal(oauthReddit.items.length, 1);
  assert.equal(oauthReddit.items[0].collectedVia, 'reddit-oauth');
  assert.ok(oauthUrls.some((url) => url.includes('oauth.reddit.com')));
} finally {
  for (const [key, value] of Object.entries(savedSocialEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

// --- social markdown renderer: engagement columns, data-quality flags, failure/skip sections ---
const renderedSocialMd = renderSocialLeadsMarkdown({
  ticker: 'TEST',
  company: 'Test Co',
  date: '2026-07-05',
  items: [
    normalizeRedditPost(redditFixture, { query: 'TEST', collectedVia: 'reddit-oauth' }),
    {
      id: 'x-1',
      platform: 'X (Twitter)',
      subreddit: '',
      title: 'Bull thread',
      text: 'Long thread text',
      summary: 'Long thread text',
      author: 'trader_x',
      score: null,
      numComments: 3,
      likes: 120,
      reposts: 30,
      views: 5000,
      url: 'https://x.com/trader_x/status/1',
      publishedAt: '2026-07-01T12:00:00.000Z',
      collectedVia: 'twitterapi',
      dataQuality: 'full',
      query: 'TEST',
      tier: '3A'
    },
    {
      id: 'x-cse-0',
      platform: 'X (Twitter)',
      subreddit: '',
      title: 'Index-only result',
      text: 'snippet',
      summary: 'snippet',
      author: '',
      score: null,
      numComments: null,
      likes: null,
      reposts: null,
      views: null,
      url: 'https://x.com/someone/status/2',
      publishedAt: null,
      collectedVia: 'google-cse',
      dataQuality: 'index-only',
      query: 'TEST',
      tier: '3A'
    }
  ],
  failures: [{ source: 'TikHub X API', error: 'boom' }],
  skippedSources: [{ source: 'twitterapi.io', reason: 'TWITTERAPI_IO_KEY is not set.' }]
});
assert.ok(renderedSocialMd.includes('| Platform |'));
assert.ok(renderedSocialMd.includes('Score 42'));
assert.ok(renderedSocialMd.includes('7 comments'));
assert.ok(renderedSocialMd.includes('120 likes'));
assert.ok(renderedSocialMd.includes('30 reposts'));
assert.ok(renderedSocialMd.includes('index-only'));
assert.ok(renderedSocialMd.includes('2026-07-01'));
assert.ok(renderedSocialMd.includes('## Collection failures'));
assert.ok(renderedSocialMd.includes('## Skipped sources'));
assert.ok(renderedSocialMd.includes('reddit-oauth'));

// --- twitterapi.io client: pagination, header auth, normalization, request budget ---
const savedXProviderEnv = {};
for (const key of ['X_SEARCH_ORIGIN', 'X_SEARCH_KEY', 'TWITTERAPI_IO_KEY', 'TWITTERAPI_MAX_REQUESTS_PER_RUN', 'TIKHUB_API_KEY', 'TIKHUB_MAX_REQUESTS_PER_RUN']) {
  savedXProviderEnv[key] = process.env[key];
  delete process.env[key];
}
try {
  resetTwitterApiBudget();
  process.env.TWITTERAPI_IO_KEY = 'test-key';
  const tweetPageA = {
    tweets: [{
      type: 'tweet',
      id: '1868000000000000000',
      url: 'https://x.com/trader_x/status/1868000000000000000',
      text: '$NVDA setting up for a breakout',
      createdAt: 'Tue Dec 10 07:00:30 +0000 2024',
      retweetCount: 30,
      replyCount: 5,
      likeCount: 120,
      quoteCount: 2,
      viewCount: 5000,
      author: { type: 'user', userName: 'trader_x', name: 'Trader X', followers: 4200 }
    }],
    has_next_page: true,
    next_cursor: 'cursor-page-2'
  };
  const tweetPageB = {
    tweets: [{
      type: 'tweet',
      id: '1868000000000000001',
      url: 'https://x.com/other/status/1868000000000000001',
      text: 'NVDA supply chain note',
      createdAt: 'Wed Dec 11 08:00:00 +0000 2024',
      retweetCount: 1,
      replyCount: 0,
      likeCount: 4,
      quoteCount: 0,
      viewCount: 200,
      author: { type: 'user', userName: 'other', name: 'Other', followers: 10 }
    }],
    has_next_page: false,
    next_cursor: ''
  };
  const twitterApiPages = [tweetPageA, tweetPageB];
  let twitterApiCall = 0;
  const twitterApiUrls = [];
  const twitterApiFetcher = async (url, options = {}) => {
    twitterApiUrls.push(String(url));
    assert.equal(options.headers['x-api-key'], 'test-key');
    return { ok: true, status: 200, json: async () => twitterApiPages[twitterApiCall++] };
  };
  const twitterApiResult = await fetchTwitterApiPosts('$NVDA', { limit: 40, fetcher: twitterApiFetcher, cacheTtlMs: 0 });
  assert.equal(twitterApiResult.items.length, 2);
  assert.equal(twitterApiCall, 2);
  assert.ok(twitterApiUrls[0].includes('queryType=Latest'));
  assert.ok(twitterApiUrls[1].includes('cursor=cursor-page-2'));
  const firstTweet = twitterApiResult.items[0];
  assert.equal(firstTweet.id, 'x-1868000000000000000');
  assert.equal(firstTweet.platform, 'X (Twitter)');
  assert.equal(firstTweet.author, 'trader_x');
  assert.equal(firstTweet.authorFollowers, 4200);
  assert.equal(firstTweet.likes, 120);
  assert.equal(firstTweet.reposts, 30);
  assert.equal(firstTweet.numComments, 5);
  assert.equal(firstTweet.views, 5000);
  assert.equal(firstTweet.text, '$NVDA setting up for a breakout');
  assert.equal(firstTweet.publishedAt, '2024-12-10T07:00:30.000Z');
  assert.equal(firstTweet.collectedVia, 'twitterapi');
  assert.equal(firstTweet.dataQuality, 'full');
  assert.equal(firstTweet.url, 'https://x.com/trader_x/status/1868000000000000000');
  assert.equal(twitterApiRequestsUsed(), 2);

  // A new host must not borrow credentials or re-fetch a repeated cursor.
  process.env.X_SEARCH_ORIGIN = 'https://search.example';
  await assert.rejects(() => fetchTwitterApiPosts('NVDA', { fetcher: twitterApiFetcher }), /together/);
  assert.equal(twitterApiRequestsUsed(), 2);
  process.env.X_SEARCH_KEY = 'separate';
  delete process.env.TWITTERAPI_IO_KEY;
  const compatible = await fetchTwitterApiPosts('NVDA', {
    limit: 80, cacheTtlMs: 0,
    fetcher: async (url, options) => {
      assert.equal(new URL(url).origin, 'https://search.example');
      assert.equal(options.headers['x-api-key'], 'separate');
      assert.equal(options.redirect, 'error');
      return { ok: true, json: async () => ({ ...tweetPageA, tweets: [] }) };
    }
  });
  assert.equal(compatible.items.length, 0);
  assert.equal(twitterApiRequestsUsed(), 4); // stop before requesting the repeated cursor
  delete process.env.X_SEARCH_ORIGIN;
  delete process.env.X_SEARCH_KEY;
  process.env.TWITTERAPI_IO_KEY = 'test-key';

  // Budget exhaustion: further network calls must throw a recognizable error.
  process.env.TWITTERAPI_MAX_REQUESTS_PER_RUN = '4';
  await assert.rejects(
    () => fetchTwitterApiPosts('$NVDA', { limit: 20, fetcher: twitterApiFetcher, cacheTtlMs: 0 }),
    /budget/i
  );

  // --- TikHub client: envelope errors, X GraphQL extraction, Reddit listing extraction ---
  resetTikHubBudget();
  process.env.TIKHUB_API_KEY = 'tik-key';
  const tikHubErrorFetcher = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ code: 401, message: 'Unauthorized: invalid token', data: null })
  });
  await assert.rejects(() => fetchTikHubXPosts('NVDA', { fetcher: tikHubErrorFetcher, cacheTtlMs: 0 }), /Unauthorized/);

  const tikHubXData = {
    search_by_raw_query: {
      search_timeline: {
        timeline: {
          instructions: [{
            type: 'TimelineAddEntries',
            entries: [
              {
                entryId: 'tweet-99887',
                content: {
                  entryType: 'TimelineTimelineItem',
                  itemContent: {
                    tweet_results: {
                      result: {
                        rest_id: '99887',
                        legacy: {
                          full_text: 'NVDA supplier checks look strong',
                          created_at: 'Tue Dec 10 07:00:30 +0000 2024',
                          favorite_count: 12,
                          retweet_count: 3,
                          reply_count: 1,
                          quote_count: 0
                        },
                        views: { count: '450' },
                        core: {
                          user_results: {
                            result: { legacy: { screen_name: 'chipwatcher', name: 'Chip Watcher', followers_count: 1200 } }
                          }
                        }
                      }
                    }
                  }
                }
              },
              { entryId: 'cursor-bottom-1', content: { entryType: 'TimelineTimelineCursor', cursorType: 'Bottom', value: 'next-cur' } }
            ]
          }]
        }
      }
    }
  };
  const tikHubXFetcher = async (url, options = {}) => {
    assert.equal(options.headers.Authorization, 'Bearer tik-key');
    assert.ok(String(url).includes('/api/v1/twitter/web/fetch_search_timeline'));
    return { ok: true, status: 200, json: async () => ({ code: 200, message: 'ok', data: tikHubXData }) };
  };
  const tikHubX = await fetchTikHubXPosts('NVDA', { limit: 5, fetcher: tikHubXFetcher, cacheTtlMs: 0 });
  assert.equal(tikHubX.items.length, 1);
  assert.equal(tikHubX.items[0].id, 'x-99887');
  assert.equal(tikHubX.items[0].author, 'chipwatcher');
  assert.equal(tikHubX.items[0].authorFollowers, 1200);
  assert.equal(tikHubX.items[0].likes, 12);
  assert.equal(tikHubX.items[0].views, 450);
  assert.equal(tikHubX.items[0].publishedAt, '2024-12-10T07:00:30.000Z');
  assert.equal(tikHubX.items[0].collectedVia, 'tikhub-x');
  assert.equal(tikHubX.items[0].url, 'https://x.com/chipwatcher/status/99887');

  const tikHubRedditFetcher = async (url, options = {}) => {
    assert.equal(options.headers.Authorization, 'Bearer tik-key');
    assert.ok(String(url).includes('/api/v1/reddit/app/fetch_dynamic_search'));
    return { ok: true, status: 200, json: async () => ({ code: 200, data: { data: { children: [{ data: redditFixture }] } } }) };
  };
  const tikHubReddit = await fetchTikHubRedditPosts({ query: 'NVDA', fetcher: tikHubRedditFetcher, cacheTtlMs: 0 });
  assert.equal(tikHubReddit.items.length, 1);
  assert.equal(tikHubReddit.items[0].collectedVia, 'tikhub-reddit');
  assert.equal(tikHubReddit.items[0].score, 42);

  const tikHubWeirdFetcher = async () => ({ ok: true, status: 200, json: async () => ({ code: 200, data: { something: 'else' } }) });
  await assert.rejects(() => fetchTikHubRedditPosts({ query: 'NVDA', fetcher: tikHubWeirdFetcher, cacheTtlMs: 0 }), /unrecognized/i);
} finally {
  for (const [key, value] of Object.entries(savedXProviderEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetTwitterApiBudget();
  resetTikHubBudget();
}

// --- Stage 4 macro collector: config schema, FRED summarizer, headline filter ---
const macroWatch = JSON.parse(readFileSync(new URL('../../config/macro-watch.json', import.meta.url), 'utf8'));
assert.ok(macroWatch.fred.series.some((series) => series.id === 'DGS10'));
assert.ok(macroWatch.fred.series.some((series) => series.id === 'CPIAUCSL'));
assert.ok(macroWatch.fred.series.some((series) => series.id === 'VIXCLS'));
assert.ok(macroWatch.fred.series.every((series) => ['delta', 'pct'].includes(series.changeMode)));
assert.ok(macroWatch.rssTopics.length >= 3);
assert.ok(macroWatch.rssTopics.every((topic) => topic.name && Array.isArray(topic.keywords)));
assert.equal(typeof macroWatch.staleAfterHours, 'number');
assert.ok(macroWatch.geopoliticalWatchItems.length >= 3);

const fredObsDaily = [
  { date: '2025-07-01', value: '3.50' },
  { date: '2026-04-01', value: '4.00' },
  { date: '2026-06-01', value: '4.20' },
  { date: '2026-07-03', value: '4.40' },
  { date: '2026-07-04', value: '.' }
];
const rateSummary = summarizeFredSeries({ id: 'DGS10', label: '10Y Treasury yield', category: 'rates', changeMode: 'delta' }, fredObsDaily);
assert.equal(rateSummary.id, 'DGS10');
assert.equal(rateSummary.latestValue, 4.4);
assert.equal(rateSummary.latestDate, '2026-07-03');
assert.equal(rateSummary.change1m, 0.2);
assert.equal(rateSummary.change3m, 0.4);
assert.equal(rateSummary.change12m, 0.9);
assert.equal(rateSummary.direction, 'rising');

const cpiObs = [
  { date: '2025-07-01', value: '310.0' },
  { date: '2026-04-01', value: '316.0' },
  { date: '2026-06-01', value: '319.5' },
  { date: '2026-07-01', value: '320.0' }
];
const cpiSummary = summarizeFredSeries({ id: 'CPIAUCSL', label: 'CPI', category: 'inflation', changeMode: 'pct' }, cpiObs);
assert.equal(cpiSummary.latestValue, 320);
assert.equal(cpiSummary.change12m, 3.23);
assert.equal(cpiSummary.direction, 'rising');

const emptySummary = summarizeFredSeries({ id: 'EMPTY', changeMode: 'delta' }, [{ date: '2026-01-01', value: '.' }]);
assert.equal(emptySummary.latestValue, null);
assert.equal(emptySummary.direction, 'unknown');

const macroHeadlines = filterMacroHeadlines([
  { title: 'New tariff schedule announced for China imports', url: 'u1', source: 'Federal Reserve Press Releases' },
  { title: 'Unemployment rate unchanged in June', url: 'u2', source: 'BLS Latest Numbers' },
  { title: 'OPEC agrees to cut oil supply quotas', url: 'u3', source: 'BLS Latest Numbers' }
], [
  { name: 'Tariffs / trade policy', keywords: ['tariff', 'trade restriction'] },
  { name: 'Energy security', keywords: ['opec', 'oil supply'] }
]);
assert.equal(macroHeadlines.length, 2);
assert.ok(macroHeadlines[0].matchedTopics.includes('Tariffs / trade policy'));
assert.ok(macroHeadlines.some((headline) => headline.matchedTopics.includes('Energy security')));

const fredFetcherUrls = [];
const fredFetcher = async (url) => {
  fredFetcherUrls.push(String(url));
  return { ok: true, status: 200, json: async () => ({ observations: fredObsDaily }) };
};
const fredResult = await fetchFredSeries('DGS10', { apiKey: 'test-fred-key', fetcher: fredFetcher, cacheTtlMs: 0 });
assert.equal(fredResult.observations.length, 5);
assert.ok(fredFetcherUrls[0].includes('series_id=DGS10'));
assert.ok(fredFetcherUrls[0].includes('file_type=json'));
assert.ok(fredFetcherUrls[0].includes('api_key=test-fred-key'));
assert.ok(!fredResult.sourceUrl.includes('test-fred-key'));
assert.ok(fredResult.sourceUrl.toLowerCase().includes('redacted'));

const macroMd = renderMacroContextMarkdown({
  date: '2026-07-05',
  series: [rateSummary, cpiSummary],
  headlines: macroHeadlines,
  geopoliticalWatchItems: ['US-China tariffs and export controls', 'Taiwan strait risk'],
  skippedSources: [{ source: 'FRED', reason: 'FRED_API_KEY is not set.' }],
  failures: []
});
assert.ok(macroMd.includes('DGS10'));
assert.ok(macroMd.includes('## Geopolitical headlines'));
assert.ok(macroMd.includes('US-China tariffs and export controls'));
assert.ok(macroMd.includes('## Skipped sources'));

// --- Stage 3 discovery funnel: registry, ticker extraction, ranking, watchlist upsert ---
assert.deepEqual(discoverySteps().map((tool) => tool.id), ['fetch-social-discovery']);
assert.ok(discoveryInitialSourceRows().some((source) => source.id === 'discovery-social'));

const discoverySources = JSON.parse(readFileSync(new URL('../../config/discovery-sources.json', import.meta.url), 'utf8'));
assert.ok(discoverySources.reddit.subreddits.includes('wallstreetbets'));
assert.ok(discoverySources.reddit.subreddits.includes('valueinvesting'));
assert.ok(discoverySources.x.searchQueries.length >= 1);
assert.ok(discoverySources.extraction.excludeTickers.includes('YOLO'));
assert.equal(typeof discoverySources.requestPacingMs, 'number');

const scanFixtureItems = [
  { platform: 'Reddit', subreddit: 'r/stocks', title: '$ABCD is severely undervalued', text: 'DD inside: $ABCD trades below net cash', author: 'a1', score: 50, numComments: 10, likes: 50, url: 'https://reddit.com/1' },
  { platform: 'Reddit', subreddit: 'r/valueinvesting', title: 'ABCD deep dive', text: 'thesis on $ABCD balance sheet', author: 'a2', score: 30, numComments: 5, likes: 30, url: 'https://reddit.com/2' },
  { platform: 'X (Twitter)', subreddit: '', title: '@t1', text: '$ABCD and $WXYZ both interesting here', author: 't1', score: null, numComments: 2, likes: 20, url: 'https://x.com/3' },
  { platform: 'Reddit', subreddit: 'r/wallstreetbets', title: '$YOLO $DD to the moon', text: '', author: 'a3', score: 500, numComments: 100, likes: 500, url: 'https://reddit.com/4' }
];
const extractionConfig = {
  cashtagPattern: '\\$[A-Z]{1,5}\\b',
  excludeTickers: ['YOLO', 'DD'],
  minMentionsForCandidate: 2,
  maxCandidatesPerScan: 10
};
const tickerMentions = extractTickerMentions(scanFixtureItems, extractionConfig);
const abcdMention = tickerMentions.find((mention) => mention.ticker === 'ABCD');
assert.equal(abcdMention.mentionCount, 3);
assert.equal(abcdMention.distinctAuthors, 3);
assert.equal(abcdMention.totalEngagement, 100);
assert.ok(abcdMention.subreddits.includes('r/stocks'));
assert.ok(abcdMention.subreddits.includes('r/valueinvesting'));
assert.ok(abcdMention.examplePosts.length >= 1);
assert.ok(abcdMention.examplePosts.length <= 3);
assert.ok(!tickerMentions.some((mention) => mention.ticker === 'YOLO'));
assert.ok(!tickerMentions.some((mention) => mention.ticker === 'DD'));
assert.equal(tickerMentions.find((mention) => mention.ticker === 'WXYZ').mentionCount, 1);

const rankedCandidates = rankDiscoveryCandidates(tickerMentions, extractionConfig);
assert.deepEqual(rankedCandidates.map((mention) => mention.ticker), ['ABCD']);

const discoveryScanMd = renderDiscoveryScanMarkdown({
  date: '2026-07-05',
  candidates: rankedCandidates,
  itemCount: scanFixtureItems.length,
  sourcesUsed: [{ source: 'Reddit search', notes: 'ok' }],
  skippedSources: [{ source: 'twitterapi.io', reason: 'no key' }],
  failures: []
});
assert.ok(discoveryScanMd.includes('ABCD'));
assert.ok(discoveryScanMd.includes('Tier 3A'));
assert.ok(discoveryScanMd.includes('## Skipped sources'));

const watchlistFixture = { tickers: [{ ticker: 'AAA', company: 'A Co', enabled: true, notes: 'existing' }] };
const watchlistWithNew = upsertWatchlistEntry(watchlistFixture, { ticker: 'BBBB', company: 'B Co', notes: 'discovery: 2026-07-05; mechanism: coverage_neglect' });
assert.equal(watchlistWithNew.tickers.length, 2);
assert.equal(watchlistWithNew.tickers[1].ticker, 'BBBB');
assert.equal(watchlistWithNew.tickers[1].enabled, true);
const watchlistWithDupe = upsertWatchlistEntry(watchlistWithNew, { ticker: 'bbbb', company: 'B Co', notes: 'second note' });
assert.equal(watchlistWithDupe.tickers.length, 2);
assert.ok(watchlistWithDupe.tickers[1].notes.includes('discovery: 2026-07-05'));
assert.ok(watchlistWithDupe.tickers[1].notes.includes('second note'));
assert.equal(watchlistWithDupe.tickers[0].ticker, 'AAA');
assert.equal(watchlistFixture.tickers.length, 1);

// Discovery-scope run audit: discovery source rows, no ticker rows, discovery brief target.
const discoveryMetadata = createInitialDiscoveryRunMetadata({ runDate: '2026-07-05' });
assert.equal(discoveryMetadata.scope, 'discovery');
assert.equal(discoveryMetadata.briefFile, 'discovery-brief.md');
assert.ok(discoveryMetadata.toolVersions.collectionToolRegistry);
const discoveryInventory = renderSourceInventory({ ...discoveryMetadata, toolRuns: [] });
assert.ok(discoveryInventory.includes('DISCOVERY'));
assert.ok(discoveryInventory.includes('discovery/data/raw/social/'));
assert.ok(!discoveryInventory.includes('stocks/'));

// Discovery run scaffolder: templates, metadata scope, and -02 rerun suffix.
const tempDiscoveryRoot = mkdtempSync(path.join(tmpdir(), 'stock-discovery-run-'));
try {
  const createDiscoveryArgs = [new URL('../create-discovery-run.mjs', import.meta.url).pathname, '--date', '2026-01-03'];
  const createDiscovery = spawnSync(process.execPath, createDiscoveryArgs, { cwd: tempDiscoveryRoot, encoding: 'utf8' });
  assert.equal(createDiscovery.status, 0, createDiscovery.stderr || createDiscovery.stdout);
  const discoveryRunDir = path.join(tempDiscoveryRoot, 'discovery', 'runs', '2026-01-03');
  const discoveryCandidates = JSON.parse(readFileSync(path.join(discoveryRunDir, 'candidates.json'), 'utf8'));
  assert.equal(discoveryCandidates.scanDate, '2026-01-03');
  assert.deepEqual(discoveryCandidates.candidates, []);
  const discoveryTriage = readFileSync(path.join(discoveryRunDir, 'discovery-triage.md'), 'utf8');
  assert.ok(discoveryTriage.includes('## Candidate tickers'));
  assert.ok(discoveryTriage.includes('## Noise / pump filter'));
  assert.ok(discoveryTriage.includes('## Regret log'));
  const discoveryBriefText = readFileSync(path.join(discoveryRunDir, 'discovery-brief.md'), 'utf8');
  assert.ok(discoveryBriefText.includes('## Collection and Tooling Notes'));
  const discoveryRunMeta = JSON.parse(readFileSync(path.join(discoveryRunDir, 'run-metadata.json'), 'utf8'));
  assert.equal(discoveryRunMeta.scope, 'discovery');
  const rerunDiscovery = spawnSync(process.execPath, createDiscoveryArgs, { cwd: tempDiscoveryRoot, encoding: 'utf8' });
  assert.equal(rerunDiscovery.status, 0, rerunDiscovery.stderr || rerunDiscovery.stdout);
  assert.ok(existsSync(path.join(tempDiscoveryRoot, 'discovery', 'runs', '2026-01-03-02')));
} finally {
  rmSync(tempDiscoveryRoot, { recursive: true, force: true });
}

const triageSkill = readFileSync(new URL('../../.agents/skills/social-discovery-triage/SKILL.md', import.meta.url), 'utf8');
assert.ok(triageSkill.includes('## Procedure'));
assert.ok(triageSkill.toLowerCase().includes('mispricing'));
assert.ok(triageSkill.toLowerCase().includes('pump'));
const verifySkill = readFileSync(new URL('../../.agents/skills/community-claim-verification/SKILL.md', import.meta.url), 'utf8');
assert.ok(verifySkill.includes('## Procedure'));
assert.ok(verifySkill.toLowerCase().includes('adjacent'));
assert.ok(verifySkill.toLowerCase().includes('load_bearing') || verifySkill.toLowerCase().includes('load-bearing'));

// --- dedupeByUrl keeps first occurrence and drops later duplicates ---
const dedupedItems = dedupeByUrl([
  { url: 'https://x.com/a/1', title: 'first' },
  { url: 'https://x.com/a/1', title: 'duplicate' },
  { url: 'https://x.com/a/2', title: 'second' },
  { url: null, title: 'kept-no-url' }
]);
assert.equal(dedupedItems.length, 3);
assert.equal(dedupedItems[0].title, 'first');
assert.deepEqual(dedupedItems.map((item) => item.title), ['first', 'second', 'kept-no-url']);
const companySummary = summarizeCompanyInfo({
  ticker: 'TEST',
  profile: { company: 'Profile Co' },
  massiveTickerOverview: { sourceUrl: 'massive', data: { results: { name: 'Massive Co', market_cap: 1000, weighted_shares_outstanding: 10 } } },
  alphaVantageOverview: { sourceUrl: 'alpha', data: { Name: 'Alpha Co', Sector: 'Technology', PERatio: '20.5' } }
});
assert.equal(companySummary.company, 'Massive Co');
assert.equal(companySummary.sector, 'Technology');
assert.equal(companySummary.peRatio, 20.5);

const auditMetadata = createInitialRunMetadata({
  ticker: 'TEST',
  company: 'Test Company',
  runDate: '2026-01-01',
  profile: {}
});
const sourceInventory = renderSourceInventory({
  ...auditMetadata,
  toolRuns: [{
    id: 'fetch-sec',
    name: 'SEC filings collector',
    command: 'node tools/fetch-sec-filings.mjs --ticker TEST',
    status: 'success',
    exitCode: 0
  }],
  knownFailures: [{
    tool: 'Trusted news collector',
    source: 'Example RSS',
    attemptedMethod: 'RSS feed',
    error: 'timeout'
  }]
});
assert.ok(auditMetadata.toolVersions.collectionToolRegistry);
assert.ok(sourceInventory.includes('## Tool Runs'));
assert.ok(sourceInventory.includes('## Tool / Source Issues'));
assert.ok(sourceInventory.includes('Example RSS'));

const tempRunDir = mkdtempSync(path.join(tmpdir(), 'stock-run-audit-'));
try {
  writeFileSync(path.join(tempRunDir, 'decision-brief.md'), '# TEST Decision Brief\n\n## Evidence table\n\n', 'utf8');
  await initializeRunAudit(tempRunDir, auditMetadata);
  const updatedBrief = readFileSync(path.join(tempRunDir, 'decision-brief.md'), 'utf8');
  const storedMetadata = JSON.parse(readFileSync(path.join(tempRunDir, 'run-metadata.json'), 'utf8'));
  assert.ok(updatedBrief.includes('## Collection and Tooling Notes'));
  assert.equal(storedMetadata.ticker, 'TEST');
} finally {
  rmSync(tempRunDir, { recursive: true, force: true });
}

const templateSignal = JSON.parse(readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/signal.json', import.meta.url), 'utf8'));
assert.equal(templateSignal.valuationAssessment.classification, 'valuation_uncertain');
assert.equal(templateSignal.leadershipAssessment.classification, 'leadership_unknown');
assert.deepEqual(Object.keys(templateSignal.leadershipAssessment.priorTrackRecord), [
  'successes',
  'failures',
  'pattern',
  'implicationForCurrentCompany'
]);
assert.deepEqual(Object.keys(templateSignal.leadershipAssessment.managementStyle), ['style', 'evidence', 'likelyImpact']);
assert.deepEqual(Object.keys(templateSignal.leadershipAssessment.currentCompanyGoal), [
  'statedGoal',
  'evidence',
  'shareholderAlignment',
  'riskIfWrong'
]);
assert.equal(templateSignal.insiderAndBuybackAssessment.thesisImpact, 'unknown');
assert.deepEqual(Object.keys(templateSignal.insiderAndBuybackAssessment.managementTransactions), [
  'summary',
  'purchases',
  'sales',
  'notableContext'
]);
assert.deepEqual(Object.keys(templateSignal.insiderAndBuybackAssessment.buybackProgram), [
  'authorization',
  'recentExecution',
  'shareCountEffect',
  'capitalAllocationAssessment'
]);
assert.deepEqual(Object.keys(templateSignal.edgeAssessment), [
  'consensusView',
  'highestConvictionVariantView',
  'edgeStatus',
  'signalInfluence',
  'contrarianTheses'
]);
assert.equal(templateSignal.edgeAssessment.edgeStatus, 'none_found');
assert.equal(templateSignal.edgeAssessment.signalInfluence, 'none');
assert.equal(templateSignal.priorThesisReview.accuracy, 'baseline_no_prior_call');
assert.equal(templateSignal.riskTrack, 'standard');
assert.equal(templateSignal.ideaOrigin, 'watchlist');
assert.equal(templateSignal.socialSentiment.classification, 'insufficient_social_data');
assert.equal(templateSignal.socialSentiment.signalInfluence, 'none');
assert.deepEqual(templateSignal.socialSentiment.topCommunityClaims, []);
assert.equal(templateSignal.macroContext.overlay, 'unknown');
assert.deepEqual(templateSignal.macroContext.topExposures, []);
assert.equal(templateSignal.venturesome, null);

const templateBrief = readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/decision-brief.md', import.meta.url), 'utf8');
assert.ok(templateBrief.includes('## Collection and Tooling Notes'));
assert.ok(templateBrief.includes('## Edge Lab Summary'));
assert.ok(templateBrief.includes('## Source Appendix'));
assert.ok(templateBrief.includes("CEO's main current-company goal"));
assert.ok(templateBrief.includes('## Insider and buyback takeaways'));
assert.ok(templateBrief.includes('## Community and social sentiment'));
assert.ok(templateBrief.includes('## Macro and geopolitical context'));

const templateSocial = readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/social-analysis.md', import.meta.url), 'utf8');
assert.ok(templateSocial.includes('## Prevailing community narratives'));
assert.ok(templateSocial.includes('## Claims worth verifying'));
assert.ok(templateSocial.includes('## Pump / manipulation flags'));
assert.ok(templateSocial.includes('insufficient_social_data'));
assert.ok(templateSocial.includes('watch_item'));

const templateMacroContext = readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/macro-context.md', import.meta.url), 'utf8');
assert.ok(templateMacroContext.includes('## Macro snapshot'));
assert.ok(templateMacroContext.includes('## Geopolitical exposures'));
assert.ok(templateMacroContext.includes('transmission channel'));
assert.ok(templateMacroContext.includes('risk-register.md'));

const templateSummary = readFileSync(new URL('../../stocks/_TEMPLATE/summary.html', import.meta.url), 'utf8');
assert.ok(templateSummary.includes('Source Appendix'));
assert.ok(templateSummary.includes('Community &amp; Social Sentiment'));
assert.ok(templateSummary.includes('Macro &amp; Geopolitical Context'));
assert.ok(templateSummary.includes('lead-only'));

const rules09 = readFileSync(new URL('../../rules/09-prior-thesis-review.md', import.meta.url), 'utf8');
assert.ok(rules09.includes('calls-ledger'));
assert.ok(rules09.toLowerCase().includes('venturesome'));
assert.ok(rules09.toLowerCase().includes('kill-trigger'));

const synthesisSkill = readFileSync(new URL('../../.agents/skills/investment-thesis-synthesis/SKILL.md', import.meta.url), 'utf8');
assert.ok(synthesisSkill.includes('social-analysis.md'));
assert.ok(synthesisSkill.includes('macro-context.md'));
assert.ok(synthesisSkill.includes('thesis-red-team'));
assert.ok(synthesisSkill.toLowerCase().includes('ledger'));

const templateEdgeLab = readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/edge-lab.md', import.meta.url), 'utf8');
assert.ok(templateEdgeLab.includes('## Consensus View'));
assert.ok(templateEdgeLab.includes('## Top Edge Hypotheses'));
assert.ok(templateEdgeLab.includes('## Disconfirming Evidence'));

const templateLeadership = readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/leadership-analysis.md', import.meta.url), 'utf8');
assert.ok(templateLeadership.includes('## Prior success and failure stories'));
assert.ok(templateLeadership.includes('## Observable personality and management style'));
assert.ok(templateLeadership.includes("## CEO's main goal at the current company"));

const templateInsiderBuybacks = readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/insider-and-buybacks.md', import.meta.url), 'utf8');
assert.ok(templateInsiderBuybacks.includes('## Management-team stock purchases and sales'));
assert.ok(templateInsiderBuybacks.includes('## Company stock buybacks'));
assert.ok(templateInsiderBuybacks.includes('## Capital allocation interpretation'));

const templateMetadata = JSON.parse(readFileSync(new URL('../../stocks/_TEMPLATE/runs/YYYY-MM-DD/run-metadata.json', import.meta.url), 'utf8'));
assert.ok(Array.isArray(templateMetadata.toolRuns));
assert.ok(Array.isArray(templateMetadata.skippedSources));

const tempRepoRoot = mkdtempSync(path.join(tmpdir(), 'stock-create-run-'));
try {
  const stockRoot = path.join(tempRepoRoot, 'stocks', 'EDGET');
  mkdirSync(stockRoot, { recursive: true });
  writeFileSync(path.join(stockRoot, 'profile.json'), JSON.stringify({ ticker: 'EDGET', company: 'Edge Test Co' }, null, 2), 'utf8');
  const createRun = spawnSync(process.execPath, [
    new URL('../create-run-analysis.mjs', import.meta.url).pathname,
    '--ticker',
    'EDGET',
    '--date',
    '2026-01-02'
  ], { cwd: tempRepoRoot, encoding: 'utf8' });
  assert.equal(createRun.status, 0, createRun.stderr || createRun.stdout);
  const generatedRunDir = path.join(tempRepoRoot, 'stocks', 'EDGET', 'runs', '2026-01-02');
  const generatedEdgeLab = readFileSync(path.join(generatedRunDir, 'edge-lab.md'), 'utf8');
  const generatedSignal = JSON.parse(readFileSync(path.join(generatedRunDir, 'signal.json'), 'utf8'));
  assert.ok(generatedEdgeLab.includes('## Top Edge Hypotheses'));
  assert.equal(generatedSignal.edgeAssessment.edgeStatus, 'none_found');
  assert.equal(generatedSignal.riskTrack, 'standard');
  assert.equal(generatedSignal.ideaOrigin, 'watchlist');
  assert.equal(generatedSignal.socialSentiment.classification, 'insufficient_social_data');
  assert.equal(generatedSignal.macroContext.overlay, 'unknown');
  assert.equal(generatedSignal.venturesome, null);
  const generatedSocial = readFileSync(path.join(generatedRunDir, 'social-analysis.md'), 'utf8');
  assert.ok(generatedSocial.includes('## Prevailing community narratives'));
  const generatedMacro = readFileSync(path.join(generatedRunDir, 'macro-context.md'), 'utf8');
  assert.ok(generatedMacro.includes('## Geopolitical exposures'));
  const generatedBrief = readFileSync(path.join(generatedRunDir, 'decision-brief.md'), 'utf8');
  assert.ok(generatedBrief.includes('## Community and social sentiment'));
  assert.ok(generatedBrief.includes('## Macro and geopolitical context'));
} finally {
  rmSync(tempRepoRoot, { recursive: true, force: true });
}

console.log('Smoke tests passed.');
