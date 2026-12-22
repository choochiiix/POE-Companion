# Phase 4 calculation input contract

## December 22, 2026 · Closed

The [strict matrix](phase33-rule-family-coverage.json) still reports an open skill, support and Spirit gate. The [Phase 3.4 review](PHASE34-FINAL-REVIEW.md) adds conditional hit, timing, Energy and summon evidence. The owner’s at-most-100 target for this pass is met with [44 groups open](PHASE34-REMAINING.md). The 2,279 isolated scenarios require explicit assumptions and remain outside automatic scoring. Six unresolved reservation modifiers are counted in the 44. The 680 missing original costs are tracked independently. A component estimate, a skill with missing target state, and a group without verified affordability cannot establish a rankable whole-skill upgrade. Preserve the eligibility and comparison gates. The following milestones are historical.

## Additional quality continuation

Phase 4 remains unready. Three additional-quality source forms have been mapped,
but the current family sweep still has 2,483 unresolved groups and the 17
Spirit grants still lack required cost dispositions. See the
[final review](PHASE33-FINAL-REVIEW.md) for scope and evidence; no broader
optimization readiness follows from the new mappings.

## December 22 PR 7 readiness decision

General Phase 4 optimization remains **unready**. The sampled active target
now demonstrates 50 eligible selectable manually cast DPS identities and
101 qualifying support identities. The exhaustive 121,400-row level and
quality sweep reconfirms the 50 active identities. The
[current completion matrix](phase33-rule-family-coverage.json) records the
exact support profiles, remaining source dispositions, and all five gate
results. The final measured matrix has only the skill/support/Spirit gate
open. The full strict verifier exited 1. The 17 grant identities without
authoritative Spirit costs remain unavailable for their affected reservation
objectives. The corresponding 680 level rows and the remaining ordinary
family gaps prevent completion.

The bounded evaluation contract remains `evaluateBuild`,
`evaluateBuildMetricEligibility` and `comparisonGate`. Persistent reservation
legality checks the actual applicable groups through a weapon swap, including
always-reserved groups in another set. An unrelated offensive skill selection
is unnecessary for a verified reservation objective. Exact source identity,
level, quality, applicable equipment and supports, and required encounter
conditions must accompany offence comparisons. Explicit single-hit and
multiple-impact cases establish only the encounter they describe; unknown
secondary delivery, trigger children, debuff state and resource supply keep
material objectives ineligible.

## December 21 readiness decision

General Phase 4 optimization remains **unready**. The latest legal sweeps show
19 selectable active DPS identities and 79 demonstrated supports, below the
required 50 and 100. The Spirit runtime audit leaves 680 rows without verified
numeric cost dispositions. The skill worklist has 2,621 unresolved families.
See the [final review](PHASE33-FINAL-REVIEW.md) and rerun
`node --experimental-strip-types scripts/check-poe2-phase33-skill-completion.mjs`
for current evidence. The [generated matrix](phase33-rule-family-coverage.json)
records the last completed full verification.

For bounded candidates, use `evaluateBuild`, `evaluateBuildMetricEligibility` and
`comparisonGate`. Supply the exact selected grant, stat set, level, quality,
enabled links, active weapon set and required encounter conditions. Conditional
hit scenarios and resource conversions must be independently verified for the
objective. Missing source costs, unsupported delivery and unmapped additional
quality keep affected metrics unavailable. A verified hit alone cannot authorize
whole-skill DPS. The earlier reviews below are historical.

## Skill and Spirit completion review

General Phase 4 optimization remains **unready**. Use the metric-specific
eligibility and comparison contract below for bounded candidates only. A
selected primary hit cannot establish the total DPS of a skill with unresolved
secondary hits, triggers, repeats or conditional delivery.

The current legal sweep demonstrates 12 active DPS identities and 41 support
identities against targets of 50 and 100. The generated
[coverage matrix](phase33-rule-family-coverage.json) contains the exact
identities and evaluated profiles. It also records 2,661 unresolved source
families and 2,688 Spirit rows without a verified cost disposition.

The engine now resolves source-identified gain-as-extra and penetration for
legal linked supports. Gain uses the base remaining after intrinsic conversion
and does not recursively gain from other gained damage. Penetration follows
the pinned PoB2 `CalcOffence.lua` zero-floor rule. Reservation efficiency is
resolved separately from generic skill cost multipliers. Unknown reservation
costs and socket-dependent costs without socket relationships remain blocked.

Run `node --experimental-strip-types scripts/check-poe2-phase33-skill-completion.mjs`
for the measured identities, selected profiles and gate failures. The generated
[worklist](phase33-skill-worklist.json) and [Spirit source evidence](../../../docs/PHASE33-SPIRIT-SOURCE-EVIDENCE.md)
record unresolved source scope. The [current matrix](phase33-rule-family-coverage.json)
records the strict decision. Earlier reviews below are historical.

## December 20 high-impact status

General optimization remains **not ready**. Strict verification exits 1 with
item/passive and skill/support/Spirit gates open. Mixed numerical,
legality/dependency and consumer/source gates passed, including ten fresh
browser workflows. Use the
metric-specific contract below only when each candidate independently passes
eligibility and comparison checks. A hit-only result cannot authorize DPS.

The final same-harness production sweep found 39 eligible hit records and
19 DPS records, compared with 16 and 6 at HEAD. The hit count includes
12 innate-default and 27 other active gem records. DPS includes 11
innate-default and 8 other active gem records. Source kind does not establish
socketability. The sweep samples levels 1 and 20,
quality zero, no supports, source-selected class and attribute gear, and one
compatible low-requirement weapon. Run
`& ./scripts/compare-poe2-phase33-legal-baseline.ps1` from the app directory
to repeat the comparison. These results do not establish coverage for other
levels, links, gear, quality or encounter contexts. See the
[final review](PHASE33-FINAL-REVIEW.md) for gate and evidence details.
The final strict run exited 1 with these two coverage gates open. The
independence check, build and typechecks passed.
The separate source-profile screen reports 44 hit and 20 DPS gems under
screening assumptions. These counts do not establish legal eligibility.
The targets of 50 complete DPS gems and 100 complete supports remain unmet.

### Earlier contract and reviews

## Current Phase 3.3 decision

General Phase 4 optimization remains **not ready**. The strict verifier retains the five mandatory gates. Item/passive and skill/support/Spirit source coverage remain open. The generated [current matrix](phase33-rule-family-coverage.json) records the actual outcomes and unresolved examples. Earlier sections below are historical.

The supported input contract uses `evaluateBuild`, `evaluateBuildMetricEligibility` and `comparisonGate`. Evaluate each candidate independently with the same objective and applicable encounter context. Preserve actual source IDs and rolls, class and level, campaign rewards, allocated tree and attribute choices, active weapon set, selected skill definition/stat set/part/level/quality, linked supports and persistent groups. A normalized engine result alone cannot establish legality.

Eligible objectives are the individually verified attributes, pools, resistances, ratings, directional hit chance, supported hit/critical/rate/DPS and Spirit capacity/reservation metrics. Eligibility is metric-specific. Attack accuracy requires target Evasion unless the selected source explicitly cannot be evaded. Incoming hit chance requires enemy Accuracy. Incoming landed damage requires applicable hit and resistance inputs. Unsupported conversion, penetration, routing, ailments, recovery, minions, triggers, complex delivery, conditions and persistent offensive buffs remain gated where material. Atziri's Communion converts Spirit reservation to a life reservation, which must be known and validated. Unknown values cannot authorize a candidate.

The [Phase 3 guide](../PHASE3.md) and [consumer audit](CONSUMER-AUDIT.md) describe implementation and evidence. Source profile counts describe capabilities under their stated assumptions, not legal build counts. The independent TypeScript engine remains the sole production calculator.

## Bounded candidate contract

| Candidate change | Required context and eligible objectives |
| --- | --- |
| Equipment or rolls | Exact base, item quality and rolled/local state, slot and weapon set, requirements and applicable scope. Evaluate verified pools, ratings, resistances and supported offence. |
| Passives | Connected allocation, class/variant and attribute choices, active weapon-set allocation and selected skill/weapon scope. Evaluate verified attributes, pools, resistances and scoped offence. |
| Skill level or quality | Exact selected grant, stat set, part, level and quality, weapon and timing data. Evaluate supported hit, critical and rate metrics. Whole DPS also requires resolved delivery. |
| Linked support | Selected level, quality, compatibility, duplicate and requirement checks, source effect scope and active group. Evaluate supported metrics and reservation independently. |
| Persistent group | Enabled state, active set, source cost, support conversion and life/Spirit availability. Evaluate capacity, used and remaining reservation where verified. |
| Encounter | Explicit campaign state and matching objective-specific enemy inputs. Attack hit chance needs target Evasion unless always-hit applies. Damage needs relevant target resistances. Incoming chance needs enemy Accuracy. |

Use `evaluateBuildMetricEligibility` for each objective and `comparisonGate`
for candidate pairs. Preserve diagnostic reasons and reject illegal, unknown or
unsupported objectives. Known intermediate values do not authorize whole DPS.
The [final review](PHASE33-FINAL-REVIEW.md) records open coverage and verification.


## Rule-family completion review

Phase 4 general optimization remains **not ready**. The strict verifier reports
open item/passive, skill/support/Spirit, mixed numerical and consumer gates.
The legality/dependency gate passes its focused checks, which do not establish
every prerequisite variant. See [the new family inventory](phase33-rule-family-coverage.json)
for the measured gaps. The earlier coverage matrix and reference captures remain
separate and unchanged.

Use `evaluateBuild` followed by `evaluateBuildMetricEligibility` and
`comparisonGate` for canonical candidate evaluation. Compare the same objective
and relevant encounter, character and weapon-set context. Supported changes may
include equipment, passives, linked supports and gem levels. Each candidate must
independently establish legality and metric validity. Preserve selected grant,
stat set, part, exact level and quality. A known subtotal cannot authorize an
unknown metric. Unsupported delivery, conditional effects, conversion and
persistent offensive buffs remain blocked for affected objectives. The normalized
`calculatePoe2` API alone cannot establish canonical build legality.

## Phase 3.3 completion review

**Open.** The strict verifier still fails. This contract describes the bounded
calculation path available for validation and previews. It does not authorize
general candidate ranking.

Use `evaluateBuild` with canonical build data and the pinned character, item,
tree and skill catalogs. Use `evaluateBuildMetricEligibility` for each objective
and the shared comparison gate for candidate pairs. The low-level
`calculatePoe2` and `evaluatePoe2` APIs accept normalized inputs and cannot
establish build legality on their own. Preserve source IDs, actual rolls,
selected definition, stat set, effective level, quality, active weapon set,
enabled links and persistent groups. Require explicit campaign state and
objective-specific encounter inputs.

The implemented mathematical families include attribute and resource
progression, flat and increased local and global properties, multiplicative
more modifiers, resistances, Armour, Evasion, Energy Shield, Accuracy, critical
expectation, attack and cast rates, five damage types and Spirit reservation.
Ordinary item quality applies to local physical damage and defences. Exact
skill and support effects remain subject to the source profile. Hit and
whole-skill DPS have separate validity. Unsupported persistent offensive buffs,
conversion, penetration, exposure, ailments, damage over time, complex delivery,
minions and unresolved conditional effects cannot authorize affected metrics.

Strength feeds Life and requirements. Intelligence feeds Mana and requirements.
Dexterity feeds Accuracy and requirements, and Accuracy feeds attack hit chance
and DPS. Local item properties feed character ratings and weapon profiles.
Armour and relevant resistances feed incoming landed damage. Evasion and enemy
Accuracy feed incoming hit and evade chances. Gem level, quality and support
effects can affect hit, rate, requirements and reservation. Spirit capacity and
enabled reservation costs determine remaining Spirit. Unknown requirements,
including unresolved attribute contributions, prevent dependent authority.
Compare the same objective and relevant encounter context, including enemy
Accuracy for incoming hit chance, with independently legal candidates.

The component audit distinguishes candidate mappings, deferred effects,
unreviewed lines and absent mastery data. Recognition alone does not establish
applicability. The numerical report separates positive comparisons from
unsupported or illegal builds. See `phase33-coverage-matrix.json` for the
current measured gaps and `CONSUMER-AUDIT.md` for call sites.

### Completion evidence

| Gate | Status | Evidence and remaining work |
| --- | --- | --- |
| Item and passive coverage | Open | 3,108 modifier records and 911 distinct stat IDs remain in the catalog. The component audit reports 1,058 unreviewed item components and 3,778 unreviewed tree lines. These counts include effects whose applicability has yet to be established. All 435 mastery markers lack selectable effect data in the pinned sources. |
| Skill, support and Spirit | Open | Of 632 active gems, 21 have clean hit profiles with source fields, and 4 have clean DPS profiles. The earlier hit count was 18. Of 717 supports, 14 are fully reviewed by the source-line inventory. Of 49 Spirit gems, 21 have explicit cost rows. The per-level component audit retains unreviewed and alternate-quality effects. |
| Mixed builds | Open | 92 builds contain 44 positive, 45 unsupported persistent-offence and 3 illegal attribute cases. There are 1,806 numerical matches and two provisional Archmage mismatches. Only the 876 matches in positive cases establish whole-case agreement. Additional family evidence remains missing. |
| Legality and dependencies | Open | Focused checks pass for the covered cases. Duplicate granted effects and unresolved prerequisites remain unknown. Full prerequisite and encounter coverage evidence is incomplete. |
| Consumers and sources | Open | Source audit and isolated browser checks cover the main workflows. The targeted Doctor scenario produced no approved upgrades. Complete positive and negative evidence for every consumer remains outstanding. |

The v7 candidate comparisons verify an Armour change of 6, a Dexterity
change of 12 and a scoped passive hit change of 1.05 against the pinned
reference. For example, `phase33-mixed-v7-31` gives 17.85 expected and
17.849999999999998 calculated average damage with passive 28061.
The v8 quality corpus verifies rate and critical chance for 12 cases.
Ice Strike rate changes from 1.96 to 2.352 per second at quality 20, and
Flicker Strike critical chance changes from 6.8% to 8.16%. Whole-skill
eligibility remains unknown for both. The v8 report preserves provisional
damage discrepancies.

For v7 zero-Spirit cases, the reference trace records a zero base and no
other Spirit modifiers or reservations. The upstream displayed value is 1.
The report preserves that raw value and compares the traced base only under
those conditions. This is not a correction to the Companion formula.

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

## Phase 3.3 equipment and passive completion

The focused `item-and-passive-coverage` gate passes. The current generated matrix
retains the separate skill, support and Spirit gate as open. Phase 4 readiness
therefore remains incomplete. Run `pnpm run poe2:verify-phase33-item-passive`
from the app directory.

The audit covers 12,283 source components and 4,881 stat-bearing tree nodes.
All stat-bearing nodes are reviewed, and 1,467 contain only supported dispositions.
Other effects include separately deferred mechanics and unavailable source fields.
Runtime dependency checks preserve unknown results where those effects can change
a requested metric. See [equipment and passive evidence](PHASE33-EQUIPMENT-PASSIVE-EVIDENCE.md).
