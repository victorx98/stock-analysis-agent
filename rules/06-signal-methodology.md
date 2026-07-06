# Signal Methodology

## Allowed labels

Use only these labels:

- `strong_buy_watch`
- `buy_watch`
- `hold_neutral`
- `sell_watch`
- `strong_sell_watch`
- `insufficient_evidence`

## Signal inputs

Consider these dimensions:

1. Fundamental direction: revenue, margins, cash flow, balance sheet.
2. Valuation conclusion: model fit, value range, margin of safety, cheap-trap checks, and whether the stock is severely undervalued, moderately undervalued, fairly valued, overvalued, or uncertain.
3. CEO/leadership quality: founder status, incentives, career fit, prior success and failure patterns, management style, current-company goal, execution record, strategic clarity, unique advantages, and leadership red flags.
4. Insider and buyback activity: recent management-team stock sales/purchases, insider ownership trend, company buyback authorizations, actual repurchase execution, dilution offset, and whether share count is falling.
5. SEC filing changes: risk factors, liquidity, management discussion, dilution.
6. Catalysts: events likely to change expectations or close a valuation gap.
7. Market trend: price/momentum confirmation or contradiction.
8. Risk/reward: upside drivers vs downside scenarios.
9. Prior thesis accuracy: whether prior signals, valuation ranges, risk calls, and watch items proved accurate, inaccurate, early, late, or still untested.
10. Lessons learned: whether this run should change weighting, model choice, confidence, or watch items because of prior misses.
11. Edge lab: whether any non-consensus hypothesis was found, verified, disproved, or converted into a watch item.

## Profit-seeking posture

The purpose of the signal is to support money-making research decisions, not to produce a balanced essay. Start by asking: "Where is the asymmetric opportunity or capital-protection problem?"

Use a directional signal when evidence supports a clear risk/reward skew:

- Use `strong_buy_watch` when the upside case is strongly supported by primary evidence, valuation appears severely or clearly materially undervalued under conservative assumptions, catalysts are identifiable, CEO/leadership is not a major red flag, and downside triggers are clear.
- Use `buy_watch` when valuation is attractive or expectations are too pessimistic, the upside case is more attractive than the downside, and meaningful uncertainty remains.
- Use `sell_watch` when risk/reward appears unfavorable, key evidence is deteriorating, valuation looks hard to justify, CEO/leadership risk undermines execution confidence, or important catalysts are turning negative.
- Use `strong_sell_watch` when multiple evidence streams point to severe deterioration, avoidable capital loss risk, or a thesis break.
- Use `hold_neutral` only when evidence is truly balanced, the expected money-making edge is unclear, or waiting for a specific evidence update is the most rational stance.
- Use `insufficient_evidence` when source quality is too weak to make a research call.

Do not force bullishness. Aggressive means decisive and opportunity-seeking, not reckless or unsupported.

## Risk track

Every signal carries a `riskTrack`: `standard` (default) or `venturesome`. The venturesome track, defined in `rules/10-discovery-and-venturesome-track.md`, adds qualification gates and constraints ON TOP OF this rule — it never replaces the minimum evidence rules, the edge gates, or the source tiers. Its purpose is timing: acting decisively on a partly-verified, high-asymmetry idea with explicit kill-triggers instead of waiting for full verification. Strong labels are excluded on the venturesome track and confidence is capped at `medium`.

## Edge-gated signal influence

Unconventional ideas can improve the research edge only when handled through gates:

- `unverified_lead`: can appear in watch items but must not change the signal.
- `partly_verified`: can adjust confidence or scenario weighting if the rest of the evidence is consistent.
- `verified_edge`: can influence the signal when it is supported by primary evidence, directly observed public data, or multiple independent reputable sources.
- `disproved`: must be recorded as a rejected idea and should not influence the signal except as a lesson.
- `monitor_only`: can become a next-run watch item when timing or evidence is not mature enough.

## Plain-English signal explanation

Every signal must include:

- `Bottom line`: one or two plain-English sentences stating whether the stock looks attractive, unattractive, or worth waiting on.
- `How this can make money`: the concrete path for the stock to work.
- `How this can lose money`: the concrete path for capital loss.
- `What must happen next`: the evidence that would confirm or refute the call.
- `Is it cheap enough`: plain-English valuation conclusion and margin-of-safety logic.
- `CEO read`: whether leadership is an edge, adequate, a risk, or unknown, including the CEO's prior-track-record lesson, observable management style, and main goal at the company.
- `Insider/buyback read`: whether recent management-team trading and company repurchases support, weaken, or do not change the thesis.
- `Prior call review`: whether the previous thesis was right, wrong, early, late, or still untested.
- `Edge read`: what public analysis may be missing, whether that idea was verified, and how it affected the call.
- `Lesson applied`: what changed in this run's method because of prior evidence.
- `What the hardest term means`: short explanations for any important finance terms used.

## Minimum evidence rules

Do not issue directional signals unless:

- at least one primary source was reviewed, or the lack of primary data is explicitly justified;
- at least three independent evidence items support the conclusion;
- valuation and CEO/leadership were assessed, or missing inputs were explicitly documented as material limitations;
- insider transaction and buyback activity were assessed, or missing inputs were explicitly documented as material limitations;
- prior thesis accuracy was reviewed, or this is explicitly marked as a baseline first run;
- contrary evidence is included;
- invalidation triggers are stated;
- the time horizon is clear.
- any edge hypothesis that influences the signal has passed the edge evidence gates.

Use `insufficient_evidence` when data quality is too weak.

## Confidence

Use:

- `low`: limited data, mixed evidence, or high uncertainty.
- `medium`: multiple aligned sources but meaningful uncertainty remains.
- `high`: strong primary evidence, consistent trend, and clear invalidation triggers.

Avoid `high` confidence for event-driven or highly volatile stocks unless evidence is unusually strong.
