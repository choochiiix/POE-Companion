# Phase 4 calculation input contract

Status: **bounded subset verified** against pinned PoB2 v0.26.0 numerical results. This is evidence of
reference compatibility for the inputs below, not full game parity or unrestricted optimizer readiness.
The exact metric and class/level/skill/reservation allowlists are enforced by
[`eligibility.ts`](../eligibility.ts); applicable item, tree, skill, and reservation legality is derived
by the renderer's build models. Unknown and illegal results remain blocked.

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

The registry exposes the following metrics only within their registered captured contexts:

- Attributes: Strength, Dexterity, Intelligence; Life and Mana.
- Equipment and defence: Spirit, Armour, Evasion, Energy Shield; fire/cold/lightning/chaos resistance;
  player Accuracy, outgoing chance to hit, incoming chance to hit, and chance to evade an incoming hit.
- Reservation: capacity, used, and remaining Spirit.
- Offence: average hit and single repeating-hit DPS; incoming hit after supported defences.

Class/level pairs are compared exactly, never as independent class and level lists. Character progression
evidence covers Ranger 1/2/80/100, Warrior 1/80, and Sorceress 1. The captured offence configurations
cover Warrior 1/3 with Skewer part 1 and Sorceress 1/3 with Power Siphon part 1. Defence is limited to
the captured Warrior level 10 context; the equipment Armour scope also includes the captured Warrior
level 3 attack variants. Resistance evidence covers explicit penalties 0 and −60 only. Reservation
capacity/use/remaining covers Warrior level 50 with exactly Herald of Ash level 1 and no support.

Supported offence candidates must retain the exact captured skill, part and permitted link set:

| Skill | Part | Supported links | Core exclusions |
| --- | --- | --- | --- |
| `Metadata/Items/Gems/SkillGemSkewer` | 1 | none; `Metadata/Items/Gems/SupportGemHeavySwing` | No conversion, penetration, ailments, DoT, multiple hits, triggers, or conditional delivery. |
| `Metadata/Items/Gems/SkillGemPowerSiphon` | 1 | none; `Metadata/Items/Gem/SupportGemDeliberation` | Same single-hit scope; no unsupported projectile or conditional effect. |

Both offence metrics require the same supported class/level pair, weapon set, selected skill/part,
support set, target Evasion/distance and target resistances across candidates. Accuracy, critical
chance/multiplier, local weapon rolls, and all materially relevant source requirements must be known.
Only normalized explicit `BASE`, `INC`, and `MORE` modifiers and the locally resolved item properties
covered by the registered data are eligible. Candidate item, passive, or gem-level changes must also
pass the exact legality models. Unsupported effects, imported point-budget guesses, missing source
records, and a context outside an allowlist yield `unknown` or `rejected`; a numeric subtotal is not an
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
