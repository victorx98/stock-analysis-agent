# Discovery And Venturesome Track

## Purpose and principle

This rule adds two capabilities on top of the existing methodology:

1. A market-wide **discovery pipeline** that mines community sources (Reddit, X, forums) for candidate tickers and theses the watchlist does not cover yet.
2. A **venturesome track** that lets a high-asymmetry, partly-verified idea surface as an explicit research call earlier than the standard track would allow — under added controls, never under relaxed evidence standards.

The core principle that makes boldness safe:

> **A claim is bound to its current best evidence, not to its origin. An idea born on social media is not tainted; a claim whose only support is social media is.**

The existing gates stay verbatim and binding (`config/signal-policy.json` `edgePolicy.gates`):

- `tier3AloneMaxInfluence: "watch_item"` — a claim resting only on Tier 3 sources can never move a signal.
- `signalDriverRequires: "Primary evidence, directly observed public data, or multiple independent reputable sources."`

What the venturesome track relaxes is **patience** (acting on `partly_verified` magnitude/timing instead of waiting for full verification), the **valuation-classification bar** (an asymmetry ratio can substitute for a completed `severely_undervalued` classification), and **size/coverage tolerance** (small neglected names are in scope by design). What it adds in exchange: an asymmetry floor, a confidence cap, dated kill-triggers with default actions, and a mandatory red-team pass.

As `rules/06-signal-methodology.md` puts it: "Aggressive means decisive and opportunity-seeking, not reckless or unsupported."

## Market-wide discovery pipeline

Flow: **scan → triage → verify → graduate**.

1. **Scan** (`npm run discovery`): collectors pull trending posts from configured subreddits and X queries into `discovery/runs/<DATE>/` (never overwrite; same `-02` suffix rule as ticker runs). All scan output is Tier 3A lead-only by definition.
2. **Triage** (skill `social-discovery-triage`): rank candidate tickers, apply the anti-hype screens, extract the community's checkable claims, and name the mispricing mechanism. Thresholds live in `config/discovery-policy.json`; this rule states the norms:
   - **Universe floor**: US-listed, market cap above the configured floor, average daily dollar volume above the configured floor. Names below the floor are recorded and dropped — that is where pump risk concentrates and position exit is hardest.
   - **Pump-suspect screen** (hard exclusion, always recorded): small cap/low float AND sharp multi-day price spike AND mention-velocity spike AND no identifiable Tier 1/Tier 2 information event in the window. The *conjunction* is required — small or fast-moving alone never excludes, because genuinely neglected small caps are the hunting ground.
   - **Substance gate**: a candidate needs at least the configured number of *checkable claims* (a claim referencing a document, number, contract, named counterparty, product, or dataset) from independent authors. Price talk, targets, rockets, and gain screenshots count zero.
   - **Mispricing-mechanism test**: name at least one mechanism from the closed list (`forced_selling`, `coverage_neglect`, `complexity_discount`, `narrative_overhang`, `information_latency`, `positioning`), each with an observable test. No nameable mechanism → label `crowd_momentum_only`, cap at monitor list. An undervaluation thesis needs a reason the marginal seller is wrong; "it is going up" is not one.
3. **Verify** (skill `community-claim-verification`): decompose the community thesis into atomic claims, verify each against primary routes, hunt adjacent overlooked facts, and write the dossier. Claim statuses reuse the `edgePolicy` lifecycle verbatim (`unverified_lead → partly_verified → verified_edge / disproved / monitor_only`).
4. **Graduate**: promotions (capped per cycle in `config/discovery-policy.json`) are appended to `config/watchlist.json` with a provenance note naming the discovery run, mechanism, and dossier path. Promotion only queues a standard per-ticker analysis run — it never asserts value by itself. Every promoted ticker still goes through the full standard workflow before any signal exists.

**Regret log**: each discovery run records the top rejected tickers with reasons; the next cycle re-checks their price and news. Over-conservative filtering is the symmetric error to pump-chasing and must be caught the same way.

## Venturesome qualification gates

A run may set `riskTrack: "venturesome"` on a directional signal only when **all** of the following hold:

1. **Verified-direction gate**: the edge status of the variant view is at least `partly_verified`, and the *direction* of the call is justifiable from the verified subset alone — claims already upgraded with primary evidence, plus valuation math on primary financials. Unverified claims may widen the bull case or shift scenario weights (exactly what `rules/06` already permits for `partly_verified`), but must not be load-bearing for direction.
2. **Asymmetry floor**: bull-case upside to bear-case downside ratio of at least the configured minimum (default 3:1), computed from the bear/base/bull ranges `rules/08` already requires in `valuation-analysis.md`. The bear-case downside must be bounded by verified facts (net cash, hard assets, contracted backlog) — not by hope. Rationale for 3:1: the bet breaks even near a 25% hit rate, which forces honest scenario math; 2:1 admits most volatile stocks, 5:1 admits almost nothing.
3. **Named mechanism**: a live mispricing mechanism with its observable test (from triage or the run's own work).
4. **Full minimum evidence**: every `rules/06` minimum-evidence rule met without exception — ≥1 primary source, ≥3 independent evidence items, contrary evidence, invalidation triggers, valuation/leadership/insider assessed or documented missing, clear horizon.
5. **Red-team pass**: completed with verdict `thesis_survives` (below).

## Venturesome constraints

When `riskTrack` is `venturesome`:

- **Allowed signals**: `buy_watch`, `sell_watch`, `hold_neutral`, `insufficient_evidence` only. Strong labels are excluded — `rules/06` reserves them for cases "strongly supported by primary evidence", which a partly-verified thesis cannot meet by definition. When verification completes, the track flips to `standard` and strong labels unlock.
- **Confidence cap**: maximum `medium`, default `low`. `medium` requires at least one load-bearing claim at `verified_edge`.
- **Kill-triggers with dates**: every invalidation trigger carries a `checkBy` date and a `defaultAction` (`downgrade`, `drop_to_monitor`, or `close_thesis`). The first checkpoint is at most 90 days out (one earnings cycle — the natural arrival cadence of new primary evidence), and all dates fall within the stated horizon. **If a date passes without confirmation, the default action executes.** Silence kills the thesis, not the kill.
- **Risk-budget note**: a mandatory plain-English `riskBudgetNote` stating the worst verified-fact-bounded downside, the liquidity constraint (average daily dollar volume), and that total loss is possible. Generic framing only — no portfolio percentages or position sizes, per the research-only mission in `AGENTS.md`.
- **Concurrency cap**: at most the configured number of venturesome tickers at once (default 5). Each one must be re-reviewed on the run cadence; the cap is a capacity bound, not a conviction statement.

## Mandatory red-team pass

Required whenever any of these hold:

- `riskTrack` is `venturesome`;
- the draft signal is `strong_buy_watch` or `strong_sell_watch`;
- any edge hypothesis carries `signalInfluence: "signal_driver"`.

Sequence: after the draft `decision-brief.md`, before `signal.json` is finalized. Use the `thesis-red-team` skill; write findings to `red-team.md` in the run folder. Verdicts:

- `thesis_survives` — the call ships as drafted.
- `downgrade_required` — confidence or signal moves down one notch before shipping.
- `thesis_killed` — no venturesome signal ships; record the idea in `edge-lab.md` as `disproved` or `monitor_only` with the killing evidence.

The drafting analysis must accept or rebut every red-team finding, with evidence, in the decision brief's "Red-team summary" section.

## Overlooked-fact hunting map

The alpha in community theses is usually **adjacent to** the claim, not in it. For every document opened during verification, run the relevant rows of this map — hunting both confirming and disconfirming facts. This map applies to ALL edge-lab work, not only community candidates (it extends the "Edge extraction pass" in `rules/03-sec-filings-analysis.md` beyond SEC documents).

| Where | What hides there | How to check | Why the market misses it | Tier |
|---|---|---|---|---|
| 10-K/10-Q footnotes | Revenue-recognition changes, contingencies, purchase commitments, customer concentration, related-party items | Diff footnotes vs prior year | Nobody reads footnotes at small caps | 1 |
| Segment + geographic mix | A small segment compounding inside a flat consolidated line; geography shifts | Segment note math over 4-8 quarters | Headline numbers hide mix | 1 |
| Off-balance-sheet | Leases, guarantees, VIEs, factoring | Commitments note + MD&A | Requires assembling scattered notes | 1 |
| Tax footnote | NOL carryforwards, valuation-allowance reversals | Check Section 382 limits before crediting NOLs | Tax notes are skipped as boilerplate | 1 |
| Hidden assets | Real estate at historical cost, equity stakes, licenses, spectrum | Property/investment footnotes; sum-of-the-parts | Book value understates market value | 1 |
| 8-K exhibit index | Material contracts (EX-10.x), amended credit agreements with covenant detail | Read the exhibit, not the headline | Headlines omit the terms | 1 |
| DEF 14A | Changed incentive metrics, pledging, related-party deals | Compare comp metrics vs prior year | What management is newly paid for predicts strategy | 1 |
| Form 4 clusters | ≥3 insiders open-market buying (code P) within ~90 days, especially post-drawdown | Distinguish from grants/withholding per `rules/02` check 8 | Cluster buys drown in routine filings | 1 |
| 13D/13G + index events | Activist stakes; index exclusion/rebalance (an observable forced-selling mechanism) | Index announcements; 13F/N-PORT changes | Flow-driven selling is not fundamental | 1 |
| Shelf/warrant/convert overhang | Dilution overhang — or its expiry as a catalyst | S-1/S-3/424B, warrant/convert footnotes | Expiry of a known overhang goes unnoticed | 1 |
| Regulatory dockets | FDA AdComm calendars/CRLs, FCC/FERC/EPA/state PUCs, PACER/CourtListener | Search the docket, not the news | Docket latency beats press releases | 1 |
| clinicaltrials.gov | Status/endpoint/enrollment changes | Compare registry snapshots | Registry updates precede press releases | 1 (directly observed) |
| Government contract databases | Award size vs revenue base | USAspending.gov, SAM.gov, DoD announcements | Award data is public but unaggregated | 1 |
| Patents | Assignee filing velocity, new domains, inventor moves | USPTO/Google Patents assignee search | Interpretation needed; filing ≠ product | directly observed; interpretation 3A |
| Job postings | New products/geographies, or freezes | Careers pages, posting aggregators | Lead-only; must corroborate | 3A |
| Counterparty filings | Suppliers/customers naming the company; import/export manifests | The counterparty's 10-K/calls; manifest datasets as leads | Second-order reading is rare | counterparty SEC filings 1; manifests 3A |
| Short interest / borrow | Crowded shorts against improving fundamentals | FINRA short interest; borrow rates | Positioning is not fundamentals (extends `rules/05` perception-mismatch checks) | directly observed |
| App/web/foot-traffic proxies | Rank velocity vs reported KPIs | Store ranks, traffic estimates | Lead-only; noisy proxies | 3A |

**Coverage gates**: a venturesome candidate must document checks on at least 6 map locations relevant to its business type, at least 3 of them Tier 1, in the dossier or `edge-lab.md`. Standard runs should hit at least 2 (the spirit of done-checklist item 9). **Materiality floor**: an overlooked fact is edge-worthy only if it plausibly moves base-case value by ~15% or more, or changes survivability; below that it is at most a `watch_item`. (15% is roughly half the severe-undervaluation bar in `rules/08` — two such facts can flip a classification.)

## Prohibitions

The venturesome track never:

- relaxes source tiers or the `edgePolicy` gates;
- issues any signal on a `pump_suspect` name;
- cites the community post itself as supporting evidence — only the primary documents found through it;
- skips prior-thesis review, contrary evidence, or invalidation triggers;
- presents any output as personalized financial advice or position sizing.

## Self-correction and scoring

Every venturesome call is graded in the calls ledger (`scorecard/calls-ledger.json`, see `rules/09-prior-thesis-review.md`): did kill-triggers fire on schedule, was the bear bound honest, did the named mechanism play out, and did the red-team verdict match the outcome.

**Self-correction rule**: if the venturesome hit rate falls below 30% over a rolling 10-call window, tighten the gates (raise the asymmetry floor to 4:1 or require `verified_edge` for direction). If it exceeds 60% with kill-trigger compliance ≥90%, cautiously widen (raise the promotion cap by one). The 30% floor is the 3:1 breakeven (~25%) plus margin — the policy grades itself with the same math it bets with.
