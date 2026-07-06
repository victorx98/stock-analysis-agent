# Macro And Geopolitical Context

## Purpose

Give every per-ticker valuation and thesis an explicit macro and geopolitical overlay — cheap, checkable, and repeatable. This is a research aid, not an economics model: it informs scenario weights, discount-rate sanity, bear cases, and invalidation triggers. It never times markets and never upgrades a signal by itself (the same posture `rules/05` takes for technical signals: supporting evidence, not the whole thesis).

## Macro regime brief

**Artifact**: `macro/macro-brief-YYYY-MM.md` — a shared, dated, 1-2 page brief. Never overwrite; append `-02` for corrections. Machine-collected inputs land in `macro/` via `npm run fetch:macro` (FRED series, Fed/BLS RSS headlines); the agent writes the brief from them.

**Cadence**: monthly, or refresh after regime-relevant events (FOMC decision, major tariff or export-control action, election, conflict escalation). **Staleness rule**: if the newest brief is older than the configured limit (default 45 days — one FOMC cycle plus grace), venturesome signals require a refresh first; standard runs may proceed but must note the staleness.

**Structure** (closed vocabularies so `rules/09` can score regime reads later):

1. **Regime table** — one row per dimension, each with a one-line evidence note and a Tier 1 source (Fed, BLS, BEA, Treasury):

   | Dimension | State (closed vocab) |
   |---|---|
   | Rates | `easing` / `holding` / `tightening` |
   | Inflation | `falling` / `sticky` / `rising` |
   | Credit | `loose` / `neutral` / `tight` |
   | USD | `weakening` / `stable` / `strengthening` |
   | Growth | `expanding` / `slowing` / `contracting` |

2. **Geopolitical risk channels** — closed list, each with state (`dormant` / `active` / `elevated`), the transmission mechanism (who gets hurt or helped, through what), and the next watch date:
   - US-China tariffs and trade policy
   - Export controls (semiconductors/AI, BIS entity list)
   - China-Taiwan strait (semiconductor supply chain)
   - Russia/Ukraine (energy, agriculture)
   - Middle East (oil, shipping lanes)
   - Sanctions regimes
   - Industrial-policy subsidies (CHIPS-type programs)
   - Immigration/labor supply
   - Election calendar and policy discontinuities

3. **What this brief does not do** — no forecasting, no market timing; context for scenario weights only.

## Per-ticker application

1. **Exposure table**: build a revenue-exposure-by-geography table from the 10-K geographic/segment note (the change-detection in `rules/03` already flags "geographic, supply chain, or regulatory exposure" — cross-reference it, do not duplicate it). Include supply-side dependencies and single-country concentrations. This lands in `valuation-analysis.md` under a required "Macro and geo exposure" section, because it feeds scenario weights and the discount rate.
2. **Channel mapping**: for each plausibly relevant channel from the brief, record direction (`headwind` / `tailwind` / `neutral`) and a size band — `small <5%`, `medium 5-15%`, `large >15%` of revenue or EPS impact. Bands, not point estimates: false precision is worse than honest ranges.
3. **Hard gate**: if the current brief marks a channel `elevated` and the company has more than the configured materiality (default >15%) exposure to it, then the bear case MUST incorporate that channel, and it must appear in `risk-register.md` and in the signal's `invalidationTriggers`. (Example failure mode this prevents: a Taiwan-fab-dependent semiconductor thesis that never mentions strait risk.)
4. **Discount-rate sanity**: any DCF discount rate must be at least the current 10-year Treasury yield plus a 4% equity-risk-premium floor; a rate below the floor must be flagged and justified in `valuation-analysis.md`. One line to check; prevents stale-regime DCFs.
5. **Transmission required**: every claimed exposure names its transmission channel and evidence — "China risk" is not an exposure; "38% of revenue from mainland China data-center customers subject to export-control expansion (10-K segment note)" is.

## Signal interaction

- Macro context may: cap confidence when a large exposure is unhedged and unpriced, add invalidation triggers, shift bear/base/bull scenario weights, and justify the discount rate.
- Macro context may not: upgrade a signal on its own, or substitute for company-level evidence.
- `signal.json` records the overlay in a `macroContext` block: brief date, regime summary, top exposures (each with channel, direction, size band), the scenario-weight effect, and the confidence effect (see `rules/07-output-standards.md`).
