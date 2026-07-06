#!/usr/bin/env node
import './lib/env.mjs';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { extractTickerMentions, rankDiscoveryCandidates, renderDiscoveryScanMarkdown } from './lib/discovery.mjs';
import { ensureDir, repoRelative, repoRoot, todayIso, writeJson, writeText } from './lib/fs-utils.mjs';
import { dedupeByUrl, fetchRedditPostsWithSource, fetchXPostsWithSource } from './lib/social.mjs';
import { tikHubRequestsUsed } from './lib/tikhub.mjs';
import { twitterApiRequestsUsed } from './lib/twitterapi.mjs';

/**
 * Market-wide social discovery scanner (no --ticker).
 *
 * Loops the subreddits and X queries configured in config/discovery-sources.json
 * through the Stage-1 provider chains, paced to be polite, then mechanically
 * extracts and ranks cashtag mentions. Judgment (pump filtering, claim
 * extraction, promotion) is the social-discovery-triage skill's job.
 */

const date = todayIso();
const sources = JSON.parse(await readFile(path.join(repoRoot, 'config', 'discovery-sources.json'), 'utf8'));
const pacingMs = Number(sources.requestPacingMs) || 1500;

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Deduplicate provider skip records across loop iterations (identical per call). */
function dedupeSkips(skips) {
  const seen = new Set();
  return skips.filter((skip) => {
    const key = `${skip.source}|${skip.reason}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const failures = [];
const skippedSources = [];
const sourcesUsed = [];
let items = [];

// 1. Subreddit listings (hot/top per config) — where community theses trend.
const redditProviders = new Set();
for (const subreddit of sources.reddit?.subreddits || []) {
  const result = await fetchRedditPostsWithSource('', {
    subreddit,
    listing: sources.reddit.listing || 'hot',
    limit: sources.reddit.postsPerSubreddit || 25
  });
  failures.push(...result.failures);
  skippedSources.push(...result.skippedSources);
  if (result.provider) {
    redditProviders.add(result.provider);
    const minScore = Number(sources.reddit.minScore) || 0;
    // Mechanical noise floor: drop near-zero-engagement posts before extraction.
    items.push(...result.items.filter((item) => (item.score ?? 0) >= minScore));
  }
  await sleep(pacingMs);
}
if (redditProviders.size) {
  sourcesUsed.push({
    id: 'discovery-reddit',
    source: 'Reddit subreddit scans',
    type: 'Market-wide community leads',
    tier: '3A',
    pathOrUrl: (sources.reddit?.subreddits || []).map((name) => `r/${name}`).join(', '),
    status: 'collected',
    notes: `Listings via ${[...redditProviders].join(', ')}.`
  });
}

// 2. X keyword queries — thesis-flavored searches, not per-ticker.
const xProviders = new Set();
for (const query of sources.x?.searchQueries || []) {
  const result = await fetchXPostsWithSource(query, { limit: sources.x.maxPostsPerQuery || 20 });
  failures.push(...result.failures);
  skippedSources.push(...result.skippedSources);
  if (result.provider) {
    xProviders.add(result.provider);
    items.push(...result.items);
  } else {
    break; // No X provider configured; further queries cannot succeed.
  }
  await sleep(pacingMs);
}
if (xProviders.size) {
  sourcesUsed.push({
    id: 'discovery-x',
    source: 'X keyword scans',
    type: 'Market-wide community leads',
    tier: '3A',
    pathOrUrl: (sources.x?.searchQueries || []).join(' | '),
    status: 'collected',
    notes: `Queries via ${[...xProviders].join(', ')}.`
  });
}

items = dedupeByUrl(items);
const deduplicatedSkips = dedupeSkips(skippedSources);

// 3. Mechanical extraction and ranking (agent judgment comes later).
const mentions = extractTickerMentions(items, sources.extraction);
const candidates = rankDiscoveryCandidates(mentions, sources.extraction);

const rawDir = path.join(repoRoot, 'discovery', 'data', 'raw', 'social');
await ensureDir(rawDir);
const rawPath = path.join(rawDir, `discovery-social-${date}.json`);
await writeJson(rawPath, {
  scanDate: date,
  fetchedAt: new Date().toISOString(),
  config: {
    subreddits: sources.reddit?.subreddits || [],
    xQueries: sources.x?.searchQueries || [],
    extraction: sources.extraction
  },
  providers: { reddit: [...redditProviders], x: [...xProviders] },
  itemCount: items.length,
  items,
  mentions,
  candidates,
  sourcesUsed,
  skippedSources: deduplicatedSkips,
  failures
});

const processedPath = path.join(repoRoot, 'discovery', 'data', 'processed', `discovery-social-scan-${date}.md`);
await writeText(processedPath, renderDiscoveryScanMarkdown({
  date,
  candidates,
  itemCount: items.length,
  sourcesUsed,
  skippedSources: deduplicatedSkips,
  failures
}));

// Standard payload contract (run-discovery.mjs audits this like the ticker pipeline).
console.log(JSON.stringify({
  tool: 'fetch-social-discovery',
  scope: 'discovery',
  rawPath: repoRelative(rawPath),
  sourceFiles: [
    repoRelative(rawPath),
    repoRelative(processedPath)
  ],
  sourcesUsed: [
    ...sourcesUsed,
    {
      id: 'discovery-social',
      source: 'Social discovery scan',
      type: 'Market-wide community leads',
      tier: '3A',
      pathOrUrl: repoRelative(rawPath),
      status: failures.length ? 'partial' : 'collected',
      notes: `${items.length} posts scanned; ${candidates.length} tickers over the mention floor.`
    }
  ],
  skippedSources: deduplicatedSkips,
  failures,
  itemCount: items.length,
  candidateCount: candidates.length,
  failureCount: failures.length,
  requestBudgets: {
    twitterapi: twitterApiRequestsUsed(),
    tikhub: tikHubRequestsUsed()
  }
}, null, 2));
