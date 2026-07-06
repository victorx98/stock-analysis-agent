# Implementation Plan: Social Discovery + Venturesome Track + Macro Overlay

Full approved plan: `/home/victor/.claude/plans/review-current-harness-framework-delegated-lampson.md`

## Stage 1: Social data foundation
**Goal**: Real X/Reddit posts via provider chains (twitterapi.io → TikHub → CSE; Reddit OAuth → TikHub); shared fetch cache; keyless degradation preserved.
**Success Criteria**: Keyless `npm run fetch:social -- --ticker HIMS` works with skips recorded; keyed run returns real posts with engagement; `npm test` green.
**Tests**: Normalizer fixtures (twitterapi/tikhub/reddit); keyless chains return `{items:[], skippedSources:[...]}` deterministically; cache round-trip + TTL expiry in temp dir.
**Status**: Complete

## Stage 2: Policy layer
**Goal**: rules/10 (venturesome track + hunting map), rules/11 (macro/geo), signal-policy.json additive keys, discovery-policy.json, thesis-red-team skill; AGENTS.md + rules 03/06/07 pointers.
**Success Criteria**: Docs internally consistent; existing gates unchanged (edgePolicy verbatim); smoke-test schema asserts pass.
**Tests**: signal-policy JSON schema asserts (riskTracks, venturesomePolicy, macroContextPolicy); discovery-policy schema asserts.
**Status**: Not Started

## Stage 3: Discovery funnel
**Goal**: `npm run discovery` → audited discovery/runs/<DATE>/ scan + triage scaffolds; social-discovery-triage + community-claim-verification skills; watchlist promotion tooling.
**Success Criteria**: Keyless discovery run end-to-end produces audited run + ranked scan; same-day rerun gets -02 suffix.
**Tests**: extractTickerMentions fixtures; create-discovery-run scaffold in temp dir; discovery-scope source inventory; upsertWatchlistEntry cases.
**Status**: Not Started

## Stage 4: Macro/geo collector
**Goal**: `npm run fetch:macro` → FRED series + macro RSS headlines → macro/ snapshot with staleness guard; keyless = RSS-only.
**Success Criteria**: Keyless exit 0 with RSS headlines; keyed populates series; rerun hits cache; pipeline records macro row.
**Tests**: summarizeFredSeries + filterMacroHeadlines fixtures; macro-watch.json schema; collector order assertion updated.
**Status**: Not Started

## Stage 5: Surface in artifacts + scorecard
**Goal**: social-analysis.md + macro-context.md templates; signal.json new blocks (riskTrack, ideaOrigin, socialSentiment, macroContext, venturesome); summary.html panels; scorecard ledger; rules/09 + synthesis skill updates.
**Success Criteria**: `npm run create:run` artifact set matches run-profile; build:index unaffected.
**Tests**: Template heading asserts; temp-run generation asserts new files + default signal fields.
**Status**: Not Started
