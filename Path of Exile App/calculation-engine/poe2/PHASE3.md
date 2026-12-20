# PoE2 Phase 3 calculation guide

Target patch: `poe2-1.0.0-hotfix9`. The independent engine is the only production calculation path. Its
versioned formula and provenance records live in `rules.ts`; `calculatePoe2()` remains a pure evaluator
of normalized input. Renderer adapters resolve local records and current build context before calling it.

Phase 3.3 remains in progress. The pinned game export lacks the additional attack-time field and
intrinsic sceptre Spirit values; affected results stay provisional rather than treating absent data as
zero. The reference application is used only for isolated development comparisons. See
[Phase 4 readiness](validation/PHASE4-READINESS.md) for the current eligibility contract and evidence.

## Calculation order

1. Resolve the released class, explicit level, source records, selected weapon set, selected skill/part,
   active groups, encounter inputs and source diagnostics.
2. Resolve item-local armour, Evasion, Energy Shield, five-type weapon damage, local attack speed,
   critical chance and Accuracy before adding item contributions to the character. `alreadyRolled` item
   properties are not rolled again.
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
| Spirit capacity and reservation | Explicit capacity plus all enabled persistent groups for the active weapon set, using exact levels | Captured Warrior 50 / Herald of Ash 1 case compares 100 capacity, 30 used, 70 remaining; exact level/stat-set data and legality checks | Other campaign states and unnormalized support costs stay unknown |
| Requirements | Item/gem level and known attribute requirements; invalid slot, deficit and unknown statuses | RePoE item requirements and skill `requiredLevel`; adapter and progression tests | Gem attribute weights do not provide exact attribute thresholds; self-contribution legality stays unknown |
| Modifier stacking | Flat, summed increased/reduced and multiplicative more/less in stable order | `modifiers.ts`; synthetic order/scope tests | Overrides, conversion, complex conditionals and unidentified wording are unsupported |
| Local equipment | Local defence rolls and five-type weapon ranges resolve before global totals; exact already-rolled state is retained | Pinned PoB2 captures exercise all five local damage types, local/global changes, 79/25/19 defence ratings, raw/import equivalence, and inactive-set isolation | Ambiguous text, quality, and socket effects remain unavailable |
| Player resistances | Flat percentage-point modifiers, explicit campaign penalty, 75% default maximum and 90% modeled hard cap | Pinned PoB2 controlled cases capture reward-free totals, explicit 0/−60 penalties, and reward deltas; synthetic boundary tests retain cap coverage | Community applicability and uncaptured reward configurations remain conditional |
| Armour | `armour / (armour + 10 × physical hit)`, capped at 90%, per physical hit | Pinned PoB2 geared build and 100/1000 physical-hit probes; `CalcDefence.lua:57-69,442-459` | Non-physical Armour interactions are out of scope |
| Accuracy and Evasion | 6 Accuracy per level after level 1 and per Dexterity; player Evasion base 7 with no level scaling; directional hit formulas; attack distance affects hit chance | Pinned PoB2 character and Skewer cases plus incoming directional hit case; source in `CalcDefence.lua:37-44` and GGG 0.3.1 Player Changes | GGG note predates Hotfix 9; target Evasion/distance and monster Accuracy must be supplied; enemy level curves are not inferred |
| Energy Shield | Sum resolved item-local Energy Shield before supported global modifiers | RePoE item base stats and item-local resolver tests | Damage routing, recharge, recovery and special transformations are out of scope |
| Gem level scaling | Exact selected level and stat-set only; no level-1 fallback or interpolation | Captured Skewer and Power Siphon levels 1/2 at known character levels; pinned RePoE snapshot | Other skills and unsupported actors/effects remain outside the verified subset |
| Five-type hit damage | Physical, Fire, Cold, Lightning and Chaos ranges; supported attack weapon effectiveness and spell rows | Real Skewer/Power Siphon `evaluateBuild` comparisons, local-roll variants, target resistances, and compatible supports | Conversion, penetration, ailments, DoT, projectile counts, and secondary hits are not modeled |
| Speed and critical | Exact activation time, local weapon speed/crit and supported global modifiers; expected crit and hit chance where inputs are supplied | Captured attack rate, crit chance/multiplier, per-landed-hit and per-activation outputs; pinned PoB2 `CalcOffence.lua` | Only registered skill/part/support configurations qualify; action caps and unsupported crit confirmation are excluded |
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
