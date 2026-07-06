# Output Standards

## Final decision brief structure

Every `decision-brief.md` must use this structure:

```markdown
# <TICKER> Decision Brief - <RUN_DATE>

## Executive summary

## Plain-English bottom line

## How this can make money

## How this can lose money

## Current signal
- Signal:
- Target price:
- Target time range:
- Time horizon:
- Confidence:
- Prior signal:
- Change since prior run:

## Prior thesis review

## Red-team summary

## Collection and Tooling Notes

## Evidence table
| Claim | Evidence | Source tier | Bull/Bear/Neutral | Confidence |

## Edge Lab Summary

## SEC filing takeaways

## News and catalyst takeaways

## Community and social sentiment

## Valuation takeaways

## CEO and leadership takeaways

## Insider and buyback takeaways

## Macro and geopolitical context

## Market trend takeaways

## Bull case

## Bear case

## Key risks

## Invalidation triggers

## What to watch next run

## Missing information

## Source Appendix

## Research-only disclaimer
```

The "Red-team summary" section is required only when a red-team pass ran (venturesome-track calls, strong signals, or signal-driving edges — see `rules/10-discovery-and-venturesome-track.md`). It must state the verdict from `red-team.md` and accept or rebut each red-team finding with evidence. Omit the section header entirely for runs where no red-team pass was required.

The "CEO and leadership takeaways" section must briefly answer:

- What the CEO's prior success and failure stories suggest about current execution quality.
- What observable personality or management style may influence the company, with source-backed evidence.
- What the CEO appears to be trying to accomplish at the current company and whether that goal is aligned with shareholders.

The "Insider and buyback takeaways" section must briefly answer:

- Whether recent management-team stock purchases or sales support, weaken, or do not change the thesis.
- Whether company stock buybacks are actually shrinking share count or mainly offsetting dilution.
- Whether repurchases look sensible given valuation, balance sheet risk, and reinvestment needs.

## Summary file structure

Every `stocks/<TICKER>/summary.html` must be a complete standalone HTML document that can be opened directly in a browser. It may include inline CSS, semantic tables, inline SVG diagrams, scorecards, and other static visual elements. Do not depend on external JavaScript, CSS CDNs, remote images, or paywalled content.

The top-level `<main>` element must include these metadata attributes:

```html
<main data-ticker="<TICKER>" data-company="<Company Name>" data-last-updated="<RUN_DATE>">
```

The page must include these visible sections:

```text
<TICKER> Research Summary
Last updated: <RUN_DATE>

Current View
Plain-English Bottom Line
Current Signal
Thesis Snapshot
How This Can Make Money
How This Can Lose Money
Key Numbers In Plain English
What Changed In The Latest Run
Historical Trend And Prior Call Review
Key Evidence
Edge Lab: What Public Analysis May Miss
Community & Social Sentiment
Valuation: Is This Cheap Enough?
Macro & Geopolitical Context
CEO / Leadership Read
Insider / Buyback Activity
Key Risks
Watch Next Run
Finance Terms Used
Collection and Tooling Notes
Prior Run Links
Source Appendix
Research-Only Disclaimer
```

Use tables for evidence, risks, valuation context, and signal data when they improve readability. Use diagrams only when they clarify thesis mechanics, catalyst timelines, risk maps, or financial trend relationships.

`stocks/_TEMPLATE/summary.html` is the canonical summary report template and visual style. Every `stocks/<TICKER>/summary.html` must preserve its section order, typography, panel/grid pattern, badges, tables, and overall visual language unless the canonical template itself is intentionally updated. If the summary style needs to change, update the template first and then use the same style for future ticker summaries.

The "Historical Trend And Prior Call Review" section must summarize signal history, price or technical trend history, valuation classification history, key thesis changes, prior-call accuracy, and lessons learned. Use a table where possible and avoid scoring a prior call from short-term price movement alone.

The "CEO / Leadership Read" section must include the CEO's prior-track-record lesson, observable management style, main current-company goal, leadership classification, and main edge or risk.

The "Insider / Buyback Activity" section must summarize recent management-team purchases/sales, buyback authorization and execution, share-count effect, and thesis impact.

The "Edge Lab: What Public Analysis May Miss" section must summarize the consensus view, the strongest variant hypothesis, its verification status, disconfirming evidence, and whether it changed the signal, confidence, or watchlist.

The "Community & Social Sentiment" section (and the matching decision-brief section) must show the sentiment classification, prevailing narratives, claims carried to the edge lab, pump/manipulation flags, and a visible "Tier 3A — lead-only, not decision-grade" caption. Social sentiment alone never exceeds `watch_item` signal influence (`rules/10-discovery-and-venturesome-track.md`).

The "Macro & Geopolitical Context" section (and the matching decision-brief section) must show the macro overlay, the brief date used, and top exposures — each exposure naming its transmission channel and size band per `rules/11-macro-geo-context.md`. Macro context never upgrades a signal by itself.

Write for a non-financial reader:

- Start with the practical money question, not accounting detail.
- Use short sentences and concrete labels such as "good for the stock", "bad for the stock", and "needs confirmation".
- Explain why each key number matters.
- Avoid unexplained terms like EBITDA, gross margin, dilution, free cash flow, multiple, or guidance.
- If a term is necessary, add it to "Finance Terms Used" with a one-sentence explanation.
- Be decisive when evidence supports it. Do not use `hold_neutral` as a default.

The "Collection and Tooling Notes" section must briefly state which source/tool gaps matter to the conclusion. Keep full diagnostic detail in `run-metadata.json` and `source-inventory.md`; summarize only material collection failures, skipped sources, or fallback data sources in the reader-facing output.

The "Source Appendix" must be the final evidence section in both `decision-brief.md` and `stocks/<TICKER>/summary.html`; the only section after it should be the research-only disclaimer. It must list the material sources actually inspected for the report, including SEC filing names or local file paths, news titles and links, company investor-relations materials, earnings releases or transcripts, market-data files or provider URLs, broad-lead sources used for edge hypotheses, and any material source gaps. Use a table when possible with columns for source, type or tier, date, link or file, and how it was used in the conclusion. Do not list sources that were not actually inspected.

## Root and stock index pages

The root `index.html` is the local directory page for stock-level indexes. It should stay framework-only and should not hard-code real ticker data. Each row must link to `stocks/<TICKER>/index.html` and show that ticker's latest important conclusion.

Each generated `stocks/<TICKER>/index.html` page must list that ticker's analysis runs with:

- run date
- signal and confidence
- price or trend label when available
- valuation classification when available
- important conclusion
- link to the run's `decision-brief.md`

Run:

```bash
npm run build:index
```

to generate the ignored `index-data.js` file and ignored `stocks/<TICKER>/index.html` pages from local stock artifacts.

## Market-wide and thematic reports

Any market-wide, sector-wide, thematic, macro, or cross-ticker HTML report under `reports/` must use a hub-and-detail structure:

- The top-level report should remain a plain-English summary that can be read quickly.
- For every section whose conclusion depends on collected material, computed data, searched evidence, or a working artifact, create a linked section-detail HTML page under a report-specific subdirectory, such as `reports/<REPORT_SLUG>/`.
- Each section-detail page must include the section conclusion, evidence or artifact table, source tier or artifact origin, interpretation chain, contrary evidence or limits, and what would change the conclusion.
- The top-level report must include a visible link from each evidence-bearing section to its matching detail page.
- Do not create detail pages for boilerplate sections that do not contain a research conclusion, such as a research-only disclaimer.
- Keep all report and detail pages standalone or locally linked; do not depend on external JavaScript, CSS CDNs, remote images, paywalled content, or hidden runtime state.

## JSON signal schema

Every `signal.json` must include:

```json
{
  "ticker": "AAPL",
  "runDate": "2026-05-09",
  "signal": "hold_neutral",
  "riskTrack": "standard",
  "ideaOrigin": "watchlist",
  "targetPrice": "",
  "targetTimeRange": "",
  "timeHorizon": "6-12 months",
  "confidence": "medium",
  "summary": "One-paragraph summary.",
  "bottomLine": "Plain-English money-making conclusion.",
  "moneyMakingPath": [],
  "moneyLosingPath": [],
  "priorThesisReview": {
    "priorSignal": "",
    "priorRunDate": "",
    "accuracy": "baseline_no_prior_call",
    "whatWasRight": [],
    "whatWasWrong": [],
    "why": "",
    "lessonApplied": ""
  },
  "valuationAssessment": {
    "classification": "valuation_uncertain",
    "businessType": "",
    "modelsUsed": [],
    "marginOfSafety": "",
    "summary": "",
    "cheapTrapChecks": []
  },
  "leadershipAssessment": {
    "classification": "leadership_unknown",
    "ceoName": "",
    "founderStatus": "",
    "summary": "",
    "priorTrackRecord": {
      "successes": [],
      "failures": [],
      "pattern": "",
      "implicationForCurrentCompany": ""
    },
    "managementStyle": {
      "style": "",
      "evidence": [],
      "likelyImpact": ""
    },
    "currentCompanyGoal": {
      "statedGoal": "",
      "evidence": [],
      "shareholderAlignment": "",
      "riskIfWrong": ""
    },
    "strengths": [],
    "risks": []
  },
  "insiderAndBuybackAssessment": {
    "reviewWindow": "",
    "managementTransactions": {
      "summary": "",
      "purchases": [],
      "sales": [],
      "notableContext": []
    },
    "buybackProgram": {
      "authorization": "",
      "recentExecution": "",
      "shareCountEffect": "",
      "capitalAllocationAssessment": ""
    },
    "thesisImpact": "unknown",
    "missingInformation": []
  },
  "edgeAssessment": {
    "consensusView": "",
    "highestConvictionVariantView": "",
    "edgeStatus": "none_found",
    "signalInfluence": "none",
    "contrarianTheses": []
  },
  "socialSentiment": {
    "classification": "insufficient_social_data",
    "narrativeSummary": "",
    "topCommunityClaims": [],
    "pumpRiskFlags": [],
    "signalInfluence": "none"
  },
  "macroContext": {
    "briefDate": "",
    "overlay": "unknown",
    "regimeSummary": "",
    "topExposures": [],
    "scenarioWeightEffect": "",
    "confidenceEffect": ""
  },
  "venturesome": null,
  "nextEvidenceNeeded": [],
  "supportingEvidence": [],
  "contraryEvidence": [],
  "invalidationTriggers": [],
  "watchNextRun": [],
  "missingInformation": [],
  "plainEnglishDefinitions": {}
}
```

Field notes for the risk-track additions:

- `socialSentiment.classification`: one of `strongly_bullish`, `bullish`, `mixed`, `bearish`, `strongly_bearish`, `insufficient_social_data`. `socialSentiment.signalInfluence` is capped at `watch_item` when social is the only support.
- `macroContext.overlay`: one of `tailwind`, `headwind`, `neutral`, `mixed`, `unknown`. `topExposures` entries name channel, direction, and size band.
- `riskTrack`: `"standard"` or `"venturesome"`. Older `signal.json` files without the field mean `standard`.
- `ideaOrigin`: where the idea entered the pipeline — `"watchlist"`, `"discovery_social"`, or `"thematic_report"`. The scorecard compares sourcing channels by this field.
- `venturesome`: `null` on the standard track. On the venturesome track, an object:

```json
{
  "asymmetryRatio": 3.5,
  "mechanism": "coverage_neglect",
  "killTriggers": [
    { "trigger": "", "checkBy": "YYYY-MM-DD", "defaultAction": "drop_to_monitor" }
  ],
  "redTeamVerdict": "thesis_survives",
  "riskBudgetNote": ""
}
```

Every entry in a venturesome signal's `invalidationTriggers` must correspond to a dated kill-trigger here (see `rules/10-discovery-and-venturesome-track.md`).
