# PoE2 Phase 3 calculation guide

Target patch: `poe2-1.0.0-hotfix9`. The independent engine is the only production calculation path. Its
versioned formula and provenance records live in `rules.ts`; `calculatePoe2()` remains a pure evaluator
of normalized input. Renderer adapters resolve local records and current build context before calling it.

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
| Life and Mana | Class base + level progression + Strength/Intelligence additions, then supported modifiers and explicit reward modifiers | `classes.json`; community guides dated 2026-12-09; level 1/2/80/100 analytical cases | Community formulas predate Hotfix 9; unresolved applicable rewards make the metric conditional |
| Campaign reward state | Stable optional reward IDs; present/absent/unknown controls; mutually exclusive Act 4 choices; flat attribute, Life/Mana, Spirit, and resistance effects | Secondary 1.0 reward checklists; pure engine, storage validation, UI controls, and analytical corpus | Community transcriptions, not GGG machine-readable confirmation. Never infer completion from a fixture or level. |
| Spirit capacity and reservation | Explicit capacity plus all enabled persistent groups for the active weapon set, using exact levels | RePoE skill level/stat-set reservations; multi-group, set and unknown-cost tests | Campaign Spirit rewards and unnormalized support costs stay unknown |
| Requirements | Item/gem level and known attribute requirements; invalid slot, deficit and unknown statuses | RePoE item requirements and skill `requiredLevel`; adapter and progression tests | Gem attribute weights do not provide exact attribute thresholds; self-contribution legality stays unknown |
| Modifier stacking | Flat, summed increased/reduced and multiplicative more/less in stable order | `modifiers.ts`; synthetic order/scope tests | Overrides, conversion, complex conditionals and unidentified wording are unsupported |
| Local equipment | Local defence rolls and five-type weapon ranges resolve before global totals; exact already-rolled state is retained | RePoE item base/mod records; local/global and already-rolled adapter tests | Ambiguous/ranged text, quality and socket effects remain unavailable |
| Player resistances | Flat percentage-point modifiers, explicit campaign penalty, 75% default maximum and 90% modeled hard cap | Pinned item/passive records and cap/penalty tests | Community applicability and permanent quest reward state are not confirmed by the build contract |
| Armour | `armour / (armour + 10 × physical hit)`, capped at 90%, per physical hit | Patch 1.0 community mechanics guide and variable-hit analytical tests | Community guide labels Patch 1.0; non-physical Armour interactions are out of scope |
| Accuracy and Evasion | 6 Accuracy per level and Dexterity; player Evasion base 7 with no level scaling; monster formula for outgoing attacks and the player-specific GGG formula for incoming hits; optional player distance penalty | GGG 0.3.1 Player Changes notes; community Accuracy guide dated 2026-12-09; boundary/directional analytical tests | GGG's 0.3.1 note predates Hotfix 9 and has no target-specific confirmation; enemy level curves are not inferred |
| Energy Shield | Sum resolved item-local Energy Shield before supported global modifiers | RePoE item base stats and item-local resolver tests | Damage routing, recharge, recovery and special transformations are out of scope |
| Gem level scaling | Exact selected level and stat-set only; no level-1 fallback or interpolation | RePoE normalized skill snapshot, source commit above; exact/missing-level tests | Some stat lines describe unsupported actors or mechanics rather than a complete hit model |
| Five-type hit damage | Physical, Fire, Cold, Lightning and Chaos ranges; supported attack weapon effectiveness and spell rows | Pinned RePoE gem/item rows; range and local/global analytical tests | Conversion, penetration, ailments, DoT, projectile counts and secondary hits are not modeled |
| Speed and critical | Exact activation time, local weapon speed/crit and supported global modifiers; expected crit where inputs are supplied | Pinned attack/cast time and item records; unit/order/boundary tests | Missing base crit/multiplier blocks comparability; action caps and crit confirmation are unresolved |
| Metric validity | Per-metric verified/conditional/unavailable/unsupported/illegal status and reasons; consumer gates use the same validity map | Engine tests, adapter integration tests, metric-specific comparison/constraint checks | This gate prevents use of unknown values; it does not replace independent accuracy evidence or every legality check |

## Source identity

- GGG passive tree: tag `1.0.0`, commit `73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18`.
- GGG player mechanics: [0.3.1 Player Changes](https://www.pathofexile.com/forum/view-thread/3862213), lines 158–162. The note specifies player base Evasion 7 with no level scaling and a distinct hit formula against players/minions. No later Hotfix 9-specific verification is in the pinned repository.
- RePoE data: version `1.0.0.2.8`, commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`.
- External development comparison only: PoB2 `v0.26.0`, commit `3d6df1a6600976d50131baa5698e606f31e51db5`.
- The game patch, exported data revision, and reference-tool revision are separate pins. No raw source,
  capture, fixture, generator, or provenance hash is changed by this guide.

These rules do not establish full game parity. A `partial` result, unavailable metric, or mismatch must
remain visible; neither the captured PoB2 values nor imported displayed totals are production inputs.
See `validation/README.md`, the [Phase 3.1 discrepancy ledger](validation/phase31-discrepancy-ledger.json),
the [controlled analytical corpus](validation/phase31-controlled-corpus.json), and the
[Phase 4 input contract](validation/PHASE4-READINESS.md).

## External comparison status

The preserved pre-Phase 3 report is 12 matches, 48 mismatches, 40 unavailable and 160 not comparable. Phase 3 classified the same ten fixtures and ten numeric metrics as 39 matches, 51 mismatches, 10 unavailable and 160 not comparable. Phase 3.1 writes a new schema 2 report at `validation/whole-build-typescript-report-phase3.1.json` and preserves these same classifications and tolerances. Player Evasion remains 7 at base with no level scaling, matching all ten fixtures; incoming hit chance uses the player-specific formula recorded in GGG 0.3.1. The new per-metric trust gate suppresses values affected by missing campaign state, unsupported effects, or relevant unresolved requirements while leaving independently established metrics available. The 51 historical mismatches and ten unavailable Spirit values remain open in `validation/phase31-discrepancy-ledger.json`; eight hand-derived analytical controlled cases do not replace external real-gem evidence. The original report, captures, XML fixtures, source manifest and hashes remain unchanged.
