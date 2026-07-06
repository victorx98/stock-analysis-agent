#!/usr/bin/env node
import './lib/env.mjs';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { getArg } from './lib/args.mjs';
import { ensureDir, exists, readJson, repoRelative, repoRoot, todayIso, writeJson, writeText } from './lib/fs-utils.mjs';
import { fetchFredSeries, filterMacroHeadlines, renderMacroContextMarkdown, summarizeFredSeries } from './lib/macro.mjs';
import { fetchRssFeed } from './lib/news.mjs';

/**
 * Shared macro/geopolitical snapshot collector (rules/11-macro-geo-context.md).
 *
 * Refreshes macro/ lazily: if macro/latest.json is younger than
 * config/macro-watch.json staleAfterHours, the run is skipped (so watchlist
 * loops don't hammer FRED). Pass --force to refresh anyway. The optional
 * --ticker argument is accepted for pipeline compatibility and recorded in
 * the payload; storage is shared, not per-ticker.
 *
 * Degradation: without FRED_API_KEY the FRED block is recorded as a skipped
 * source and the snapshot still collects macro-topic RSS headlines from the
 * primary-macro feeds in config/trusted-news-sources.json.
 */

const ticker = getArg('ticker'); // Optional; audit trail only.
const force = process.argv.includes('--force');
const date = todayIso();

const macroWatch = JSON.parse(await readFile(path.join(repoRoot, 'config', 'macro-watch.json'), 'utf8'));
const latestPath = path.join(repoRoot, 'macro', 'latest.json');

// Staleness guard: skip the refetch entirely when the snapshot is fresh.
if (!force && (await exists(latestPath))) {
  const latest = await readJson(latestPath);
  const ageHours = (Date.now() - Date.parse(latest.fetchedAt)) / 3_600_000;
  if (Number.isFinite(ageHours) && ageHours < (macroWatch.staleAfterHours ?? 24)) {
    console.log(JSON.stringify({
      tool: 'fetch-macro',
      ticker: ticker ? ticker.toUpperCase() : null,
      status: 'fresh',
      rawPath: latest.processedPath || repoRelative(latestPath),
      sourceFiles: [repoRelative(latestPath), ...(latest.processedPath ? [latest.processedPath] : [])],
      sourcesUsed: [{
        id: 'macro-indicators',
        source: 'Macro indicators',
        type: 'Macro / geopolitical context',
        tier: '1',
        pathOrUrl: latest.processedPath || repoRelative(latestPath),
        status: 'collected',
        notes: `Snapshot fresh (${ageHours.toFixed(1)}h old, limit ${macroWatch.staleAfterHours}h); reuse macro/latest.json. Use --force to refresh.`
      }],
      skippedSources: [],
      failures: [],
      itemCount: (latest.series || []).length
    }, null, 2));
    process.exit(0);
  }
}

const failures = [];
const skippedSources = [];
const sourcesUsed = [];

// 1. FRED series (skipped as a source when no key).
const series = [];
if (process.env.FRED_API_KEY) {
  for (const seriesConfig of macroWatch.fred?.series || []) {
    try {
      const { sourceUrl, observations } = await fetchFredSeries(seriesConfig.id, { apiKey: process.env.FRED_API_KEY });
      series.push({ ...summarizeFredSeries(seriesConfig, observations), sourceUrl });
    } catch (error) {
      failures.push({
        source: `FRED ${seriesConfig.id}`,
        attemptedMethod: 'series/observations',
        error: error.message,
        impact: `${seriesConfig.label || seriesConfig.id} is missing from this macro snapshot.`,
        fallback: 'Rerun with --force after checking the series id and key.',
        severity: 'warning'
      });
    }
  }
  if (series.length) {
    sourcesUsed.push({
      id: 'fred-series',
      source: 'FRED (St. Louis Fed)',
      type: 'Official macro statistics',
      tier: '1',
      pathOrUrl: 'https://api.stlouisfed.org/fred/series/observations',
      status: 'collected',
      notes: `${series.length} series summarized.`
    });
  }
} else {
  skippedSources.push({
    source: 'FRED',
    attemptedMethod: 'series/observations',
    reason: 'FRED_API_KEY is not set.',
    impact: 'Macro indicator table is empty for this snapshot.',
    fallback: 'Get a free key at https://fred.stlouisfed.org/docs/api/api_key.html and add FRED_API_KEY to .env.'
  });
}

// 2. Macro-topic RSS headlines from the primary-macro feeds already configured.
const trustedSources = JSON.parse(await readFile(path.join(repoRoot, 'config', 'trusted-news-sources.json'), 'utf8'));
const macroFeeds = (trustedSources.rssFeeds || []).filter((feed) => feed.tier === 'primary-macro');
const rssItems = [];
for (const feed of macroFeeds) {
  try {
    rssItems.push(...await fetchRssFeed(feed));
  } catch (error) {
    failures.push({
      source: feed.name,
      attemptedMethod: 'RSS feed',
      error: error.message,
      impact: 'Macro headlines from this feed are missing.',
      fallback: 'Rerun later; feed outages are usually transient.',
      severity: 'warning'
    });
  }
}
const headlines = filterMacroHeadlines(rssItems, macroWatch.rssTopics || []);
if (macroFeeds.length && rssItems.length) {
  sourcesUsed.push({
    id: 'macro-rss',
    source: 'Primary macro RSS (Fed/BLS)',
    type: 'Official macro releases',
    tier: '1',
    pathOrUrl: macroFeeds.map((feed) => feed.url).join(' | '),
    status: 'collected',
    notes: `${rssItems.length} headlines scanned; ${headlines.length} matched configured topics.`
  });
}

// 3. Persist raw + processed + the latest pointer.
const rawFredPath = path.join(repoRoot, 'macro', 'data', 'raw', 'fred', `fred-summaries-${date}.json`);
const rawRssPath = path.join(repoRoot, 'macro', 'data', 'raw', 'rss', `macro-headlines-${date}.json`);
const processedPath = path.join(repoRoot, 'macro', 'data', 'processed', `macro-context-${date}.md`);
await ensureDir(path.dirname(rawFredPath));
await ensureDir(path.dirname(rawRssPath));
await writeJson(rawFredPath, { date, series });
await writeJson(rawRssPath, { date, scanned: rssItems.length, headlines });
await writeText(processedPath, renderMacroContextMarkdown({
  date,
  series,
  headlines,
  geopoliticalWatchItems: macroWatch.geopoliticalWatchItems || [],
  skippedSources,
  failures
}));
await writeJson(latestPath, {
  fetchedAt: new Date().toISOString(),
  date,
  processedPath: repoRelative(processedPath),
  series: series.map(({ sourceUrl, ...row }) => row),
  headlineCount: headlines.length,
  geopoliticalWatchItems: macroWatch.geopoliticalWatchItems || []
});

console.log(JSON.stringify({
  tool: 'fetch-macro',
  ticker: ticker ? ticker.toUpperCase() : null,
  status: failures.length ? 'partial' : 'collected',
  rawPath: repoRelative(processedPath),
  sourceFiles: [
    repoRelative(rawFredPath),
    repoRelative(rawRssPath),
    repoRelative(processedPath),
    repoRelative(latestPath)
  ],
  sourcesUsed: [
    ...sourcesUsed,
    {
      id: 'macro-indicators',
      source: 'Macro indicators',
      type: 'Macro / geopolitical context',
      tier: '1',
      pathOrUrl: repoRelative(processedPath),
      status: failures.length ? 'partial' : 'collected',
      notes: `${series.length} series, ${headlines.length} topic headlines.`
    }
  ],
  skippedSources,
  failures,
  itemCount: series.length + headlines.length,
  failureCount: failures.length
}, null, 2));
