---
name: thesis-red-team
description: Adversarially attack a draft investment thesis before its signal ships. Required for venturesome-track calls, strong signals, and any signal-driving edge hypothesis. Produces red-team.md with a survive/downgrade/kill verdict.
---

# Thesis Red Team

## When required

Run this skill when any of the following hold (see `rules/10-discovery-and-venturesome-track.md`):

- the draft `signal.json` sets `riskTrack: "venturesome"`;
- the draft signal is `strong_buy_watch` or `strong_sell_watch`;
- any edge hypothesis carries `signalInfluence: "signal_driver"`.

Sequence: after the draft `decision-brief.md` exists, before `signal.json` is finalized. Approach the thesis as an adversary whose job is to kill it — not as its author. Do not reread your own drafting rationale as evidence; attack the artifacts.

## Procedure

1. Read `rules/02-source-quality.md`, `rules/08-valuation-and-leadership.md` (cheap-trap checks), and `rules/10-discovery-and-venturesome-track.md`. Read the draft `decision-brief.md`, `edge-lab.md`, `valuation-analysis.md`, and (for discovery-originated ideas) the claim-verification dossier.
2. **Steelman the market**: write the strongest "the market is right, this price is fair" story. If you cannot write a credible one, the thesis is probably not contrarian — check whether the claimed mispricing mechanism is real.
3. **Evidence audit**: for each load-bearing evidence item, check staleness (is it still true?) and trace independence — a news article quoting the same Reddit thread is NOT an independent source. **Circular sourcing is the classic community-thesis failure**; map each item back to its ultimate origin.
4. **Pump forensics** (mandatory for discovery-originated ideas): who benefits from this narrative spreading? Check promoter position disclosures, account posting history, and — the classic pattern — promotion timing against a live S-3/ATM or convertible raise window.
5. **Dilution and survival attack**: run the `rules/08` cheap-trap checks adversarially. Cash runway vs burn, debt maturity wall, covenant headroom, forced-raise scenarios at current prices.
6. **Boring-explanation hunt**: for each "big non-obvious fact" the thesis relies on, search for the mundane explanation (e.g. NOLs carried at full valuation allowance because Section 382 change-of-control limits make them worthless; insider buys that are contractual; a "hidden asset" already encumbered).
7. **Base-rate check**: what is the historical hit rate for this setup class (turnaround, 52-week-low value, social-momentum small cap, binary regulatory event)? If the class base rate is poor, the evidence bar rises.
8. **Kill-trigger adequacy**: would the stated invalidation triggers actually fire in time to protect capital? Are the `checkBy` dates before, not after, the events they guard against?
9. Write `red-team.md` in the run folder with findings and verdict.

## Output checklist (`red-team.md`)

- The steelman "market is right" case, in plain English.
- At least 3 NEW contrary items not already in the draft brief — or the documented search paths that produced none.
- Evidence-independence map for load-bearing items (origin tracing).
- Pump-forensics result (discovery-originated ideas).
- Cheap-trap/survival findings.
- Boring-explanation results for each key "overlooked fact".
- Base-rate note for the setup class.
- Kill-trigger adequacy assessment.
- **Verdict**: `thesis_survives` | `downgrade_required` | `thesis_killed`, with the single strongest reason.
- Handback: the drafting analysis must accept or rebut each finding, with evidence, in the decision brief's "Red-team summary" section; a `thesis_killed` verdict means no venturesome signal ships and the idea is recorded in `edge-lab.md` as `disproved` or `monitor_only`.
