import './env.mjs';
import { round } from './indicators.mjs';
import { cachedFetchJson } from './fetch-cache.mjs';

/**
 * Macro data helpers: FRED series fetch/summarize and macro-topic RSS filtering.
 *
 * FRED contract (verified): GET https://api.stlouisfed.org/fred/series/observations
 * with series_id, api_key, file_type=json, observation_start. Response:
 * { observations: [{ date: "YYYY-MM-DD", value: "4.40" }] } — `value` is a
 * STRING and missing observations are "." (weekends/holidays for daily series).
 * FRED keys are free: https://fred.stlouisfed.org/docs/api/api_key.html
 */

const FRED_BASE = 'https://api.stlouisfed.org/fred/series/observations';

// Direction epsilon: 3-month moves smaller than this count as "flat".
const FLAT_EPSILON = 1e-9;

/**
 * Fetch raw observations for one FRED series (cached ~12h by default —
 * macro series update at most daily).
 *
 * @param {string} seriesId FRED series id (e.g. DGS10, CPIAUCSL).
 * @param {object} options apiKey (required), observationStart (default ~15 months back),
 *   fetcher/cacheTtlMs/cacheDir as elsewhere.
 * @returns {Promise<{sourceUrl: string, observations: Array<{date, value}>}>}
 *   sourceUrl has the api_key redacted and is safe to record.
 */
export async function fetchFredSeries(seriesId, {
  apiKey,
  observationStart,
  fetcher = fetch,
  cacheTtlMs = 12 * 60 * 60 * 1000,
  cacheDir
} = {}) {
  if (!apiKey) throw new Error('FRED_API_KEY is not set.');
  const url = new URL(FRED_BASE);
  url.searchParams.set('series_id', seriesId);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('file_type', 'json');
  url.searchParams.set('sort_order', 'asc');
  // Default window: enough history for a 12-month change with monthly series.
  url.searchParams.set('observation_start', observationStart || dateMonthsAgo(15));

  const { data } = await cachedFetchJson(url, {
    fetcher,
    ...(cacheTtlMs !== undefined ? { ttlMs: cacheTtlMs } : {}),
    ...(cacheDir ? { dir: cacheDir } : {})
  });
  if (!Array.isArray(data.observations)) {
    throw new Error(`FRED response missing observations for ${seriesId}: ${JSON.stringify(data).slice(0, 200)}`);
  }
  const redacted = new URL(url.toString());
  redacted.searchParams.set('api_key', '<redacted>');
  return { sourceUrl: redacted.toString(), observations: data.observations };
}

/** ISO date N months before today (approximate month = 30 days is avoided; real month math). */
function dateMonthsAgo(months) {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

/** ISO date N days before a given ISO date. */
function dateDaysBefore(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/**
 * Summarize one FRED series into a snapshot row.
 *
 * Changes use CALENDAR lookback (last observation at or before latest-N days),
 * not array offsets, because series mix daily and monthly frequencies.
 * `changeMode` from config: 'delta' (rates/yields — arithmetic change in
 * points) or 'pct' (indexes like CPI/WTI — percent change; 12m pct of CPI is
 * the YoY inflation rate).
 *
 * @param {object} seriesConfig { id, label, category, changeMode } from config/macro-watch.json.
 * @param {Array<{date, value}>} observations Raw FRED observations ("." values are dropped).
 * @returns {{id, label, category, changeMode, latestDate, latestValue, change1m, change3m, change12m, direction}}
 */
export function summarizeFredSeries(seriesConfig, observations) {
  const valid = (observations || [])
    .map((obs) => ({ date: obs.date, value: Number(obs.value) }))
    .filter((obs) => obs.date && obs.value !== null && Number.isFinite(obs.value))
    .sort((a, b) => a.date.localeCompare(b.date));

  const base = {
    id: seriesConfig.id,
    label: seriesConfig.label || seriesConfig.id,
    category: seriesConfig.category || '',
    changeMode: seriesConfig.changeMode || 'delta',
    latestDate: null,
    latestValue: null,
    change1m: null,
    change3m: null,
    change12m: null,
    direction: 'unknown'
  };
  if (!valid.length) return base;

  const latest = valid.at(-1);

  // Last observation at or before the calendar lookback target.
  const valueAtOrBefore = (targetDate) => {
    for (let index = valid.length - 1; index >= 0; index -= 1) {
      if (valid[index].date <= targetDate) return valid[index].value;
    }
    return null;
  };

  const change = (days) => {
    const previous = valueAtOrBefore(dateDaysBefore(latest.date, days));
    if (previous === null) return null;
    if (base.changeMode === 'pct') {
      if (previous === 0) return null;
      return round(((latest.value - previous) / previous) * 100);
    }
    return round(latest.value - previous);
  };

  const change3m = change(90);
  return {
    ...base,
    latestDate: latest.date,
    latestValue: latest.value,
    change1m: change(30),
    change3m,
    change12m: change(365),
    direction: change3m === null || Math.abs(change3m) <= FLAT_EPSILON
      ? (change3m === null ? 'unknown' : 'flat')
      : (change3m > 0 ? 'rising' : 'falling')
  };
}

/**
 * Filter RSS headlines down to configured macro/geopolitical topics.
 *
 * @param {Array} rssItems Items from fetchRssFeed (title/description/url/source).
 * @param {Array<{name, keywords}>} rssTopics Topic keyword lists (case-insensitive).
 * @returns {Array} Matching items, each annotated with `matchedTopics: string[]`.
 */
export function filterMacroHeadlines(rssItems, rssTopics) {
  const results = [];
  for (const item of rssItems || []) {
    const haystack = `${item.title || ''} ${item.description || ''}`.toLowerCase();
    const matchedTopics = (rssTopics || [])
      .filter((topic) => (topic.keywords || []).some((keyword) => haystack.includes(keyword.toLowerCase())))
      .map((topic) => topic.name);
    if (matchedTopics.length) results.push({ ...item, matchedTopics });
  }
  return results;
}

/** Format a change cell for the snapshot table. */
function changeCell(summary, value) {
  if (value === null || value === undefined) return 'n/a';
  const suffix = summary.changeMode === 'pct' ? '%' : '';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value}${suffix}`;
}

/**
 * Render the shared macro context snapshot markdown (machine-collected inputs
 * for the agent-written monthly brief; see rules/11-macro-geo-context.md).
 */
export function renderMacroContextMarkdown({ date, series = [], headlines = [], geopoliticalWatchItems = [], skippedSources = [], failures = [] }) {
  const md = [
    `# Macro Context Snapshot - ${date}`,
    '',
    '> Machine-collected inputs for the monthly macro regime brief (rules/11-macro-geo-context.md).',
    '> Context for scenario weights only — never a signal upgrade on its own.',
    '',
    '## Indicator snapshot',
    '',
    '| Series | Indicator | Category | Latest | Date | 1m | 3m | 12m | Direction |',
    '|---|---|---|---:|---|---:|---:|---:|---|'
  ];

  for (const row of series) {
    md.push(`| ${row.id} | ${row.label} | ${row.category} | ${row.latestValue ?? 'n/a'} | ${row.latestDate ?? 'n/a'} | ${changeCell(row, row.change1m)} | ${changeCell(row, row.change3m)} | ${changeCell(row, row.change12m)} | ${row.direction} |`);
  }
  if (!series.length) md.push('| _no series collected_ | | | | | | | | |');

  md.push('', '## Geopolitical headlines', '');
  if (headlines.length) {
    md.push('| Topic(s) | Headline | Source | Link |', '|---|---|---|---|');
    for (const headline of headlines) {
      md.push(`| ${headline.matchedTopics.join(', ')} | ${(headline.title || '').replaceAll('|', '-')} | ${headline.source || ''} | [Link](${headline.url}) |`);
    }
  } else {
    md.push('- No topic-matching headlines in the collected feeds.');
  }

  md.push('', '## Geopolitical watch items', '', ...geopoliticalWatchItems.map((item) => `- ${item}`));

  if (failures.length) {
    md.push('', '## Collection failures', '', ...failures.map((failure) => `- ${failure.source}: ${failure.error}`));
  }
  if (skippedSources.length) {
    md.push('', '## Skipped sources', '', ...skippedSources.map((skip) => `- ${skip.source}: ${skip.reason}`));
  }

  return md.join('\n');
}
