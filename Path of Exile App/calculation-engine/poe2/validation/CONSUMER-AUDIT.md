# Calculation consumer audit

## Rule-family review

The isolated workspace, build flow, vault, item cards, PoB workflow, transfer,
round-trip, import diagnostics and Build Intelligence checks passed. The
consumer browser check exercised comparison, Combat and Rare Editor previews.
Its Doctor scenario produced zero approved upgrades, so the positive Doctor
workflow remains unverified. The strict audit runs the consumer browser check
and retains this gap when no upgrade is approved.

All paths below are relative to `renderer/src/features/poe2/`.

| Consumer | Source and decision |
| --- | --- |
| Character calculations | `Calculations.tsx` evaluates the edited character and encounter through `evaluateBuild`. Hit DPS is explicitly provisional until eligible. |
| Comparison and variants | `Comparison.tsx` evaluates both builds with the same encounter; `comparisonGate` controls metric deltas. `ProposalPreview.tsx` opens this comparison and checks the build revision before saving a variant or applying. |
| Combat | `Combat.tsx` uses the shared evaluation and `offence.averageHit` eligibility. `evaluation.ts:sweep` gates incoming damage and preserves the current legality context. |
| Tree and path preview | `Tree.tsx` evaluates candidate snapshots and checks metric-specific comparison eligibility before ranking or displaying values. |
| Equipment and vault | `ItemDestination.tsx` evaluates the patched equipment and checks requirements and equipment legality. Its preview uses the shared comparison. |
| Build Lab and Doctor | `intelligence/constraints.ts` requires matching canonical evaluation contexts for resistance, life and hit DPS constraints. `intelligence/Doctor.tsx` checks metric eligibility; `intelligence/audit.ts` gates sensitivity calculations. |
| Upgrades | `intelligence/Upgrades.tsx` checks comparison eligibility for DPS and reservation eligibility on the candidate before reporting gains. |
| Import diagnostics | `interop/guidance.ts` records source identities and preserves XML. `evaluation.ts` reconciles mapped groups and item instances, retaining material unknown effects. |

The focused `evaluation.test.ts` suite exercises resolved and unresolved parts, support metadata, disabled supports, removed and moved items, matching and mismatched encounters, and real reference-build support comparisons. Browser workflow verification is recorded separately in the QA record.

## Completion review verification

The isolated Edge workspace, build flow, item vault, item cards, PoB workflow,
transfer, Build Intelligence, import diagnostics and phase 2 round-trip checks
passed. The round-trip test verifies that a replacement requiring unresolved
attributes stays disabled while the original weapon is retained. Character
Defence, tree, gear editor and theorycrafting browser checks also passed.

`scripts/test-poe2-consumer-qa.mjs` exercised comparison, Combat, Doctor,
Rare Editor and proposal preview with a seeded reference build. The observed
DPS comparison was 4.96 to 4.96. Doctor produced no approved upgrades in that
scenario. A positive upgrade recommendation and complete browser evidence for
every consumer remain outstanding. This audit does not establish full gate
completion.
