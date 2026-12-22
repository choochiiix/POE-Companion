# Phase 3.3 final review

## December 22, 2026 · Strict recheck

At `3fc236c2`, the measured starting count was 2,476. The [Phase 3.4 changes](PHASE34-FINAL-REVIEW.md) reduced it first to 2,329 and then to [44](PHASE34-REMAINING.md) while preserving the original 114 active profiles and 101 support witnesses. The 680 original missing Spirit costs remain open. The [continuation](PHASE34-CONTINUATION.md) distinguishes 2,279 standalone scenarios from build eligibility and accounts for each additional exclusion and binding. The direct strict command exited 1. The following checkpoints retain their original denominators.

## Additional quality continuation

Phase 3.3 remains open. The shared quality resolver now recognizes the pinned
`active_skill_fire_damage_+%_final` "Deals ... more Fire Damage" wording,
`active_skill_attack_speed_+%_final` more Attack Speed, and unconditional
`active_skill_base_all_damage_%_to_gain_as_fire`. It scales the source
coefficient using the existing quality truncation and applies the modifier to
the selected socketed skill. Tests cover all 21 matching additional-quality
stat sets and selected Rapid Shot, Volcanic Fissure and Forge Hammer paths, including
an unallocated-node control. Other unresolved mechanics still gate their
dependent metrics; these mappings do not establish whole-skill DPS.

The fast family inventory now reports 2,483 unresolved groups, down from
2,487. The 17 missing Spirit grant identities and 680 required rows remain
unresolved. Five granting ascendancy nodes have been recorded in the
[Spirit evidence](../../../docs/PHASE33-SPIRIT-SOURCE-EVIDENCE.md); ownership
alone does not establish a reservation amount. Phase 4 is not ready.

The fresh strict verifier exited 1 with only `skill-support-spirit-coverage`
open. The measured matrix passed item/passive, mixed numerical evidence,
legality/dependency closure and consumer/source correctness, including the
isolated browser workflows. It retained 50 active DPS and 101 support
identities, 568 explicit Spirit cost rows, 80 socket-configured rows, 2,288
other proven source dispositions and zero Spirit cost mismatches. The 318
calculation tests and 453 app tests passed; the recursive renderer suite
passed 497 tests before the final gain-as-fire addition, followed by 13 focused
quality and gain tests. Renderer and app typechecks and the rebuilt renderer
passed through local executables. The independent historical whole-build
comparison reported 42 matches, 48 differences, 10 unavailable and 160
non-comparable fields; it is not an authoritative zero-mismatch result.

## December 22 PR 7 continuation

Phase 3.3 remains **open** while unresolved ordinary source families and
missing Spirit cost dispositions remain. The sampled legal profile sweep now
demonstrates 50 distinct selectable manually cast active DPS gem identities,
compared with 19 at the reviewed PR head. The support sweep demonstrates
101 distinct legal support identities (69 DPS and 32 average-hit witnesses),
compared with 79 at the reviewed head. The current rule-family audit identifies
2,487 unresolved families. The generated [completion
matrix](phase33-rule-family-coverage.json) records the exact qualifying
active and support IDs, their profiles, and the five mandatory gates.

The review repairs include one selected-group resolver for weapon-set
defaults, exact group identity in requirement collection and Spirit costs,
metric-specific reservation-efficiency dependencies, source-preserving Mana
reference recapture, and ordinary local Ward property resolution. Ward's
100 base plus 50% local increase is a synthetic arithmetic regression; no
spawnable affix is inferred. The editor allows disabling and re-enabling the
same selected group. A legal persistent configuration can be evaluated
independently of the chosen offensive skill.

The added active evidence covers an isolated unshocked Lightning Conduit,
one Bone Blast rune hit per use, the non-Parried Fangs of Frost primary
strike, both timed Phantasmal and Stormcaller Arrow impacts, cooldown-capped
Blade Conduit and His Foul Emergence without their ground debuffs, and the
uninfused single-landed-projectile Spark encounter. Attack sequence steps
resolve their own source damage effectiveness, conversion and action timing.
Other supported scenarios retain their explicit delivery and resource
conditions. Hexblast's hit stays available only with the evidenced curse
state; sustained curse reapplication timing remains unresolved.

Additional gem quality applies to the selected socketed offensive skill and
independently to enabled persistent groups. The Cast on Elemental Ailment
alternate coefficient demonstrates 40% increased reservation efficiency at
20 quality. Supports granting triggered or proxy children keep the child's
source damage separate from the linked active hit. Their unresolved delivery
continues to gate whole DPS.

The exact pinned Spirit investigation finds 680 missing cost rows belonging
to 17 grant identities. The [source census and grant investigation](../../../docs/PHASE33-SPIRIT-PINNED-TABLES.md)
records the checked tables, the exact IDs, and the distinction between a
missing cost and a known zero cost. No generic substitute cost is used.

The mixed numerical evidence recomputes 1,806 matching values across 92
builds, with two preserved non-authoritative Archmage mismatches. The separate
[whole-build comparison](whole-build-typescript-report-phase3.3-solo-review.json)
reports 42 matches, 48 differences, 10 unavailable and 160 non-comparable
fields in the historical corpus. The earlier captured artifacts are preserved.

App and renderer typechecks, the 453-test app suite and 495-test recursive
PoE2 renderer suite passed. The production bundle is rebuilt. The isolated
consumer, scenario, socketed Spirit and independence checks use ephemeral
loopback servers and fresh Edge profiles. The full strict verifier exited 1.
Item/passive, mixed-build numerical evidence, and legality/dependency closure
passed. Skill/support/Spirit coverage remains open; the consumer gate was
also open because `test-poe2-consumer-qa.mjs` failed during the 12-workflow
run. Its isolated retry passed with eight approved Doctor candidates and an
isolated Rare Editor preview. A fresh execution of the complete measured
gate matrix then passed all required consumer workflows and retained the
three earlier passing gates. Its sole open completion gate is
`skill-support-spirit-coverage`, which remains blocked by the missing cost
rows and unresolved source families. The all-level and quality-boundary
sweep completed successfully, evaluating 121,400 rows across 1,147 source
stat sets. It reconfirmed 50 qualifying distinct manually cast active DPS
identities across 4,515 positive legal profiles, with zero evaluation
exceptions. Reproduce it with
`node --experimental-strip-types scripts/report-poe2-phase33-legal-coverage.mjs --details --all-levels --quality-boundaries`.
The known external source gaps prevent claiming general Phase 4 readiness.

## December 21 wrap-up

Phase 3.3 remains **open**. Phase 4 general optimization is unready. The legal
production sweep currently demonstrates 19 distinct selectable, manually cast
active DPS gems and 79 supports, against targets of 50 and 100. The earlier
review below recorded 12 and 41. Run
`node --experimental-strip-types scripts/check-poe2-phase33-skill-completion.mjs`
for current identities, profiles and failures. The generated matrix may reflect
the last completed full verifier run.

The current worklist has 2,621 unresolved families under the completion check.
The Spirit runtime audit matches 568 explicit cost rows, identifies 80
socket-configured rows and 2,288 other source dispositions, and leaves 680 rows
without authoritative numeric costs. Runtime mismatches are zero. See
[the pinned-source audit](../../../docs/PHASE33-SPIRIT-PINNED-TABLES.md).

Implemented source-scoped hit, rate, gain, critical, reservation and conditional
support rules use explicit encounter state. Unknown states and unsupported
delivery remain ineligible. Additional gem quality is bounded to verified
single-skill cases. New pinned numerical verifiers and focused production tests
cover these rules. See the generated matrix and strict verifier output for the
latest completed gate results. The strict completion requirement remains unmet.

The app and renderer tests, renderer build and typechecks, and independence
check passed during this wrap-up. The full strict rerun reported failures and
was stopped at the requested time limit. Focused reruns passed for the stale
domain-gating, progression and skill-support checks. A new full strict run and
the latest browser workflows remain unverified. Earlier isolated browser
workflows passed. Readiness remains unverified until a full strict run passes.

## Historical review

## Skill, support and Spirit review

Phase 3.3 remains **open**. The current measured gate results and exact legal
identities are in [the generated matrix](phase33-rule-family-coverage.json).
The current legal sweep demonstrates 12 distinct manually castable active DPS
gems and 41 support gems against the required 50 and 100. The full worklist
contains 2,661 unresolved source families. These include conditional delivery,
alternate quality and other effects requiring individual review. The baseline
matrix recorded 4 source-screened DPS gems and 14 reviewed supports. Those
screening counts use different criteria from the legal runtime counts.
The baseline all-level runtime sweep found 14 DPS records, including 6 innate
and 8 other active records. That sweep did not enforce the new manually castable
identity and legal-context contract. The current additional midpoint and quality
boundary sweep found 18 DPS records before those identity filters.

The strict verifier exits 1 with only `skill-support-spirit-coverage` open.
`item-and-passive-coverage`, `mixed-build-coverage`,
`legality-and-dependency-closure` and `consumer-source-correctness` pass.
The independence check, app and renderer typechecks, production build, and
regression suites pass. The final isolated browser run passed all ten workflows
and found eight approved Doctor candidates. The app, calculation and renderer
suites passed 419, 284 and 301 tests respectively.

The Spirit audit covers 49 gems and 104 source sets. It finds 21 explicit-cost
sets, 62 sets without reservation evidence, 19 persistent sets without numeric
costs and 2 socket-dependent sets. Two of the 19 persistent sets are secondary
non-reserving effects. The runtime audit matches all 568 explicit
cost rows. It establishes 360 non-reserving rows and leaves 2,688 rows without
a verified cost disposition. See the source evidence linked below for the
identities and limitations.

Four new pinned Firebolt explosion comparisons cover Fire Attunement and
Elemental Penetration separately and together at 30% enemy fire resistance.
All eight hit and DPS values match within 0.000001. The reproducible verifier
is `calculation-engine/poe2/validation/reference-driven/verify-phase33-gain-penetration.mjs`.
The separate historical whole-build comparison reports 42 matches, 48
mismatches, 10 unavailable and 160 not comparable. The mixed evidence retains
1,806 matches and two non-authoritative Archmage mismatches.
The [skill worklist](phase33-skill-worklist.json) groups unresolved source
occurrences by identity and context. Its objective labels identify areas for
review and do not establish implementation or eligibility.

The independent engine now handles source-identified gain-as-extra and
penetration for linked supports, with source-scoped reservation efficiency.
The adapter resolves selected primary hits separately from unresolved
conditional secondary delivery. Focused tests cover gain ordering, penetration
flooring, legal linking, disabled supports and trigger energy loss. The
[Spirit evidence](../../../docs/PHASE33-SPIRIT-SOURCE-EVIDENCE.md) records
missing numeric costs and socket relationships. Those cases remain blocked.

The skill completion check requires 50 distinct manually castable active DPS
identities and 100 legally demonstrated supports. Run
`node --experimental-strip-types scripts/check-poe2-phase33-skill-completion.mjs`
to reproduce the identities and failures. Use `--midpoints --quality-boundaries`
with `scripts/report-poe2-phase33-legal-coverage.mjs` for the additional
level and quality sweep. The default sweep samples levels 1 and 20 at quality
zero. Earlier reviews below describe historical results.

## December 20 high-impact review

Phase 4 general optimization remains **not ready**. Strict verification exits
1 with item/passive coverage and skill/support/Spirit coverage open. Mixed
numerical coverage, legality/dependency closure and consumer/source correctness
pass. The consumer check ran ten fresh browser workflows. Earlier review
results below are historical.

The final strict run retained these results. The independence check exited 0,
and the build and typechecks passed. The catalog classifies fishing records as
source-only. Four ancillary non-hit support mappings were added without
claiming complete support coverage.

The mixed recomputation matches 1,806 values with two preserved
non-authoritative Archmage mismatches. Quality checks match four scalar values
in each of 12 cases, for 48 comparisons.
The separate reference comparison reports 42 matches, 48 mismatches,
10 unavailable and 160 not comparable. The app, calculation and renderer
suites passed 303, 169 and 250 tests respectively.

The same production eligibility sweep against HEAD `ea5d954` and the current
worktree found 16 → 39 distinct eligible hit records (21 → 49 sets) and 6 → 19
eligible DPS records (7 → 20 sets). The current hit total comprises 12
innate-default and 27 other active gem records. DPS comprises 11
innate-default and 8 other active gem records. The source kind does not
establish socketability. The sweep sampled 2,226 rows across 1,147 sets
at levels 1 and 20, quality zero, no supports, using a source-selected class,
real attribute gear and one compatible low-requirement weapon where applicable.
The final integration sweep reproduced these counts and found no lost eligible
gem IDs. New other active hit records include Bone Blast, Bone Cage, Blade Conduit, Blade of Night,
Charged Staff, Cobra Lash, Essence Drain, Lightning Warp, Shattering Palm,
Spark and Vile Disruption. New other active DPS records include Cobra Lash and Firebolt.
The remaining additions are the innate-default records described above.
These counts are lower bounds for these contexts, not a
complete survey of all legal builds. Thirty-four gems lacked a matching
low-requirement weapon in the sampled inventory.

Hit level rows increased from 42 to 98 and DPS level rows from 14 to 40.
Both runs tested the same 2,226 rows and 1,147 sets.

The catalog screen contains 681 rows, including 632 active and 49 Spirit
rows. Of these, 467 have at least one source damage-evidence tag, including
actor, DoT and hit flags. The catalog includes `sourceDamageTypes`,
source kind, typed conversion columns and shield-physical evidence. A separate source-profile screen identifies 44 hit
and 20 DPS gems under its assumptions. Neither screen proves legal build
eligibility. The target of 50 complete DPS gems and 100 complete support gems
remains unmet. Unreviewed ordinary families and source-specific applicability
keep both coverage gates open.

Run `& ./scripts/compare-poe2-phase33-legal-baseline.ps1` from the app directory
to repeat the comparison. The script archives the selected revision into a
temporary ignored directory, runs the identical harness on both trees and
cleans up. Use `-Revision <commit>` to select another baseline. The current
harness accepts `--all-levels` and `--details` when run directly with Node.
The latter includes per-gem reasons. Source-profile counts and unresolved
groups in the historical review below use different denominators.

### Earlier review records

## Decision

**Phase 4 general optimization is not ready.** Strict verification exits 1 with
two open gates. Mixed numerical evidence, legality/dependency closure and
consumer/source correctness pass. The bounded canonical evaluation path is
available for individually eligible metrics.

| Gate | Result | Evidence |
| --- | --- | --- |
| Item and passive coverage | Open | 1,638 unresolved source groups, including 1,458 tree-line groups and 180 item groups. Some are outside the modeled domain; remaining semantics and applicability need review and implementation. |
| Skill, support and Spirit coverage | Open | 2,728 unresolved groups, including alternate-quality, support and active effects. The source profiles still cover a limited subset of selectable skills. |
| Mixed builds | Pass | 92 cases, 1,806 matching comparisons and two preserved provisional Archmage mismatches. No authoritative mismatches. |
| Legality and dependencies | Pass | Focused prerequisite, unknown attribute, selected skill, support, reservation and encounter checks pass. |
| Consumers | Pass | Isolated workflow runner passes, including a positive Doctor recommendation and preview isolation. |

The [current matrix](phase33-rule-family-coverage.json) provides source examples
and dispositions. The previous matrix in the starting revision grouped 2,232
unresolved item/passive keys and 2,977 skill/support keys. The grouping and
domain filtering changed, so the differences are not counts of newly solved
formulas.

## Coverage and evidence

The current item/passive sweep contains 12,283 members in 2,618 groups.
Supported-context dispositions account for 2,994 members in 164 groups.
This includes 474 global item components, 557 local components, 72 added-pair
components, 218 scoped item components, 1,278 parsed tree lines and 305
attribute choices. These are contextual mappings whose application depends on
the actual build. They do not establish universal legality.

The skill sweep contains 251,925 occurrences in 3,292 groups. It reports
6,050 spell-range level occurrences, 1,280 cannot-be-evaded attack occurrences,
74 supported support occurrences and 33,360 effects outside hit magnitude.
Occurrences repeat across levels and are not distinct formulas. The separate
capability sweep covers 632 active gems, 717 supports and 49 Spirit gems.
At quality zero with one weapon, source profiles identify 18 attack hit/rate
sets and 14 attack DPS sets, plus 19 spell hit/rate sets and 5 spell DPS sets.
There are 13 fully mapped support stat sets under the audit's sample context.
124 Spirit sets have explicit cost data at some level, comprising 3,400
level rows. One support family converts Spirit reservation to life reservation.
Actual legality, quality, selected part, linked supports and encounter still
require evaluation.

Armour Breaker and Heavy Swing now use the selected strike's actual delivery
and source-scoped physical modifier. The pinned melee check matches 60 values.
Mixed v6-02 retains its unresolved Archmage offensive buff, so offence is
blocked while known reservation remains eligible. The previous blanket
delivery diagnostic was corrected. The local Chaos endpoint test uses pinned
56/105 affix values with a separately sourced weapon base; the affix has zero
spawn weight in the pinned pool. It establishes the local arithmetic, not
natural availability. Atziri's Communion converts 30 Spirit into 19.8% life
reservation before group rounding. Generic skill cost multipliers do not
scale Spirit.

The positive Doctor fixture changes hit DPS from 8.544375 to 25.633125,
with 3,068 Life and 75% fire, cold and lightning resistance. Illegal and unknown
variants are rejected, and an unchanged candidate fails the improvement
objective. The isolated UI reported eight passing bounded candidates and
preserved the working build during the Rare Editor preview.

The earlier progression evidence covers 730 pinned values. The controlled
Phase 3.2 record contains 838 values across 29 builds. The fresh mixed report
retains all original numerical comparisons and links shared provenance and
full contexts to the pinned inputs. Its two mismatches are non-authoritative.
The separate historical ten-fixture comparison reports 40 matches,
50 mismatches, 10 unavailable and 160 not comparable. It does not establish
whole-game parity.

## Verification

The app regression suite passed 265 tests, the calculation suite passed 131,
and the recursive PoE2 renderer suite passed 203. Engine and renderer type
checks and the production renderer build passed. Phase 3.1 passed eight
controlled cases. Phase 3.2 passed 59 synthetic assertions and 68 real
eligibility assertions. The PoE1 release check matched 190 comparisons.
Strict manifest and crafting audits passed. The independence check verified
removed endpoints return 404 and offline operation does not select an external
calculator.

Isolated Edge checks passed workspace, build flow, vault, cards, PoB workflow,
transfer, semantic roundtrip, import diagnostics, Build Intelligence and
consumer workflows. Character Defence, gear editor, tree and crafting checks
also passed. Transfer initially timed out during a renderer rebuild and passed
after the build finished. Browser profiles and ports were isolated.

The pinned game target is `poe2-1.0.0-hotfix9`. RePoE revision
`5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, tree revision
`73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18` and PoB2 revision
`3d6df1a6600976d50131baa5698e606f31e51db5` remain unchanged. The staged
PoB2 archive SHA-256 is
`7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8`.
Reference capture inputs and runner hashes remain preserved. No new reference
runtime or automatic provider selection was introduced.

## Implementation ownership

The ten Luna High assignments were integrated and checked by the orchestrator.

1. Global item semantics expanded source-ID mappings and contextual effects.
2. Local weapon work resolved five-type added ranges and local separation.
3. Equipment work integrated defensive properties, quality and Spirit bases.
4. Passive work added scoped weapon and delivery effects and deferred families.
5. Attack work added source-based profiles and exact attack timing.
6. Spell work added direct damage-range and selected-profile resolution.
7. Support work added source-identified damage, speed and critical effects.
8. Spirit work implemented support conversion and reservation accounting.
9. Legality and consumer work added a legal Doctor fixture and isolated QA.
10. Evidence work expanded source inventories, numerical checks and audit tests.

## Remaining work

Resolve the actual ordinary source families in the two open gates, including
their source-specific applicability and quality. Confirm that deferred
mechanics have precise metric dependencies. Expand source-backed attack,
spell and support profiles where the pinned data establishes the behavior.
The current unknown groups include genuine unsupported mechanics alongside
unreviewed source data; they cannot all be counted as implemented.
Rerun strict verification and isolated workflows after changes. No optimizer
search is included in this work.

## Equipment and passive completion

Gate 1, `item-and-passive-coverage`, passes the focused verifier. The generated
[rule-family matrix](phase33-rule-family-coverage.json) records the current
classification and the separate open skill, support and Spirit gate. The strict
command remains nonzero while that gate is open.

The source sweep covers 12,283 components. The prior matrix recorded 1,388
unresolved grouped keys and 2,780 unreviewed tree lines. The current sweep has
zero unresolved families and zero unreviewed tree lines. It records 3,389
supported component occurrences and 5,052 deferred occurrences, alongside
3,288 outside the character domain, 116 other-actor occurrences and 438
missing-source occurrences. Supported counts include contextual candidates and
cannot establish arbitrary build eligibility. Grouping changed from 2,601 to
2,578 keys as source meanings were refined, so the family totals are not a
one-to-one count of new equations.

The focused verifier checks 90 equipment/passive, 40 passive-hybrid and 90
scoped reference values with eligibility assertions. See
[rule evidence](PHASE33-EQUIPMENT-PASSIVE-EVIDENCE.md) for source scope and
implementation tests. The independent TypeScript engine remains the sole
production calculator.
