# Phase 4 calculation input contract

Status: **partial Phase 3.3 generalization**; the bounded Phase 3.2 subset was verified against pinned PoB2 v0.26.0 numerical results. This is evidence of
reference compatibility for the inputs below, not full game parity or unrestricted optimizer readiness.
Attribute, Life, Mana, resistances, player Accuracy, Armour, Evasion, Energy Shield and directional incoming
hit/evade eligibility now use the released class and level 1–100
domain, with the requested identity matched against the calculation result. Per-metric mechanic
coverage and context restrictions are enforced by
[`eligibility.ts`](../eligibility.ts); applicable item, tree, skill, and reservation legality is derived
by the renderer's build models. Unknown and illegal results remain blocked.
The [machine-readable Phase 3.3 coverage matrix](phase33-coverage-matrix.json) records
source inventories separately from applicability, numeric reference evidence, and legality.

Mastery effect data remains a concrete source gap. The pinned GGG 1.0.0 tree has 435 mastery
markers and no selectable effect records. After verifying the pinned PoB2 v0.26.0 archive hash,
`TreeData/0_5/tree.json` contained 368 mastery-marker records with empty `stats`, and
`TreeData/0_5/tree.lua` contained no `masteryEffects` data table. The adapter leaves a selected
mastery without a normalized effect unresolved, so dependent metrics remain blocked. No effect
text or numeric values are inferred from the marker name or artwork.

## Phase 3.2 reference-driven result

The verifier passes all six gates and ten required real-evidence rows. The separate reference-driven
report contains 29 controlled `evaluateBuild` inputs and 838 metric comparisons with zero failures,
plus three incoming-hit probes, nine raw/manual-import equivalence comparisons, and three inactive-set
checks. Reference values were captured before the production formula corrections. The candidate report
records expected, actual, delta, units, tolerances, input and source hashes, and resolved context.

Pinned source: PoB2 `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5`, archive SHA-256
`7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8`. Game data remains RePoE
`1.0.0.2.8` / `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, and tree data GGG `1.0.0` /
`73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`. PoB2 is an explicit development reference only; normal
calculation, tests, and builds use the Companion's TypeScript engine and captured values.

| Gate | Status | Captured evidence |
| --- | --- | --- |
| 1. Progression, Life, Mana, resistance | Verified | Ranger levels 1/2/80/100; Warrior 1/80; Sorceress 1; single-reward deltas and the explicit −60 penalty case. |
| 2. Equipment and modifiers | Verified | Physical/fire/cold/lightning/chaos local rolls; global damage and passive variants; nonzero defences; raw versus already-rolled import and inactive weapon-set checks. |
| 3. Real attack and spell | Verified | Skewer part 1 at gem levels 1/2, with no support and Heavy Swing; Power Siphon part 1 at levels 1/2, with no support and Deliberation. Captured damage, rate, critical, hit chance where applicable, and DPS. |
| 4. Defence and hit chance | Verified | Warrior level 10 gear: 79 Armour, 25 Evasion, 19 Energy Shield; physical hits of 100 and 1000, a fire hit of 100, and directional hit chances. |
| 5. Legality and Spirit | Verified | Legal attack/spell/support configurations and Warrior level 50 Herald of Ash level 1: 100 capacity, 30 reserved, 70 remaining. Illegal and unknown requirement, tree, support, and over-reservation cases are rejected or remain unknown. |
| 6. Metric validity and eligibility | Verified | `evaluateBuild` real cases establish numerical eligibility only after per-metric validity, exact context and applicable equipment/passive/skill/reservation legality pass. |

The verifier also checks 59 inherited/new synthetic numeric assertions and 68 real metric/legality
eligibility assertions. These support regression coverage; they do not substitute for the captured
external values.

## Supported optimizer input scope

The registry exposes these metrics subject to their registered rules, inputs and legality:

- Attributes: Strength, Dexterity, Intelligence; Life and Mana.
- Equipment and defence: Spirit, Armour, Evasion, Energy Shield; fire/cold/lightning/chaos resistance;
  player Accuracy, outgoing chance to hit, incoming chance to hit, and chance to evade an incoming hit.
- Reservation: capacity, used, and remaining Spirit.
- Offence: average hit and single repeating-hit DPS; incoming hit after supported defences.

The common progression gate accepts all ten released classes and integer levels 1–100 when runtime
inputs and applicable legality are complete. A 1,000-case actual-adapter analytical test checks the
source class bases and progression equations. A separate 50-case pinned PoB2 capture covers all ten
classes at levels 1, 2, 37, 99 and 100 with explicit absent rewards; a further 20 cases cover
penalties −37 and −120. The 730 exact attribute, resource, rating and resistance comparisons pass
through `scripts/verify-poe2-phase33-progression.mjs`.
These include many zero defensive ratings and do not independently establish all equipment effects. The older
Phase 3.2 reference cases include Ranger 1/2/80/100, Warrior 1/80, and Sorceress 1. Offence captures
include Warrior 1/3 with Skewer part 1, Sorceress 1/3 with Power Siphon part 1, and both skills on
Monk level 10. The common class/level domain now applies to these established offence configurations,
defence ratings, resistance and incoming landed-hit calculations. Elemental resistance penalties must
match the calculated input and fall between −200 and 0. Reservation eligibility checks the selected
source stat set, levels, support identity, computed cost, and applicable legality rather than a captured
configuration. Eight new pinned cases cover no reservation, Heralds of Ice and Thunder, Withering Presence,
Archmage, two heralds, a disabled gem and over-reservation; these are representative evidence, not an
allowlist.
Pinned PoB2 v0.26.0 base data supplies an intrinsic Spirit value of 100 for each of the 16 released
sceptres. The item generator verifies the source hash and base identities, and the calculation adapter
applies the property through the local item resolver. Structured `local_spirit_+%` rolls use the same
item-local calculation path and remain scoped to their weapon set. Unknown campaign reward state still
leaves the corresponding capacity and reservation authority conditional.

A separate seeded mixed corpus (`0x33c0ffee`) contains 30 explicit builds across all ten classes,
levels 37, 50, 80 and 99, two established offence mechanics, three support selections, rolled gear,
a passive effect and six reservation configurations. The pinned-reference verifier checks 360 numeric
values and the legality/eligibility of each build. It is still a limited sample of item, passive and
skill families, and does not close their catalog-wide coverage gaps.

Offence eligibility requires a matching selected definition and stat set, a source-derived mechanic
profile with no unresolved effects relevant to the metric, verified support mechanics, complete inputs,
and applicable legality. Firebolt and Frostbolt provide new pinned-reference positive cases for average
hit; their whole-skill DPS remains unknown because delivery multiplicity is not established. Four new
Skewer support configurations, Considered Casting, and Rapid Casting pass their captured hit and DPS
comparisons. The reviewed Ice Nova base set also passes hit and DPS checks at multiple gem levels;
alternate sets remain unresolved. Charged Slash's
conversion and timing differ from the reference and remain unsupported. Coverage of unreviewed skill
flags and effects remains conservative; these examples do not establish full catalog coverage.
The RePoE skill export omits additional attack timing, so the generator now supplements exact
per-definition grant and per-level values from the pinned PoB2 v0.26.0 skill tables. A source-mapped
level row with no `additionalAttackTime` field means zero. A missing grant or level row stays unknown.
PoB2 scales weapon attack rate by the skill speed modifier and adds additional time divided by the
same factor. This is equivalent to adding the exact additional time to the weapon period before the
engine applies that skill speed factor. Armour Breaker supplies 0.15 seconds at its levels and Skewer
has a mapped zero. Current adapter tests exercise selected levels 1, 10 and 20. The broader real
attack/support and mixed-build reference gate remains open, and PoB2 remains development evidence
only, not a runtime provider.

Both offence metrics require the same class and level, weapon set, selected skill/part,
target Evasion/distance and target resistances across candidates. Each link set must independently
be supported and legal. Accuracy, critical
chance/multiplier, local weapon rolls, and all materially relevant source requirements must be known.
Only normalized explicit `BASE`, `INC`, and `MORE` modifiers and the locally resolved item properties
covered by the registered data are eligible. Candidate item, passive, or gem-level changes must also
pass the exact legality models. Unsupported effects, imported point-budget guesses, missing source
records, or unreviewed effects yield `unknown` or `rejected`; a numeric subtotal is not an
eligibility result.

`evaluatePoe2Phase4Eligibility()` is the central gate. `validity[metricId].status === 'verified'` means
only that runtime inputs are complete. A real comparison must also supply the relevant class/level,
skill/support or reservation context, explicit applicable legality, and matching comparison context.
Do not interpret this registry as general authorization to rank every supported metric across arbitrary
builds; Phase 4 search itself is not implemented here.

## Evidence and exclusions

The source-backed investigation and intermediate-value tables are in
[`PHASE32-REFERENCE-INVESTIGATION.md`](PHASE32-REFERENCE-INVESTIGATION.md). The new expected values and
comparison results are in [`reference-driven/phase32-reference-candidate.json`](reference-driven/phase32-reference-candidate.json)
and [`whole-build-typescript-report-phase3.2-reference-driven.json`](whole-build-typescript-report-phase3.2-reference-driven.json).
The historical ten-fixture comparison remains independently visible in
[`phase31-discrepancy-ledger.json`](phase31-discrepancy-ledger.json); it is not replaced by the new
controlled corpus. See [`README.md`](README.md) for verification commands and evidence provenance.

PoB2 agreement establishes only compatibility with the pinned reference for the enumerated subset.
Game-client confirmation was not captured. Unsupported conversion, penetration, exposure, ailments,
DoT, recovery, minions, triggers, avoidance, block, deflection, damage shifting, guard, Energy Shield
routing, Ward, complex uniques, and unnormalized item/socket/support effects remain outside this contract.
