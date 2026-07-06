---
name: community-claim-verification
description: Verify a discovery candidate's community thesis claim-by-claim against primary sources, hunt adjacent overlooked facts the crowd missed, and produce the dossier that feeds edge-lab and any venturesome call. The variant view we build — not the crowd's post — is what enters the analysis.
---

# Community Claim Verification

## Procedure

1. Read `rules/02-source-quality.md`, `rules/03-sec-filings-analysis.md`, and `rules/10-discovery-and-venturesome-track.md` (the overlooked-fact hunting map and coverage gates live there).
2. **Decompose** the candidate's community thesis (from `candidates.json` / `discovery-triage.md`) into atomic claims — split anything compound. Mark each claim `load_bearing` (the thesis fails without it) or `supporting`. Only load-bearing claims gate the verdict.
3. **Verify each claim** against its mapped primary route:
   - financials/segments → 10-K/10-Q body AND footnotes;
   - contracts/wins → 8-K exhibit index (EX-10.x), USAspending.gov / SAM.gov for government awards;
   - regulatory status → FDA/FCC/FERC/EPA/state PUC dockets, clinicaltrials.gov;
   - IP → USPTO / Google Patents assignee search;
   - insider conviction → Form 4 clusters (open-market code P; distinguish per rules/02 check 8);
   - dilution/float → S-1/S-3/424B, warrant and convertible footnotes;
   - customer/supplier reality → the counterparty's filings and calls;
   - positioning → FINRA short interest.
   Cite the path/URL under each claim per rules/02 citation practice. Never cite the community post as evidence — only the primary documents found through it.
4. **Label each claim** with the edgePolicy lifecycle verbatim: `unverified_lead` → `partly_verified` → `verified_edge` / `disproved` / `monitor_only`. A claim is a mini-hypothesis; the rules/02 edge evidence gates decide upgrades.
5. **Adjacent-fact hunt (mandatory)**: for every document opened in step 3, run the relevant rows of the rules/10 hunting map on that same document — hunting BOTH confirming and disconfirming facts. The alpha is usually adjacent to the claim, not in it. Record at least one adjacent-finding attempt even if `none_found`. Respect the coverage gates: ≥6 relevant map locations, ≥3 Tier 1, documented.
6. **Disconfirmation duty**: for each load-bearing claim, actively search for the strongest contrary source (rules/02 required check 11, applied per claim).
7. **Materiality floor**: an adjacent fact is edge-worthy only if it plausibly moves base-case value ≥15% or changes survivability; below that it is at most a watch item.
8. **Thesis verdict**: `community_thesis_confirmed` / `partly_confirmed` / `disproved` / `unverifiable` — plus **"our variant"**: what WE now believe that differs from the crowd, built from the verified subset and adjacent findings. The variant is what enters `edge-lab.md` (as `highestConvictionVariantView` or a contrarian thesis), with the dossier linked.
9. Write the dossier to `discovery/runs/<DATE>/candidates/<TICKER>-claim-verification.md` and record its path in `candidates.json`.
10. Run the standard per-ticker pipeline (`npm run init:ticker` if needed, then `npm run pipeline -- --ticker X`), seed each claim into that run's `edge-lab.md` at its verified status with the dossier as the lead source, and complete the normal analysis workflow (thesis synthesis, red-team when venturesome, signal).
11. When the cycle's candidates are done, author the discovery report `reports/<DATE>-social-discovery.html` with a detail-page subdirectory per the hub-and-detail standard in `rules/07-output-standards.md` (scan method, triage table, per-candidate verification outcomes, graduated/rejected lists, source appendix).

## Output checklist

- Claim table: each claim verbatim → route checked → evidence path/URL → status → load_bearing flag.
- Adjacent findings in both directions (confirming and disconfirming), with hunting-map coverage documented (≥6 locations, ≥3 Tier 1).
- Disconfirmation search results per load-bearing claim.
- Thesis verdict + our variant view, stated separately from the crowd's version.
- What would upgrade each `partly_verified` claim (the exact missing evidence).
- Kill-facts found (anything that would make this a `pump_suspect` or value trap).
- Dossier path recorded in `candidates.json`; edge-lab.md seeded; verification run linked.
