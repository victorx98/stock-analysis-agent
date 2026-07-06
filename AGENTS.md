# AGENTS.md - Long-Term Stock Analysis Framework

## Mission

Use this repository to run repeatable, source-backed, long-term stock analysis. For each stock, continuously collect SEC filings, trusted news, broad lead sources, market data, and prior analysis artifacts. Synthesize them into a plain-English investment research brief focused on one practical question: does this stock offer an attractive chance to make money over the chosen time horizon, after accounting for downside risk?

This is research support only. Do not present any output as personalized financial advice. Do not imply certainty about future stock prices. Always show evidence, uncertainty, and downside risks.

Write for a smart reader without a finance background. Be direct about the money-making path, the money-losing path, the non-consensus ideas that may create an edge, and the evidence that would change the call. Do not default to neutral language when evidence supports a directional signal.

## Repository map

- `config/`: watchlist, trusted sources, signal thresholds, run defaults.
- `rules/`: detailed operating rules for data collection, source quality, SEC analysis, catalyst analysis, technical trend analysis, valuation, CEO/leadership review, prior-thesis review, signals, and output format.
- `.agents/skills/`: reusable Codex skills for recurring workflows.
- `tools/`: Node.js tools for collection, normalization, run scaffolding, and summary updates.
- `index.html`: local browser entry point for the stock summary directory.
- `stocks/<TICKER>/`: persistent storage for one company.
- `stocks/<TICKER>/summary.html`: latest visual research summary and next-run watchlist.
- `stocks/<TICKER>/runs/YYYY-MM-DD/`: artifacts generated for a specific run.
- `discovery/runs/YYYY-MM-DD/`: market-wide social discovery scans, triage, and candidate dossiers (gitignored data).
- `macro/`: shared macro/geopolitical snapshots and the monthly macro regime brief (gitignored data).
- `scorecard/`: append-only calls ledger and realized-performance roll-up (gitignored data).

## Required rule loading

Before doing any stock analysis, read these files in order:

1. `rules/00-operating-principles.md`
2. `rules/01-data-collection.md`
3. `rules/02-source-quality.md`
4. `rules/03-sec-filings-analysis.md`
5. `rules/04-news-and-catalyst-analysis.md`
6. `rules/05-market-trend-analysis.md`
7. `rules/11-macro-geo-context.md`
8. `rules/08-valuation-and-leadership.md`
9. `rules/09-prior-thesis-review.md`
10. `rules/10-discovery-and-venturesome-track.md`
11. `rules/06-signal-methodology.md`
12. `rules/07-output-standards.md`

Use relevant skills from `.agents/skills/` when the task matches their descriptions.

## Standard workflow for a ticker run

1. Identify the ticker and company name.
2. Verify the ticker folder exists under `stocks/<TICKER>/`. If it does not, run:

   ```bash
   npm run init:ticker -- --ticker <TICKER> --company "<Company Name>"
   ```

3. Run the collection pipeline:

   ```bash
   npm run pipeline -- --ticker <TICKER>
   ```

4. Inspect the generated run folder under `stocks/<TICKER>/runs/<RUN_DATE>/`.
5. Read prior `stocks/<TICKER>/summary.html`, prior `signal.json`, prior `decision-brief.md`, prior `edge-lab.md`, and prior watch items before making a new conclusion.
6. Evaluate whether earlier judgments were accurate, inaccurate, early, late, or still untested; explain why and record lessons in `thesis-review.md`.
7. Analyze SEC filings, news, fundamentals, catalysts, risks, valuation model fit, CEO/leadership quality, recent management stock transactions, company buybacks, and market trend metrics.
8. Build `edge-lab.md`: map the consensus view, search broad lead sources for neglected or initially odd hypotheses, then verify or disprove them before synthesis.
9. Produce a final run brief in `decision-brief.md` and update `summary.html` only after evidence review, using the canonical summary template/style and including a historical trend summary, prior-judgment reflection, edge-lab summary, and end-of-report source appendix.
10. Run `npm run build:index` to refresh the local, ignored `index-data.js` directory data used by root `index.html`.

## Market-wide discovery workflow

To hunt for candidates beyond the watchlist (full policy in `rules/10-discovery-and-venturesome-track.md`):

1. Run the discovery pipeline:

   ```bash
   npm run discovery
   ```

   This scaffolds `discovery/runs/<RUN_DATE>/` and scans the subreddits and X queries configured in `config/discovery-sources.json`.

2. Run the `social-discovery-triage` skill on the run folder: apply the universe floor, pump-suspect, and substance screens from `config/discovery-policy.json`; extract community claims; name a mispricing mechanism; fill `discovery-triage.md` and `candidates.json`.
3. For each `verify_deep_dive` candidate, promote it (idempotent watchlist upsert + ticker scaffold):

   ```bash
   npm run promote:candidate -- --ticker <TICKER> --company "<Company Name>" --discovery-run discovery/runs/<RUN_DATE>
   ```

4. Run the `community-claim-verification` skill: verify claims against primary sources, hunt adjacent overlooked facts via the rules/10 hunting map, write the dossier, then run the standard per-ticker workflow above.
5. Author the cycle's discovery report under `reports/<RUN_DATE>-social-discovery.html` with detail pages per `rules/07-output-standards.md`.

## Evidence rules

- Prefer primary sources: SEC filings, company investor relations, earnings releases, call transcripts, regulatory releases, and official macro data.
- Use reputable financial journalism as secondary context, not as sole proof.
- Use forums, social posts, niche blogs, job postings, patents, reviews, and obscure datasets only as lead sources for edge hypotheses until corroborated.
- Mark unsourced claims as assumptions or remove them.
- Do not use social media, forums, rumors, or anonymous commentary as decision-grade evidence unless clearly labeled as sentiment/noise.
- Record disproved or abandoned edge hypotheses in `edge-lab.md` so future runs do not repeat weak ideas.
- When sources conflict, explain the conflict and favor primary documents.
- Keep direct quotes short and cite file paths or URLs.

## Signal rules

A signal is not a trade order. It is a research classification. Use only these signal labels:

- `strong_buy_watch`
- `buy_watch`
- `hold_neutral`
- `sell_watch`
- `strong_sell_watch`
- `insufficient_evidence`

Every signal also carries a `riskTrack` (`standard` or `venturesome`). The venturesome track surfaces high-asymmetry, partly-verified ideas earlier under added controls — qualification gates, a confidence cap, dated kill-triggers, and a mandatory red-team pass — defined in `rules/10-discovery-and-venturesome-track.md`. It never relaxes source tiers or evidence gates.

Every signal must include:

- time horizon
- confidence level
- evidence summary
- contrary evidence
- edge hypothesis status and signal influence
- invalidation triggers
- risks and missing information
- suggested next data to collect

## Folder and artifact rules

For each run date, preserve raw data and derived artifacts. Never overwrite prior run folders. If rerunning on the same date, append a run suffix such as `YYYY-MM-DD-02`.

Each `stocks/<TICKER>/runs/<RUN_DATE>/` folder should contain:

- `run-metadata.json`
- `source-inventory.md`
- `sec-filings.md`
- `news-digest.md`
- `market-trend.md`
- `fundamental-notes.md`
- `valuation-analysis.md`
- `leadership-analysis.md`
- `insider-and-buybacks.md`
- `thesis-review.md`
- `risk-register.md`
- `edge-lab.md`
- `social-analysis.md`
- `macro-context.md`
- `signal.json`
- `decision-brief.md`
- `watchlist-next-run.md`
- `red-team.md` (required only for venturesome-track calls, strong signals, or signal-driving edges; see `rules/10-discovery-and-venturesome-track.md`)

For any market-wide, sector-wide, thematic, or other non-single-ticker HTML report under `reports/`, the top-level report must be a navigable summary page. For each section whose conclusion depends on collected sources, computed data, searched material, or other artifacts, create a linked section-detail HTML page under a report-specific subdirectory. The detail page must show the material used, source tier or artifact origin, how it supports the section conclusion, what would change the conclusion, and any material missing inputs. Link each detail page directly from its corresponding section in the top-level report.

## Engineering expectations

- Use Node.js 20+.
- Prefer dependency-free tools unless a dependency materially improves reliability.
- If a workflow, source extraction, formatting step, or report update is likely to be reused, make or extend a shared tool under `tools/` or `tools/lib/` instead of repeating manual one-off logic.
- Reuse existing shared tools and registries before adding new scripts; keep common collectors in `tools/lib/collection-tools.mjs` so pipeline behavior, run metadata, and source inventory stay aligned.
- Run `npm test` after editing tools.
- Run `npm run lint` if you add lint tooling.
- Keep scripts idempotent where possible.
- Do not commit API keys, downloaded paywalled content, or personal brokerage data.

## Done means

A stock analysis run is complete only when:

1. Raw data was collected or missing data was explicitly documented.
2. Source quality was assessed.
3. SEC filing changes and risk factors were reviewed where available.
4. News and catalysts were categorized by materiality.
5. Valuation was assessed using model(s) appropriate to the company's industry, business type, and lifecycle, or missing valuation data was explicitly documented.
6. CEO/leadership quality was assessed from sourced evidence, or missing leadership data was explicitly documented.
7. Recent management-team stock sales/purchases and company stock buybacks were reviewed, or missing transaction/repurchase data was explicitly documented.
8. Prior conclusions, invalidation triggers, and watch items were reviewed for accuracy and lessons learned.
9. At least one non-consensus edge hypothesis was attempted, verified or disproved where possible, and recorded in `edge-lab.md`.
10. Technical trend metrics were computed or marked unavailable.
11. The final signal includes contrary evidence, invalidation triggers, and edge-gating status.
12. `stocks/<TICKER>/summary.html` is updated with what to watch next, a historical trend summary, a reflection on prior calls, the edge-lab summary, canonical summary styling, and an end-of-report source appendix listing inspected news links, SEC filing names or local files, company materials, data files, and other material sources.
13. Macro and geographic exposure was assessed against the current macro brief per `rules/11-macro-geo-context.md`, or its absence was explicitly documented.
14. If the signal is venturesome-track, strong, or driven by an edge hypothesis: the red-team pass ran, its verdict is recorded in `red-team.md`, and every kill-trigger carries a check-by date and default action.
