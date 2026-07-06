/**
 * Pure helpers for the market-wide social discovery scan.
 *
 * The tools in this file only do mechanical extraction (cashtag counting,
 * engagement aggregation, exclusion lists, ranking). Judgment — pump-noise
 * filtering, claim extraction, promotion — belongs to the agent via the
 * social-discovery-triage skill, per rules/10-discovery-and-venturesome-track.md.
 */

/** Engagement metric for one social item: Reddit score, else likes, else 0. */
function itemEngagement(item) {
  if (Number.isFinite(item.score)) return item.score;
  if (Number.isFinite(item.likes)) return item.likes;
  return 0;
}

/**
 * Extract per-ticker mention aggregates from normalized social items.
 *
 * Extraction is cashtag-driven: a ticker exists only where the configured
 * cashtag pattern (e.g. $ABCD) appears in an item's title or text. Bare-word
 * ticker matching is deliberately avoided — uppercase words collide with
 * ordinary English ("DD", "AI", "CEO") far too often.
 *
 * @param {Array} items Normalized social items (see tools/lib/social.mjs schema).
 * @param {object} extractionConfig `extraction` block of config/discovery-sources.json:
 *   { cashtagPattern, excludeTickers, minMentionsForCandidate, maxCandidatesPerScan }.
 * @returns {Array<{ticker, mentionCount, cashtagCount, distinctAuthors, totalEngagement,
 *   totalComments, subreddits, examplePosts}>} One aggregate per ticker, unsorted.
 */
export function extractTickerMentions(items, extractionConfig) {
  const pattern = new RegExp(extractionConfig.cashtagPattern, 'g');
  const excluded = new Set((extractionConfig.excludeTickers || []).map((ticker) => ticker.toUpperCase()));
  const byTicker = new Map();

  for (const item of items) {
    const haystack = `${item.title || ''}\n${item.text || ''}`;
    // One item counts once per ticker no matter how many times the cashtag repeats.
    const tickersInItem = new Set();
    for (const match of haystack.matchAll(pattern)) {
      const ticker = match[0].replace('$', '').toUpperCase();
      if (!excluded.has(ticker)) tickersInItem.add(ticker);
    }
    for (const ticker of tickersInItem) {
      if (!byTicker.has(ticker)) {
        byTicker.set(ticker, {
          ticker,
          mentionCount: 0,
          cashtagCount: 0,
          authors: new Set(),
          totalEngagement: 0,
          totalComments: 0,
          subreddits: new Set(),
          examplePosts: []
        });
      }
      const aggregate = byTicker.get(ticker);
      aggregate.mentionCount += 1;
      aggregate.cashtagCount += 1;
      if (item.author) aggregate.authors.add(item.author);
      aggregate.totalEngagement += itemEngagement(item);
      aggregate.totalComments += Number.isFinite(item.numComments) ? item.numComments : 0;
      if (item.subreddit) aggregate.subreddits.add(item.subreddit);
      aggregate.examplePosts.push({ title: item.title || '', url: item.url || '', engagement: itemEngagement(item) });
    }
  }

  return [...byTicker.values()].map((aggregate) => ({
    ticker: aggregate.ticker,
    mentionCount: aggregate.mentionCount,
    cashtagCount: aggregate.cashtagCount,
    distinctAuthors: aggregate.authors.size,
    totalEngagement: aggregate.totalEngagement,
    totalComments: aggregate.totalComments,
    subreddits: [...aggregate.subreddits],
    examplePosts: aggregate.examplePosts
      .sort((a, b) => b.engagement - a.engagement)
      .slice(0, 3)
  }));
}

/**
 * Rank ticker mentions into scan candidates.
 *
 * Mechanical ranking only: mention floor, then mention count, then engagement.
 * The triage skill applies the real screens (universe floor, pump pattern,
 * substance gate) on top of this list.
 */
export function rankDiscoveryCandidates(mentions, extractionConfig) {
  const minMentions = extractionConfig.minMentionsForCandidate ?? 3;
  const maxCandidates = extractionConfig.maxCandidatesPerScan ?? 10;
  return mentions
    .filter((mention) => mention.mentionCount >= minMentions)
    .sort((a, b) => b.mentionCount - a.mentionCount || b.totalEngagement - a.totalEngagement)
    .slice(0, maxCandidates);
}

/**
 * Render the processed markdown digest for a discovery scan.
 *
 * @param {object} input { date, candidates, itemCount, sourcesUsed, skippedSources, failures }
 * @returns {string} Markdown document.
 */
export function renderDiscoveryScanMarkdown({ date, candidates = [], itemCount = 0, sourcesUsed = [], skippedSources = [], failures = [] }) {
  const md = [
    `# Social Discovery Scan - ${date}`,
    '',
    '> All discovery output is Tier 3A lead-only. Ranked mentions are scan mechanics, not conclusions;',
    '> run the social-discovery-triage skill next (rules/10-discovery-and-venturesome-track.md).',
    '',
    `Posts scanned: ${itemCount}. Candidate tickers over the mention floor: ${candidates.length}.`,
    '',
    '## Ranked ticker mentions',
    '',
    '| Ticker | Mentions | Authors | Engagement | Comments | Subreddits | Top posts |',
    '|---|---:|---:|---:|---:|---|---|'
  ];

  for (const candidate of candidates) {
    const topPosts = candidate.examplePosts
      .map((post) => `[${(post.title || 'post').replaceAll('|', '-').slice(0, 60)}](${post.url})`)
      .join('<br>');
    md.push(`| ${candidate.ticker} | ${candidate.mentionCount} | ${candidate.distinctAuthors} | ${candidate.totalEngagement} | ${candidate.totalComments} | ${candidate.subreddits.join(', ')} | ${topPosts} |`);
  }
  if (!candidates.length) md.push('| _none over the mention floor_ | | | | | | |');

  if (sourcesUsed.length) {
    md.push('', '## Sources used', '', ...sourcesUsed.map((source) => `- ${source.source}: ${source.notes || 'collected'}`));
  }
  if (failures.length) {
    md.push('', '## Collection failures', '', ...failures.map((failure) => `- ${failure.source}: ${failure.error}`));
  }
  if (skippedSources.length) {
    md.push('', '## Skipped sources', '', ...skippedSources.map((skip) => `- ${skip.source}: ${skip.reason}`));
  }

  return md.join('\n');
}
