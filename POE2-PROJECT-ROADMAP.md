# POE Companion — PoE2 roadmap and progress

POE Companion is a Path of Exile 2-only product. The dated counts and verification results below
are snapshots of PoE2 calculation work; records of earlier application scope are retained only as
historical evidence in the linked handoff and QA documents.

**January 2, 2027 · PoB2 import ready for review.** [PR #49](https://github.com/choochiiix/POE-Companion/pull/49)
adds local import review, readable equipment rolls, partial build recovery and reimport
with a backup. See the [player guide](Path%20of%20Exile%20App/docs/POE2.md#import-a-pob2-build)
and [milestone evidence](POE2-IMPORT-OVERHAUL.md#delivery-sequence-and-ownership).

| Review area | Verified on the representative Monk | Follow-up |
| --- | --- | --- |
| I1–I3 · Import and gear | All nine standard items recovered. Dragon Visor shows six affixes and eight stat lines. | Two custom suffixes remain unidentified. Only two items qualify for exact rare editing. |
| I4–I6 · Build recovery | Nine skill groups, 30 supports, 122 allocations, 22 attribute choices and 12 auxiliary assignments retained. | Resolve 12 support links, 15 missing nodes and seven variant choices. Verify conditional equipment effects. |
| I7–I8 · Calculations and review | All three attribute totals and 3,607 Energy Shield match. Eight scenario inputs can be applied and restored. | Investigate Life, Mana and Evasion differences, verify damage context and complete rollback testing. |

These results cover one export on the pinned data. Phase 3.4, Phase 4 and release
gates remain unchanged. Imported totals stay separate from Companion calculations.

**December 23, 2026 · Desktop preview under review.** [PR #29](https://github.com/choochiiix/POE-Companion/pull/29)
adds a [desktop workspace](Path%20of%20Exile%20App/docs/INNOVATION-LAB.md) around the existing
engine. The previews below explore parts of Phases 5–8. Their presence leaves the completion
criteria and the Phase 3.4 and Phase 4 gates unchanged.

| Roadmap area | Available to try | Evidence still needed |
| --- | --- | --- |
| 5 · Crafting | Seeded outcomes, recipes, material histories and character checks on selected samples | Calibrated probabilities, expected costs and broader mechanic coverage |
| 6 · Interactions | Goal-specific support facts, trial links, directed traces, Canvas and linked references | Numerical verification of unresolved conditions and interactions |
| 7 · Progression | Targets, equipment swap order, alternate passive paths, gem itineraries and reward reviews | Broader intermediate-state coverage and verified source requirements |
| 8 · Desktop experience | Keyboard search, split layouts, transferable guides and isolated desktop checks | Wider accessibility, performance, regression and release verification |

**Small integration improvements (December 23, 2026).** A bounded Phase 6 handoff preserves
existing skill-group and support-socket metadata, Phase 7 milestone comparisons describe captured
levels versus targets, and Phase 8 has a repeatable local integration preflight. The Carbon
and Ink layouts now use compact navigation and expandable calculation details. See the
[integration record](Path%20of%20Exile%20App/docs/INTEGRATION-2026-12-23.md). No phase
completion, optimizer exposure, or Spirit-cost interpretation is claimed.

**December 22, 2026 · PoE2 Market 1.0 and 1.1.** The [Market workspace](Path%20of%20Exile%20App/docs/POE2-MARKET.md) now includes opt-in sync, local SQLite history, 24 categories, an overview, Explorer, item charts and a converter. Offline fixtures cover both feeds and the GGG importer. Live verification is pending a real provider contact or configured relay. This delivery leaves calculation and Workshop phase decisions unchanged.

## Current project status

**December 22, 2026 · Crafting Workshop review.** The
[offline Workshop](Path%20of%20Exile%20App/docs/POE2-CRAFTING.md) has a working
belt and Well of Souls workflow, reversible spending, bench decisions and copy handoffs.
Paid scenarios cover 290 of 295 currency identities, with 123 partial. All 318 Augments
have runtime examples, with 10 partial target mappings. The
[implementation review](Path%20of%20Exile%20App/docs/POE2-WORKSHOP-REVIEW.md)
records outstanding evidence and the strict check. This crafting work leaves
the calculation roadmap and planned Phase 5 evaluation unchanged.

**December 22, 2026 · Phase 3.4 remains blocked. Phase 4 stays closed.** The original skill audit now has **44 open groups**, down from 2,476 at `3fc236c2` and 2,329 at the first checkpoint. That meets the owner’s target of at most 100. Of the 2,285 groups addressed since the checkpoint, 2,279 have isolated numerical scenarios. The remaining six use three existing conditional level rules and three documented display exclusions. See the [review](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE34-FINAL-REVIEW.md) and [44 follow-up cases](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE34-REMAINING.md).

Siege Cascade gained conditional hit coverage. Legal manually cast DPS and support identities remain at 50 and 101. Scenarios alone cannot qualify a build for ranking. Six reservation modifiers remain in the 44. The separate 680 missing cost rows for 17 original grants remain blocked while Spirit research is parked.

### Earlier PR #8 checkpoint

PR #7 is merged into `main` (`e0eda95`). PR #8 (`f434417`) adds three shared quality-rule forms and reduces the unresolved family count from 2,487 to 2,483. The 17 Spirit grants still lack verified cost dispositions. Phase 3.3 and Phase 4 readiness remain open. See the
[Phase 3.3 review](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE33-FINAL-REVIEW.md).

This document tracks project milestones and readiness. Update it after significant implementations, pull request merges or completion-gate changes. Detailed calculation evidence lives alongside the engine in its validation directory.

| Phase | Status | Deliverable |
| --- | --- | --- |
| 1 | Complete | Independent calculation infrastructure |
| 1.5 | Complete | Engine independence and regression safeguards |
| 2 | Complete | Character fidelity and build interoperability |
| 3 | Implemented, final coverage in progress | Mathematical foundation and verified calculation rules |
| 3.1 | Complete milestone | Source-backed rules and initial numerical validation |
| 3.2 | Complete milestone | Broader reference-backed implementation and readiness safeguards |
| 3.3 | **In progress** | Generalized mathematical rules, source coverage and readiness gates |
| 3.4 | **In progress** | Shared calculation rules, component evidence, reproducible source checks and strict verification |
| 4 | Planned | Constrained build optimization |
| 5 | Planned | Character-aware crafting intelligence |
| 6 | In progress | Offline mechanic discovery, explained support choices and isolated trials. Numerical coverage remains bounded. |
| 7 | Planned | Character progression planning |
| 8 | Planned | Performance, accessibility and distribution |

## Phase 1 — Calculation infrastructure

Established the independent PoE2 TypeScript calculation engine, normalized modifiers and calculation adapters. Implemented foundational resource, offence and defence calculations with numerical reference fixtures.

## Phase 1.5 — Engine independence

Removed the native PoB2 backend and restored the independent engine as the sole production calculator. PoB2 remains available for external development validation and file interoperability. Added regression safeguards to enforce this architecture.

## Phase 2 — Character fidelity and interoperability

Expanded equipment representation, skill and support metadata, passive mapping, weapon sets, encounter presets, Rare Editor and Item Vault integration, and bidirectional PoB2 build transfers. Corrected passive serialization and strengthened mapping diagnostics and semantic round-trip testing. Specialized mechanics and some external format edge cases remain limited.

## Phase 3 — Calculation mathematics

The goal is a reliable, source-backed mathematical foundation for evaluating characters across supported mechanical contexts.

The agreed scope covers character attributes and level progression, Life and Mana, elemental and Chaos resistances, equipment requirements, modifier stacking and local/global distinctions, five-type weapon damage, attack and cast speed, critical strikes, Armour, Accuracy, Evasion, Energy Shield, Spirit reservation and gem-level scaling.

### Phase 3.1 — Source-backed mathematical rules

Established the source-backed formula and reference-validation milestone, improving numerical rules, ordered calculation stages and transparent breakdowns. Later coverage work builds on these formulas.

### Phase 3.2 — Reference-backed completeness and validation

Expanded the independent calculator, strengthened eligibility and validation, and demonstrated 838 successful numerical comparisons across 29 controlled builds. This milestone established evidence for supported configurations while exposing the need to generalize eligibility and source interpretation beyond the original fixture contexts.

### Phase 3.3 — Generalization and coverage

The current implementation direction uses reusable equations, bulk source-ID mapping, representative numerical comparisons and context-driven eligibility. The same verified formula accepts different character inputs, rolls, selected skills and supported modifiers. Reference cases establish and test the rules.

#### Latest reviewed progress snapshot

Figures below use the checked-in evidence from PR #8, head `f434417848c5cbcc287392021467f9112edd0a5c`. Its base includes merged PR #7. The strict verifier exited 1 with the skill/support/Spirit gate open. The PR #8 results describe that branch, pending integration into main.

| Metric | Merged PR #7 | PR #8 | Completion requirement |
| --- | ---: | ---: | --- |
| Distinct legally demonstrated active DPS gems | 50 | 50 | At least 50 (met) |
| Distinct legally demonstrated supports | 101 | 101 | At least 100 (met) |
| Unresolved source family groups | 2,487 | 2,483 | All ordinary families resolved and deferred dependencies verified |
| Spirit rows missing verified cost dispositions | 680 | 680 | Every required cost disposition verified |
| Calculation regression tests | 318/318 | 318/318 reported | All pass |
| App regression tests | 453/453 | 453/453 reported | All pass |
| Quality and gain-focused tests | — | 12/12 independently checked; PR reports 13 focused tests | All applicable checks pass |

The Spirit runtime inventory contains 3,616 source rows across 49 gems, including 568 explicitly matched cost rows, 80 socket-configured rows, 2,288 verified other dispositions and 680 unresolved rows. Pinned source investigation associates the unresolved rows with 17 grant identities. The latest recorded runtime audit reports zero mismatches for checked costs.

Counts are scoped to their respective inventories and legal sample contexts. A family group can contain many level rows or repeated effects. Full supported DPS additionally requires resolved delivery and lawful, applicable input data.

#### Remaining gates

| Gate | Last recorded status |
| --- | --- |
| Item and passive coverage | Pass |
| Skill, support and Spirit coverage | **Open** |
| Mixed-build numerical evidence | Pass |
| Legality and dependency closure | Pass |
| Consumer and source correctness | Pass |

PR #7 repaired selection, reservation legality, Ward and reference provenance. Its exhaustive sweep completed 121,400 evaluations across 1,147 stat sets, with 4,515 qualifying DPS profiles and zero exceptions. PR #8 implements additional-quality effects for more Fire damage, more Attack Speed and gain-as-Fire, and documents ownership for five of the unresolved Spirit grants. Ownership does not yet establish their costs. The 101 support identities comprise 69 DPS and 32 average-hit witnesses. The four passing gates must be retained through final verification.

#### Immediate implementation priorities

1. Preserve the achieved active DPS and support coverage targets through shared, source-backed mathematical rules and actual legal runtime evaluations.
2. Resolve the 2,483 remaining source family groups in batches of mechanically equivalent rules, including alternate quality and precise deferred dependencies.
3. Establish authoritative Spirit cost dispositions for the 17 missing grant identities (680 source rows), including applicable support costs and reservation rules.
4. Preserve explicit unavailable results for unresolved mechanics, source data and illegal configurations.
5. Run the complete regression, reference, independence and browser checks on the integrated implementation.

#### Phase 3 exit criteria

The implementation meets both quantitative coverage targets, all ordinary source families have verified runtime interpretation, authoritative numerical comparisons pass, and the generated matrix records zero open mandatory gates. Run the following from `Path of Exile App/`:

```powershell
npm run poe2:verify-phase33 -- --require-complete
```

A successful exit, along with the required regression and independence checks, establishes Phase 4 readiness for mechanically covered objectives. Future mechanic expansions include remaining complex conversion, penetration, exposure, ailments, damage over time, recovery, minions, triggers and conditional interactions.

## Phase 4 — Constrained build optimization (planned)

Introduce an optimizer that evaluates legal passive allocations, equipment substitutions, support combinations and skill configurations against user-defined objectives and constraints. Use the independent calculation engine as the evaluation backend through the established metric-specific eligibility and comparison contract.

- Define objectives such as DPS, survival, resource capacity, resistance and weighted combinations.
- Generate mechanically legal candidates with explicit constraints and preserved character context.
- Search and rank bounded candidate sets, then expand to combined changes where appropriate.
- Explain predicted numeric deltas, trade-offs and the actual reasons a recommendation is eligible.
- Validate recommendations against canonical calculation and comparison results.

The Phase 4 entry condition is the completed Phase 3 readiness contract. The initial optimizer is limited to mechanically verified objectives and supported source data.

## Phase 5 — Character-aware crafting intelligence (planned)

Connect the crafting engine to character evaluation. Assess potential item upgrades, target modifiers, crafting strategies, outcome probabilities and expected resource costs in the context of the current character. Expand the Crafting Workshop, Rare Editor and Item Vault into a coherent item-upgrade workflow.

## Phase 6 — Mechanic interaction explorer (in progress)

**December 26, 2026.** [Theorycrafting → Discover](Path%20of%20Exile%20App/docs/THEORYCRAFTING.md)
now searches local rules forward and backward, proposes bridges and support
packages, and explains conditional steps and rejected combinations. Players can
save a concept, replay it across local catalog versions and try selected changes
against an isolated character. The [four benchmarks](Path%20of%20Exile%20App/docs/THEORYCRAFTING-BENCHMARKS.md)
and [verification record](Path%20of%20Exile%20App/docs/THEORYCRAFTING-QA.md)
distinguish verified rules from missing source coverage and unavailable metrics.
Broader numerical coverage still depends on the calculation roadmap. The Phase 4
readiness boundary remains in place.

Discover, explain and quantify interactions between skills, support gems, passives, ascendancies, unique items and conditional mechanics. Link each explanation and numerical estimate to supported calculation rules, source context and explicit assumptions. Expand mechanic coverage where needed to support meaningful interactions.

## Phase 7 — Character progression planning (planned)

Expand Build Lab into a progression system covering leveling, passive milestones, equipment transitions, gem progression, requirements and endgame objectives. Allow the player to plan character changes in a meaningful order and evaluate supported intermediate configurations.

## Phase 8 — Performance, accessibility and distribution (planned)

Optimize calculation speed, caching, memory consumption, rendering and optimization workloads. Improve accessibility, interface responsiveness, regression coverage, Electron packaging and release readiness.

## Project evidence and implementation references

- [Phase 3 mathematical guide](Path%20of%20Exile%20App/calculation-engine/poe2/PHASE3.md)
- [Phase 3.3 review and evidence](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE33-FINAL-REVIEW.md)
- [Phase 3.3 equipment and passive evidence](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE33-EQUIPMENT-PASSIVE-EVIDENCE.md)
- [Generated coverage matrix](Path%20of%20Exile%20App/calculation-engine/poe2/validation/phase33-rule-family-coverage.json)
- [Phase 4 readiness contract](Path%20of%20Exile%20App/calculation-engine/poe2/validation/PHASE4-READINESS.md)
- [Merged PR #7](https://github.com/choochiiix/POE-Companion/pull/7)
- [PR #8 quality mappings](https://github.com/choochiiix/POE-Companion/pull/8)
- [Calculation upgrade and remaining checks](Path%20of%20Exile%20App/docs/POE2-CALCULATION-UPGRADE-2026-12-30.md)
