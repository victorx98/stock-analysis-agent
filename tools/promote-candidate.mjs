#!/usr/bin/env node
import './lib/env.mjs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { getArg, requireArg } from './lib/args.mjs';
import { exists, readJson, repoRelative, repoRoot, stockDir, writeJson } from './lib/fs-utils.mjs';
import { upsertWatchlistEntry } from './lib/watchlist.mjs';

/**
 * Promote a discovery candidate to the watchlist (idempotent).
 *
 * - Upserts config/watchlist.json with a provenance note (dedupes by ticker;
 *   re-promotion appends to notes instead of duplicating the entry).
 * - Creates the stocks/<TICKER>/ folder via init-ticker if missing.
 * - Marks the candidate as graduated in the discovery run's candidates.json.
 *
 * Usage:
 *   npm run promote:candidate -- --ticker ABCD --company "ABCD Corp" \
 *     --discovery-run discovery/runs/2026-07-05
 */

const ticker = requireArg('ticker').toUpperCase();
const company = requireArg('company');
const discoveryRun = getArg('discovery-run');

const date = new Date().toISOString().slice(0, 10);
const notes = discoveryRun
  ? `Added ${date} from social discovery run ${discoveryRun}.`
  : `Added ${date} from social discovery.`;

// 1. Watchlist upsert (pure helper keeps this idempotent).
const watchlistPath = path.join(repoRoot, 'config', 'watchlist.json');
const watchlist = await readJson(watchlistPath);
const updated = upsertWatchlistEntry(watchlist, { ticker, company, notes });
await writeJson(watchlistPath, updated);

// 2. Ticker folder scaffold if missing (reuses the standard initializer).
let initialized = false;
if (!(await exists(stockDir(ticker)))) {
  const init = spawnSync(process.execPath, [
    path.join(repoRoot, 'tools', 'init-ticker.mjs'),
    '--ticker', ticker,
    '--company', company
  ], { cwd: repoRoot, encoding: 'utf8', stdio: 'inherit' });
  if (init.status !== 0) {
    console.error(`init-ticker failed for ${ticker}; watchlist was still updated.`);
    process.exit(init.status || 1);
  }
  initialized = true;
}

// 3. Graduation bookkeeping in the discovery run's candidates.json.
let candidatesUpdated = false;
if (discoveryRun) {
  const candidatesPath = path.join(repoRoot, discoveryRun, 'candidates.json');
  if (await exists(candidatesPath)) {
    const candidates = await readJson(candidatesPath);
    const existing = (candidates.candidates || []).find((row) => String(row.ticker).toUpperCase() === ticker);
    if (existing) {
      existing.graduatedToWatchlist = true;
      if (existing.triageStatus === 'pending') existing.triageStatus = 'verify_deep_dive';
    } else {
      candidates.candidates = [
        ...(candidates.candidates || []),
        {
          ticker,
          company,
          mentionStats: {},
          communityClaims: [],
          pumpRiskFlags: [],
          triageStatus: 'verify_deep_dive',
          verificationRunPath: '',
          graduatedToWatchlist: true,
          rationale: notes
        }
      ];
    }
    await writeJson(candidatesPath, candidates);
    candidatesUpdated = true;
  } else {
    console.error(`Warning: ${candidatesPath} not found; watchlist updated without graduation bookkeeping.`);
  }
}

console.log(JSON.stringify({
  tool: 'promote-candidate',
  ticker,
  company,
  watchlistPath: repoRelative(watchlistPath),
  initialized,
  discoveryRun: discoveryRun || null,
  candidatesUpdated,
  notes
}, null, 2));
