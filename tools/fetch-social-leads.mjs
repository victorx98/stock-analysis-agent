#!/usr/bin/env node
import './lib/env.mjs';
import path from 'node:path';
import { requireArg } from './lib/args.mjs';
import { ensureDir, readJson, repoRelative, stockDir, writeJson, writeText } from './lib/fs-utils.mjs';
import { dedupeByUrl, fetchRedditPostsWithSource, fetchXPostsWithSource, renderSocialLeadsMarkdown } from './lib/social.mjs';
import { tikHubRequestsUsed } from './lib/tikhub.mjs';
import { twitterApiRequestsUsed } from './lib/twitterapi.mjs';

/**
 * Per-ticker social lead collector.
 *
 * Providers (see tools/lib/social.mjs chains):
 *   Reddit: OAuth Data API -> TikHub -> legacy public JSON (deprecated).
 *   X:      twitterapi.io -> TikHub -> Google CSE (index-only).
 *
 * X queries escalate for coverage: cashtag first ($TICKER, the strongest
 * social convention), then the bare ticker, then the company name — stopping
 * as soon as enough posts are collected. Results are deduped by URL.
 */

const ticker = requireArg('ticker').toUpperCase();
const dir = stockDir(ticker);
const profile = await readJson(path.join(dir, 'profile.json'));
const date = new Date().toISOString().slice(0, 10);
const rawDir = path.join(dir, 'data', 'raw', 'social');
await ensureDir(rawDir);

// Enough full-data posts to stop escalating X queries.
const X_QUERY_TARGET = 3;

const failures = [];
const skippedSources = [];
const sourcesUsed = [];

// 1. Reddit: site-wide search for the ticker over the last week.
const reddit = await fetchRedditPostsWithSource(ticker, { limit: 15 });
failures.push(...reddit.failures);
skippedSources.push(...reddit.skippedSources);
if (reddit.provider) {
  sourcesUsed.push({
    id: 'reddit-search',
    source: 'Reddit search',
    type: 'Community sentiment leads',
    tier: '3A',
    pathOrUrl: reddit.sourceUrl,
    status: 'collected',
    notes: `${reddit.items.length} Reddit threads gathered via ${reddit.provider}.`
  });
}

// 2. X (Twitter): escalate cashtag -> bare ticker -> company name until enough posts.
const xQueries = [`$${ticker}`, ticker];
if (profile.company) xQueries.push(profile.company);
let xItems = [];
let xProvider = null;
let xSourceUrl = null;
for (const query of xQueries) {
  const result = await fetchXPostsWithSource(query, { limit: 10 });
  failures.push(...result.failures);
  // Provider skips are identical across query escalations; record them only
  // on the first pass (before any provider has answered).
  if (!xProvider) skippedSources.push(...result.skippedSources);
  if (result.provider) {
    xProvider = result.provider;
    xSourceUrl = result.sourceUrl;
    xItems.push(...result.items);
  } else {
    break; // No X provider configured or all failed; escalating queries cannot help.
  }
  if (dedupeByUrl(xItems).length >= X_QUERY_TARGET) break;
}
xItems = dedupeByUrl(xItems);
if (xProvider) {
  sourcesUsed.push({
    id: 'x-posts',
    source: 'X (Twitter) posts',
    type: 'Community sentiment leads',
    tier: '3A',
    pathOrUrl: xSourceUrl,
    status: 'collected',
    notes: `${xItems.length} X posts gathered via ${xProvider}.`
  });
}

const items = dedupeByUrl([...reddit.items, ...xItems]);

// Save raw JSON (items carry per-item provenance via collectedVia/dataQuality).
const rawPath = path.join(rawDir, `${ticker}-social-leads-${date}.json`);
await writeJson(rawPath, {
  ticker,
  company: profile.company,
  fetchedAt: new Date().toISOString(),
  providers: { reddit: reddit.provider, x: xProvider },
  items,
  sourcesUsed,
  skippedSources,
  failures
});

// Processed markdown digest for analysts and agent review.
const processedPath = path.join(dir, 'data', 'processed', `${ticker}-social-leads-${date}.md`);
await writeText(processedPath, renderSocialLeadsMarkdown({
  ticker,
  company: profile.company,
  date,
  items,
  failures,
  skippedSources
}));

// Print standard JSON payload for run-pipeline.mjs (keys are a stable contract).
console.log(JSON.stringify({
  tool: 'fetch-social-leads',
  ticker,
  rawPath: repoRelative(rawPath),
  sourceFiles: [
    repoRelative(rawPath),
    repoRelative(processedPath)
  ],
  sourcesUsed: [
    ...sourcesUsed,
    {
      id: 'social-leads',
      source: 'Social media raw collection',
      type: 'Community sentiment leads',
      tier: '3A',
      pathOrUrl: repoRelative(rawPath),
      status: failures.length ? 'partial' : 'collected',
      notes: `${items.length} community leads gathered.`
    }
  ],
  skippedSources,
  failures,
  itemCount: items.length,
  failureCount: failures.length,
  requestBudgets: {
    twitterapi: twitterApiRequestsUsed(),
    tikhub: tikHubRequestsUsed()
  }
}, null, 2));
