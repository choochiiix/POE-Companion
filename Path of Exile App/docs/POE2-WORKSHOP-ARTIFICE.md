# Artifice currency evidence and implementation

Research retrieved 2026-12-22. Primary local source is `data-sources/poe2/items/raw/base_items.json` and `mods.json`, RePoE commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511` (`1.0.0.2.8`). Project target is `poe2-1.0.0-hotfix9`; precise source equivalence remains unproven. Current web corroboration includes [GGG 0.5.0 notes as quoted by Lockit](https://lockit.gg/poe2/crafting/) and the [PoE2 wiki Alloy page](https://www.poe2wiki.net/wiki/Alloy), both read 2026-12-22; they may describe later patch content and are not treated as pin authority.

## Alloys

The 13 metadata IDs are `Metadata/Items/Currency/CurrencyVerisiumAlloy1` through `CurrencyVerisiumAlloy13`. Their raw labels are Runic, Adaptive, Protective, Expansive, Swift, Cyclonic, Prismatic, Mystic, Sovereign, Celestial, Transcendent, The Runebinder's, and The Runefather's Alloy. Raw description: remove a random modifier and augment a Rare item with a guaranteed modifier. Community-researched effect-to-item-class relationships are in `poe2/artifice-rules.ts` (46 exact effect rows). Each selected modifier is sourced by exact raw mod ID, copied from pinned `mods.json`; it is zero-spawn-weight and therefore intentionally is not discoverable by ordinary `engine.mods` random pool selection.

The external [alloy mapping investigation](https://github.com/frankthetank001/POE2-PathOfCrafting/blob/main/docs/knowledge/datasets/alloys.md), read 2026-12-22, explains that 49 `Alloy*` records exist but only 46 have confirmed Alloy+slot bindings. It explicitly defers three mappings (`AlloyLocalWardIncreasePercent2`, `AlloyManaNearbyAllyAttackSpeedHybrid1`, `AlloySpiritPresenceAreaOfEffectHybrid1`). This implementation does not guess those mappings. Confirmed broad item types are retained exactly as that dataset provides them.

Compatibility modeled: Rare only; no pending/special state; at least one unfractured explicit modifier removable; one crafted modifier maximum; sufficient item level; target class must match a sourced effect. Apply removes one random unfractured modifier, rolls the exact forced modifier's pinned integer ranges, stores its mod ID and currency ID on the rolled line, and sets `craftedId`. Item-side certification can inspect `craftedId`, `modifier.id`, and `modifier.sourceId`.

Unresolved patch question: whether all alloys may remove a desecrated/revealed modifier. The generic described “random modifier” implies yes, but the project item state has custom handling. No explicit exception was found; do not treat a fractured modifier as removable.

## Fluxes

Four resistance Flux IDs are verified locally:

| ID suffix | Name | Description |
|---|---|---|
| `CurrencyArcaneFluxFire` | Blazing Flux | Transform random Cold or Lightning Resistance modifier into equivalent Fire Resistance |
| `CurrencyArcaneFluxCold` | Chilling Flux | Transform random Fire or Lightning Resistance into equivalent Cold Resistance |
| `CurrencyArcaneFluxLightning` | Crackling Flux | Transform random Fire or Cold Resistance into equivalent Lightning Resistance |
| `CurrencyArcaneFluxChaos` | Void Flux | Transform random Fire, Cold, or Lightning Resistance into equivalent Chaos Resistance |

Raw target is Magic or Rare; item-level gate 65. The implementation identifies a source and target resistance modifier only when text, group, affix and numeric range shape match after replacing the element term; it changes exactly one random eligible modifier and maps values by ordered stat. If a corresponding target isn't in the engine catalog, the action is rejected. This avoids fabricating a resistance tier or range. No Flux Omen effect is documented. The source says “equivalent,” not exact preservation semantics for every transformed hybrid mod; exact value remapping should be tested in client for hybrid resistance records.

The fifth currency in this group is Perfect Flux, `Metadata/Items/Currency/CurrencyUpgradeInherentTo20`, whose pinned description is “Upgrades the Skills on an item to Level 20.” It is separate from the four Arcane resistance Fluxes. Perfect Flux is implemented for items carrying a verified `grantedSkills` record: it adds `perfectFlux` provenance with the exact skill IDs and an effective level-20 override. It leaves the generated `grantedSkills.level` as provenance and **preserves the current support-socket count**. No grant record, already level-20 grant, or repeat application is rejected. See [the pinned grant map and level/socket rules](POE2-WORKSHOP-GRANTS.md). The crafting item model validates the override; the manual character-item consumer currently rejects imports with `perfectFlux` because it does not apply that override to character calculations yet.

Flux behavior changed between sources: raw text calls the target “equivalent”; the live [PoE2 Wiki Flux page](https://www.poe2wiki.net/wiki/Flux) says the value is rerolled in the resulting tier, and its [Void Flux page](https://www.poe2wiki.net/wiki/Void_Flux) describes elemental tiers 8–5 improving by two Chaos tiers and tiers 4–3 improving by one. The implemented ordinary tier map is elemental `*Resist1..8` to Chaos `ChaosResist1..6`: tiers 1–2 remain the same tier, 3–4 improve by one, and 5–8 improve by two. Other element conversions require an exact target record with matching affix and stat ranges. The [1.0 currency preview](https://vaal.tools/currency/1-0-preview/void_flux/) reports that Flux changes one random modifier and cannot create a duplicate target-type modifier; fractured, crafted, and family-conflicting records are not conversion candidates. Hybrid or nonstandard resistance lines without an exact supported mapping remain blocked rather than guessed.

## API and constraints

`artificeNames` maps exact raw currency ID → display name. `artificeForcedMods(engine,base)` returns source-only Alloy records applicable to a base class; the engine merges these into its by-ID lookup. `validateArtificeRoll(engine,item,row)` checks currency provenance, Alloy item-class/crafted-slot identity, and exact stat bounds. `artificeGrantedSkills(engine,base)` returns raw base skill IDs when present. `canApplyArtifice` and `applyArtifice` are pure with caller-provided deterministic RNG and optional active Omen names. Alloys are modeled for 46 supported effects. The four resistance Fluxes use verified tier/equivalent mappings; fractured and crafted modifiers are excluded. Perfect Flux records a level-20 override for verified item grants. Selection among eligible removals/conversions uses uniform legal sampling because exact game weights are unpublished; this is an explicit model assumption.

Jeweller's Orb support for verified equipment grants lives in `targets.ts`, not this module. It changes the grant's recorded support-socket count to the selected tier (3/4/5) and records the exact currency ID; it does not change ordinary item sockets. See [the grant guide](POE2-WORKSHOP-GRANTS.md). `workshop.ts` dispatches Alloys, the four resistance Fluxes, and Perfect Flux by exact metadata ID to `artifice.ts`; callers still own inventory consumption and session-history behavior.
