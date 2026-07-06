#!/usr/bin/env node
import './lib/env.mjs';
import path from 'node:path';
import { getArg } from './lib/args.mjs';
import { nextDatedDir, repoRelative, repoRoot, todayIso, writeJson, writeText } from './lib/fs-utils.mjs';
import { createInitialDiscoveryRunMetadata, initializeRunAudit } from './lib/run-audit.mjs';

/**
 * Scaffolds a market-wide discovery run folder under discovery/runs/<DATE>/
 * with the agent-fillable triage artifacts. Mirrors create-run-analysis.mjs
 * for ticker runs; the workflow is defined in
 * rules/10-discovery-and-venturesome-track.md.
 */

const requestedDate = getArg('date') || todayIso();
const runDir = await nextDatedDir(path.join(repoRoot, 'discovery', 'runs'), requestedDate);
const runDate = path.basename(runDir); // May carry an -02 suffix on same-day reruns.

// Agent-filled triage worksheet (see social-discovery-triage skill).
await writeText(path.join(runDir, 'discovery-triage.md'), `# Social Discovery Triage - ${runDate}

> All inputs are Tier 3A lead-only sources (rules/02, rules/10). Nothing in this file is decision-grade
> evidence; promoted candidates still require a full per-ticker verification run before any signal exists.

## Scan inputs reviewed

- TBD (list the scan files under discovery/data/ actually read, with dates)

## Noise / pump filter

| Ticker | Universe floor check (mcap / ADDV) | Pump-pattern flags | Coordinated-language flags | Result |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | TBD |

## Candidate tickers

| Ticker | Mentions | Community thesis claims (verbatim + links) | Claim labels (fact/interpretation/assumption) | Mispricing mechanism + observable test | Score (0-10) | Triage status | Rationale |
|---|---:|---|---|---|---:|---|---|
| TBD | TBD | TBD | TBD | TBD | TBD | pending | TBD |

## Rejected as noise

- TBD (ticker, reason, pattern matched)

## Regret log

- Prior cycle rejects re-checked: TBD (ticker, prior reason, what happened since)

## Open questions

- TBD
`);

// Machine-readable candidate state consumed by verification and promotion tooling.
await writeJson(path.join(runDir, 'candidates.json'), {
  scanDate: runDate,
  candidates: []
});

// Hub summary for the discovery cycle; collection notes are injected by run-audit.
await writeText(path.join(runDir, 'discovery-brief.md'), `# Social Discovery Brief - ${runDate}

## Plain-English summary

TBD - what the community is excited about this cycle and whether any of it survived triage.

## Scan statistics

TBD - posts scanned, tickers over the floor, candidates promoted/monitored/dropped.

## Promoted candidates

| Ticker | Mechanism | Dossier | Verification run | Graduated to watchlist |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | TBD |

## Monitor list

- TBD

## Collection and Tooling Notes

- Collection tools have not been run for this run folder yet.

## Research-only disclaimer

This document supports research only. It is not investment advice, an offer, or a solicitation.
`);

// Initialize the audit trail (writes run-metadata.json + source-inventory.md,
// and refreshes the Collection and Tooling Notes section of the brief).
await initializeRunAudit(runDir, createInitialDiscoveryRunMetadata({ runDate }));

console.log(JSON.stringify({
  tool: 'create-discovery-run',
  scope: 'discovery',
  runDate,
  runDir: repoRelative(runDir),
  sourceFiles: [
    repoRelative(path.join(runDir, 'discovery-triage.md')),
    repoRelative(path.join(runDir, 'candidates.json')),
    repoRelative(path.join(runDir, 'discovery-brief.md'))
  ]
}, null, 2));
