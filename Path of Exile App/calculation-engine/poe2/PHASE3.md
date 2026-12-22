# PoE2 Phase 3 calculation guide

## Current Phase 3.3 status — PR #8

The independent TypeScript engine remains the sole production calculator. The measured matrix demonstrates 50 legal active DPS gems and 101 legal supports (69 DPS and 32 average-hit witnesses), meeting both targets. PR #8 reduces the unresolved family groups to 2,483; 680 Spirit cost rows across 17 grants remain outstanding. The strict verifier exits 1 with only the skill/support/Spirit gate open. General Phase 4 optimization remains unready. See the [current review](validation/PHASE33-FINAL-REVIEW.md) and [roadmap](../../../POE2-PROJECT-ROADMAP.md). Earlier reviews below are historical.

## December 20 high-impact review

The independent TypeScript engine remains the sole production calculator.
Strict verification exits 1 with item/passive and skill/support/Spirit
coverage open. Mixed numerical, legality/dependency and consumer/source
correctness passed, including ten fresh browser workflows. General Phase 4
optimization remains unready.
The independence check exited 0. Build and typechecks passed, as did the
303 app, 169 calculation and 250 renderer tests. Quality checks matched
48 scalar comparisons across 12 cases.

The final production eligibility sweep compares the same harness against
HEAD `ea5d954` and the worktree. Hit records increased from 16 to 39 and DPS
records from 6 to 19 in the sampled contexts. The current totals include
12 and 11 innate-default records respectively, plus 27 and 8 other active
gem records. Source kind does not establish socketability.
The sweep uses levels 1 and 20, quality
zero, no supports, a source-selected class, real attribute gear and one matching
weapon where applicable. It does not prove every compatible build or level.
Run `& ./scripts/compare-poe2-phase33-legal-baseline.ps1` from the app directory.
See the [final review](validation/PHASE33-FINAL-REVIEW.md) for limitations.
The catalog screen covers 632 active and 49 Spirit rows. Its 467 rows with
damage-evidence tags include actor and DoT flags. A source-profile screen
reports 44 hit and 20 DPS gems under screening assumptions. The targets of
50 complete DPS gems and 100 complete supports remain unmet.
Catalog source fields include source kind, damage types, typed conversions
and shield-physical evidence.
Fishing records are classified as source-only. Four ancillary non-hit
support mappings do not establish complete support coverage.

### Earlier reviews

## Current Phase 3.3 implementation

The [current family matrix](validation/phase33-rule-family-coverage.json) measures source dispositions and executable rule evidence. The strict completion decision remains open. The production path resolves selected skill definitions and exact level rows, local and global equipment properties, scoped tree effects, support applicability and Spirit-to-life reservation. Hit-only and whole-DPS capability are separate. Source capabilities alone do not establish legal build eligibility.

The active profile uses complete source effects to distinguish independent hit quantities from delivery and conditional mechanics. Explicit cannot-be-evaded attack flags bypass target Evasion for that attack. Passive effects outside the modeled domain retain scoped diagnostics. The melee support regression follows the selected hit's delivery; the mixed v6-02 Archmage case remains blocked for unresolved persistent offence while its reservation can be known.

Run `node --experimental-strip-types scripts/verify-poe2-phase33.mjs --require-complete` from the app directory. The new mixed numerical report and historical reports are separate. The [Phase 4 contract](validation/PHASE4-READINESS.md) defines canonical evaluation and exclusions. Earlier sections below describe prior reviews.


## Rule-family review

Global item stat translation now shares `item-stat-mapping.ts` and
`added-damage-mapping.ts`. Non-attack added ranges require a linked source base.
Scoped passive clauses use `scoped-stat-lines.ts` with the selected skill and weapon context.
Support compatibility uses the selected grant, and source-identified Area and
Melee Physical support effects are resolved only for established delivery.
`support-effects.ts` translates ordinary source-identified damage, speed and
critical effects with their actor scope and signed values.
The [family inventory](validation/phase33-rule-family-coverage.json) groups
source occurrences and retains unresolved contexts. Its group counts include
source variants and should not be read as distinct implemented formulas.
Strict Phase 3.3 remains open.

## Phase 3.3 completion review

Phase 3.3 remains open. The current strict evidence and source coverage are
recorded in [the readiness contract](validation/PHASE4-READINESS.md) and
[coverage matrix](validation/phase33-coverage-matrix.json). The mixed
corpus distinguishes positive numerical evidence from unsupported persistent
effects and illegal requirements. Ordinary quality, local composite damage,
passive identity and import reconciliation have additional regression coverage.
Run `pnpm run poe2:verify-phase33 -- --require-complete` from the app directory.

Target patch: `poe2-1.0.0-hotfix9`. The independent engine is the only production calculation path. Its
versioned formula and provenance records live in `rules.ts`; `calculatePoe2()` remains a pure evaluator
of normalized input. Renderer adapters resolve local records and current build context before calling it.

Phase 3.3 remains in progress. RePoE omits some mechanics available in the pinned PoB2 development
data. The skill generator now imports exact per-level `additionalAttackTime` rows where the grant ID
and level match, and pinned sceptre base data supplies intrinsic Spirit for all 16 released sceptres.
Rows without a matching source remain unknown rather than defaulting to zero. The reference
application and its data are used only for development comparisons and source inspection. See
[Phase 4 readiness](validation/PHASE4-READINESS.md) for the current eligibility contract and evidence.
The machine-readable [Phase 3.3 coverage matrix](validation/phase33-coverage-matrix.json) is
regenerated by `node --experimental-strip-types scripts/audit-poe2-phase33-coverage-matrix.mjs`.

## Calculation order

1. Resolve the released class, explicit level, source records, selected weapon set, selected skill/part,
   active groups, encounter inputs and source diagnostics.
2. Resolve item-local Armour, Evasion, Energy Shield and Spirit, five-type weapon damage, local attack
   speed, critical chance and Accuracy before adding item contributions to the character. `alreadyRolled`
   item properties are not rolled again.
3. Apply class attributes and flat/increased/more modifiers, then derive Life, Mana and Accuracy. Check
   equipped item and gem requirements against the resolved attributes; self-contribution and absent
   requirement data are marked unknown.
4. Aggregate eligible modifiers in stable source/id order. Local modifiers stay out of character totals.
5. Apply only explicitly present campaign reward effects before dependent attribute/resource derivation.
   Missing reward state leaves the affected metric conditional. Spirit capacity remains unknown until
   its reward/base context is explicit; enabled persistent groups then resolve costs from exact levels.
6. Resolve the selected skill's exact pinned stat-set and gem-level row. Use its exact damage values,
   effectiveness, attack/cast time and attack-speed modifier when present. Unsupported actors,
   deliveries, supports and missing levels remain diagnostics.
7. Calculate five-type single-hit damage, supported rates, critical expectation and the attack hit chance
   from the selected player's Accuracy and supplied target Evasion. Unknown encounter resistance or
   critical inputs make the result partial and block comparison gates.
8. Calculate explicit incoming landed hits with supported physical Armour and player resistances. The
   output is before Evasion; no avoidance, block, deflection, conversion, damage shifting, guard, Energy
   Shield routing, Ward or recovery is inferred.

## Rule coverage and limits

| Domain | Implemented behavior | Evidence and verification | Current limit |
| --- | --- | --- | --- |
| Attributes | Read the released class's pinned Strength, Dexterity and Intelligence; apply normalized modifiers | RePoE `characters.json`, commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`; engine and adapter tests | RePoE is an export; unsupported conditional effects remain diagnostics |
| Life and Mana | Class base + level progression + Strength/Intelligence additions, then supported modifiers and explicit reward modifiers | Pinned PoB2 traces at Ranger 1/2/80/100, Warrior 1/80, Sorceress 1; single-reward variants; see `validation/PHASE32-REFERENCE-INVESTIGATION.md` | Reference compatibility is not game-client confirmation; unresolved applicable rewards make the metric conditional |
| Campaign reward state | Stable optional reward IDs; present/absent/unknown controls; mutually exclusive Act 4 choices; flat attribute, Life/Mana, Spirit, and resistance effects | Explicit reward-only and endgame-penalty PoB2 captures, secondary 1.0 reward checklists, storage validation, and tests | Community transcriptions, not GGG machine-readable confirmation. Never infer completion from a fixture or level. |
| Spirit capacity and reservation | Explicit campaign capacity plus intrinsic item Spirit, supported local Spirit rolls, and all enabled persistent groups for the active weapon set | Captured Warrior 50 / Herald of Ash 1 case compares 100 capacity, 30 used, 70 remaining; pinned PoB2 sceptre bases give 100 Spirit for all 16 released sceptres; local `local_spirit_+%` rolls resolve through the item property engine | Other campaign states and unnormalized support costs stay unknown; pinned source agreement does not establish broad catalog coverage |
| Requirements | Item/gem level and known attribute requirements; invalid slot, deficit and unknown statuses | RePoE item requirements and skill `requiredLevel`; adapter and progression tests | Gem attribute weights do not provide exact attribute thresholds; self-contribution legality stays unknown |
| Modifier stacking | Flat, summed increased/reduced and multiplicative more/less in stable order | `modifiers.ts`; synthetic order/scope tests | Overrides, conversion, complex conditionals and unidentified wording are unsupported |
| Local equipment | Local defence rolls and five-type weapon ranges resolve before global totals; exact already-rolled state is retained | Pinned PoB2 captures exercise all five local damage types, local/global changes, 79/25/19 defence ratings, raw/import equivalence, and inactive-set isolation | Ambiguous text, quality, and socket effects remain unavailable |
| Player resistances | Flat percentage-point modifiers, explicit campaign penalty, 75% default maximum and 90% modeled hard cap | Pinned PoB2 controlled cases capture reward-free totals, explicit 0/−60 penalties, and reward deltas; synthetic boundary tests retain cap coverage | Community applicability and uncaptured reward configurations remain conditional |
| Armour | `armour / (armour + 10 × physical hit)`, capped at 90%, per physical hit | Pinned PoB2 geared build and 100/1000 physical-hit probes; `CalcDefence.lua:57-69,442-459` | Non-physical Armour interactions are out of scope |
| Accuracy and Evasion | 6 Accuracy per level after level 1 and per Dexterity; player Evasion base 7 with no level scaling; directional hit formulas; attack distance affects hit chance | Pinned PoB2 character and Skewer cases plus incoming directional hit case; source in `CalcDefence.lua:37-44` and GGG 0.3.1 Player Changes | GGG note predates Hotfix 9; target Evasion/distance and monster Accuracy must be supplied; enemy level curves are not inferred |
| Energy Shield | Sum resolved item-local Energy Shield before supported global modifiers | RePoE item base stats and item-local resolver tests | Damage routing, recharge, recovery and special transformations are out of scope |
| Gem level scaling | Exact selected level and stat-set only; structured item-granted levels use spell, damage-type, melee, projectile, and attribute-requirement scopes; no level-1 fallback or interpolation | Captured Skewer and Power Siphon levels 1/2; adapter tests cover every mapped structured level scope and saved/effective level separation | Trap/minion scopes and unsupported actors remain outside the verified subset; source applicability and broad reference coverage remain partial |
| Five-type hit damage | Physical, Fire, Cold, Lightning and Chaos ranges; supported attack weapon effectiveness and spell rows | Real Skewer/Power Siphon `evaluateBuild` comparisons, local-roll variants, target resistances, and compatible supports | Conversion, penetration, ailments, DoT, projectile counts, and secondary hits are not modeled |
| Speed and critical | Exact weapon period, per-level additional attack time, skill and global speed modifiers, local weapon speed/crit, and expected crit/hit chance where inputs are supplied | Pinned PoB2 `CalcOffence.lua` source trace and generated Armour Breaker (0.15 s) / Skewer (0 s) level rows; adapter tests cover levels 1, 10 and 20 | Only definitions with exact mapped timing rows can pass the timing profile; broad per-skill numerical comparison is still open; action caps and unsupported crit confirmation are excluded |
| Metric validity | Per-metric runtime input status and reasons, plus a separate Phase 4 eligibility result requiring registered external evidence, exact context, and applicable legality | Real `evaluateBuild` coverage, negative legality cases, `eligibility.ts`, and `validation/phase32-controlled-corpus.json` | Eligibility is bounded to the exact class/level, skill/support, reservation, and encounter scopes in `validation/PHASE4-READINESS.md` |

## Source identity

- GGG passive tree: tag `1.0.0`, commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`.
- GGG player mechanics: [0.3.1 Player Changes](https://www.pathofexile.com/forum/view-thread/3862213), lines 158–162. The note specifies player base Evasion 7 with no level scaling and a distinct hit formula against players/minions. No later Hotfix 9-specific verification is in the pinned repository.
- RePoE data: version `1.0.0.2.8`, commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`.
- External development comparison only: PoB2 `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5`.
- The game patch, exported data revision, and reference-tool revision are separate pins. New captures
  and trace scripts are kept in `validation/reference-driven/`; historical fixture and capture bytes
  remain protected.

These rules do not establish full game parity. A `partial` result, unavailable metric, or mismatch must
remain visible; neither the captured PoB2 values nor imported displayed totals are production inputs.
See `validation/README.md`, the [Phase 3.1 discrepancy ledger](validation/phase31-discrepancy-ledger.json),
the [controlled analytical corpus](validation/phase31-controlled-corpus.json), and the
[Phase 4 input contract](validation/PHASE4-READINESS.md).

`isPoe2MetricInputComplete()` reports runtime input completeness only. Candidate ranking and comparison
must use `evaluatePoe2Phase4Eligibility()`, which additionally requires registered numerical evidence,
an exact supported class/level and skill/reservation context, and applicable legality. The registry
closes the gates only for the bounded subset defined in `validation/PHASE4-READINESS.md`.

## External comparison status

The historical ten-build reports remain available for before/after diagnosis and retain their input
limitations. The new controlled corpus and its 29 numerical reference cases are reported separately in
`validation/whole-build-typescript-report-phase3.2-reference-driven.json`; it records 838 comparisons
with zero failures. Current historical report counts and unresolved input differences are summarized
in `validation/phase31-discrepancy-ledger.json`. The original reference capture, XML fixtures, source
manifest, and their protected hashes remain unchanged.
