---
name: social-discovery-triage
description: Turn a raw market-wide social scan (Reddit/X trending tickers) into a ranked, anti-hype-filtered candidate list with extracted community claims and a named mispricing mechanism. Never produces signals; produces candidates for community-claim-verification.
---

# Social Discovery Triage

## Procedure

1. Read `rules/02-source-quality.md` and `rules/10-discovery-and-venturesome-track.md`. Load thresholds from `config/discovery-policy.json` — the numbers below live there, not here.
2. Read the newest scan artifacts under `discovery/runs/<DATE>/` and `discovery/data/processed/` (list them in "Scan inputs reviewed"). Where available, compare against prior scans to compute mention velocity (last-7-day mentions vs trailing 28-day weekly average).
3. For each ranked ticker, apply the screens **in this order** (cheap filters first), recording every exclusion in the triage file:
   1. **Universe floor**: US-listed, market cap and average daily dollar volume above `universeFloor`. Get quick numbers via `npm run fetch:info -- --ticker X` / `npm run fetch:market -- --ticker X` or an existing profile. Below floor → `rejected_noise` with reason.
   2. **Pump-suspect pattern** (hard exclusion): ALL of — small cap/low float per `pumpSuspectPattern`, price up ≥ the configured % in 5 sessions, mention velocity ≥ the configured multiple, AND no Tier 1/2 information event in the window. Label `pump_suspect`; never analyze further; log the pattern matched.
   3. **Substance gate**: count *checkable claims* (referencing a document, number, contract, named counterparty, product, or dataset) from independent authors. Below `substanceGate` minimums → `rejected_noise` ("no verifiable substance"). Price talk, targets, rockets, and gain screenshots count zero.
   4. **Account-quality flags** (soft — reduce score, never exclude alone): author accounts young or single-ticker; near-duplicate text across ≥3 posts → `coordinated_language`; engagement shape anomalies (high score, few organic comments).
4. **Claim extraction**: for survivors, write the community thesis as a claim table — each claim verbatim (with link), labeled with the `rules/00-operating-principles.md` taxonomy: `fact` (checkable), `interpretation`, or `assumption`. Note any source the post itself cites.
5. **Mispricing-mechanism test**: name at least one mechanism from `mispricingMechanisms` (forced_selling, coverage_neglect, complexity_discount, narrative_overhang, information_latency, positioning) with an *observable test* for it. No nameable mechanism → `crowd_momentum_only`, cap at monitor list. The crowd being loud is not a reason the market is wrong.
6. **Score 0-10** (0-2 each): substance/checkability of claims; mechanism observability; verifiability against Tier 1 routes; downside-boundedness hints (net cash, hard assets, liquidity); crowd quality (independent authors, evident domain expertise).
7. **Decide**: `verify_deep_dive` (score ≥ `promotion.minScore`, no pump flag, mechanism named — capped at `promotion.maxPerCycle` per cycle, best first); `watch_only` (mid scores); `rejected_noise` (low); `pump_suspect` (pattern). Depth on few names beats breadth: the cap forces ranking discipline.
8. For each `verify_deep_dive` candidate: append it to `config/watchlist.json` via `npm run promote:candidate -- --ticker X --company "Name" --discovery-run discovery/runs/<DATE>` (auto-promotion with provenance note). Then hand off to the `community-claim-verification` skill.
9. **Regret log**: re-check the prior cycle's top rejected tickers (price/news since); record whether the rejection still looks right.
10. Fill `discovery-triage.md` and `candidates.json` in the run folder completely.

## Output checklist

- Scan window, files read, and volume statistics.
- Universe-floor and pump-suspect exclusions with the pattern matched.
- Per-candidate claim table: verbatim claims + links + fact/interpretation/assumption labels.
- Named mispricing mechanism + observable test per candidate.
- Score breakdown (5 factors) per candidate.
- Triage decisions with promotion cap respected.
- Watchlist promotions executed with provenance notes.
- Regret-log review of the prior cycle's rejects.
- `candidates.json` updated (triageStatus, communityClaims, pumpRiskFlags, rationale per candidate).
