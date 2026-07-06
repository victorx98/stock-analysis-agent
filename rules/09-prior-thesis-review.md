# Prior Thesis Review Rules

## Purpose

Every new ticker run must inspect prior analysis before making a new call. The goal is not to defend old conclusions. The goal is to improve future decisions by checking whether earlier signals, valuation ranges, risks, catalysts, and watch items matched what later happened.

## Required inputs

Before synthesis, review available prior artifacts in this order:

1. `stocks/<TICKER>/summary.html`
2. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/signal.json`
3. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/decision-brief.md`
4. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/valuation-analysis.md`
5. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/market-trend.md`
6. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/watchlist-next-run.md`
7. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/risk-register.md`
8. Prior `stocks/<TICKER>/runs/<PRIOR_RUN>/edge-lab.md`

If no prior run exists, mark the review as `baseline_no_prior_call`.

## Accuracy labels

Use one of these labels for prior-call accuracy:

- `accurate`: prior thesis direction and key risks matched subsequent evidence.
- `partly_accurate`: prior thesis had useful direction but missed material details or timing.
- `inaccurate`: prior thesis direction was wrong or key assumptions failed.
- `too_early`: prior thesis may still be valid but expected confirmation has not arrived.
- `too_late`: prior thesis recognized evidence only after much of the move or deterioration happened.
- `still_untested`: not enough time or evidence has passed to judge.
- `baseline_no_prior_call`: first run or no usable prior artifacts.

## What to score

Evaluate at least:

- prior signal direction and confidence
- price change since the prior run and whether it matched the thesis
- valuation range versus current price and newly available fundamentals
- whether prior invalidation triggers fired
- whether prior watch items were answered
- whether prior risk weighting was too low, too high, or appropriate
- whether the prior model choice was appropriate for the business type
- whether management/CEO assessment held up
- whether prior edge hypotheses were verified, disproved, too early, too late, or noise

Do not score a prior call only by short-term price movement. A stock can move against a thesis for noise reasons. Explain whether price movement confirmed fundamentals, contradicted fundamentals, or remains inconclusive.

## Required output

`thesis-review.md` must include:

1. Prior artifact inventory.
2. Prior signal, confidence, valuation classification, and key watch items.
3. Current evidence used to judge the prior call.
4. Accuracy label.
5. What the prior analysis got right.
6. What the prior analysis got wrong or missed.
7. Why it was wrong, early, late, or still untested.
8. Lesson applied in the current run.
9. Changes to model weighting, risk weighting, confidence, or watch items.
10. Review of prior edge hypotheses and whether any became decision-grade evidence.

## Summary requirement

The new `summary.html` must include a visible historical trend and prior-call review section. It should summarize:

- run dates
- signal history
- price trend history
- valuation classification history
- key thesis changes
- prior-call accuracy and lessons learned
- edge hypotheses that proved useful, failed, or remain watch items

Use a table where possible. If there is enough data, include a simple static trend visualization or scorecard. Keep it plain-English and avoid implying precision that the data does not support.

## Venturesome and discovery call scoring

Venturesome-track calls (`rules/10-discovery-and-venturesome-track.md`) get extra review items on top of the standard accuracy label:

- Did every kill-trigger get checked by its `checkBy` date, and did the default action execute when a date passed unconfirmed? (Kill-trigger compliance is tracked in the scorecard roll-up.)
- Was the bear-case bound honest — did realized downside stay within the verified-fact floor claimed at call time?
- Did the named mispricing mechanism actually play out, partially play out, or prove imaginary?
- Did the red-team verdict match the outcome (a `thesis_survives` that promptly died is a red-team lesson, not just a call lesson)?

## Calls ledger

Every directional signal (both tracks) appends a row to `scorecard/calls-ledger.json` at synthesis time (create the file with `{ "calls": [] }` if missing; the directory is gitignored like `stocks/*/`). Row schema:

```json
{
  "ticker": "", "runDate": "", "signal": "", "riskTrack": "standard",
  "ideaOrigin": "watchlist", "confidence": "low",
  "priceAtCall": null, "targetPrice": "", "targetTimeRange": "", "horizonEndDate": "",
  "asymmetryRatioClaimed": null, "mechanism": "",
  "killTriggers": [{ "trigger": "", "checkBy": "", "defaultAction": "", "fired": null }],
  "status": "open", "priceAtReview": null, "accuracyLabel": "", "mechanismPlayedOut": ""
}
```

`status`: `open` → `confirmed` / `killed` / `expired`. Later runs fill the outcome fields during prior-thesis review; horizon-end scoring is mandatory even if the ticker left the watchlist (price data via `npm run fetch:market`). A monthly `scorecard/scorecard.md` roll-up summarizes hit rates by risk track, `ideaOrigin`, mechanism, and confidence; kill-trigger compliance; realized payoff vs claimed asymmetry; and a pump-filter precision spot-check (did `pump_suspect` names indeed collapse?). The venturesome self-correction rule in `rules/10` consumes these numbers.
