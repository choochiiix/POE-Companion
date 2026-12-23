# PoE2 Workshop Orb and Omen Evidence

Research date: 2026-12-22. Target project pin: game `poe2-1.0.0-hotfix9` (per `docs/POE2-SOURCES.md`); RePoE commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, export `1.0.0.2.8`. This guide records reference descriptions and source conflicts; use pinned raw data for stable IDs/tags and do not silently import later behavior.

## Sources and confidence

- [PoE2DB Omen catalog](https://poe2db.tw/us/Omen), retrieved 2026-12-22: item descriptions/effects, page lines 63–344. Live community database; exact patch applicability is unclear.
- [PoE2DB Crafting](https://poe2db.tw/us/Crafting), retrieved 2026-12-22: currency eligibility/effects, lines 10–63; documents Exalted/Perfect Exalted, Perfect/Corrupted Essences, desecration and item classes.
- [Mobalytics Omen guide](https://mobalytics.gg/poe-2/guides/omen-crafting), retrieved 2026-12-22: Whittling modifier-level semantics and same-tag Homogenising, lines 159–194; Catalyst odds explicitly unknown; Chance vs Ancients and Sanctification lines 202–212.
- [PoE2DB Fractured Modifiers](https://poe2db.tw/us/Fractured_Modifiers), retrieved 2026-12-22: Fracturing Orb requires a rare with four *Fracturable* modifiers, not merely four displayed modifiers.
- [Pinned RePoE commit](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data), target snapshot `1.0.0.2.8`; use exact raw currency IDs, tags, levels, affix types, and base eligibility. Project source guide says exact Hotfix 9 equivalence is not established.

Live sites may reflect later data (search results include 0.5.5); descriptions are useful evidence but not proof of Hotfix 9 behavior. Retrieval date does not mean current web text was present in the target patch.

## Ordinary orb baseline (counts and floors)

| Orb | Baseline outcome | Target / count detail |
|---|---|---|
| Orb of Alchemy | Normal or Magic → Rare, four random explicit modifiers | Four total; ordinary non-Jewel rare cap is 3 prefixes + 3 suffixes, Jewel cap 2+2. Alchemy Omens choose maximum count on one side while respecting those caps. |
| Divine Orb | Reroll implicit and unlocked explicit numeric values within the original ranges | The [PoE2 Wiki Divine Orb mechanics](https://www.poe2wiki.net/wiki/Divine_Orb) and [Crafting table](https://www.poe2wiki.net/wiki/Crafting) both specify both kinds. Blessed limits this to implicits. |
| Fracturing Orb | Fracture one random eligible modifier | Rare with at least four fracturable modifiers; any number of ineligible displayed lines do not satisfy the threshold. Existing fractured item is forbidden. |
| Exalted Orb | Add one random explicit mod | Rare, subject to open side cap, item-level pool and family conflicts. Greater Exaltation adds two; directional controls restrict each added mod. |
| Regal Orb | Magic → Rare, add one random mod | Homogenising/directional Coronation modify the added mod. |
| Chaos Orb | Rare: remove one eligible explicit and add one random explicit | Omen can constrain removal to side/lowest mod and can target Waystone special action. Recompute pool after removal. |

These counts are supported by PoE2DB Crafting (retrieved 2026-12-22) and the community crafting pages; validate patch-specific exceptions before treating them as authoritative for every special item class.

### Granted skills and Jeweller's Orbs

Jeweller's Orbs also target **verified skills granted by equipment**. The engine records grant identities, generated level, support-socket count, and (after a Jeweller use) the exact source currency ID on `Item.grantedSkills`. Lesser, Greater, and Perfect Jeweller's Orbs set the granted skill's support-socket count to 3, 4, and 5 respectively; they do not add ordinary item sockets. A tier is rejected when the grant already has that many or more support sockets. Only equipment with a grant record certified against the pinned grant map is eligible. Standalone skill gems remain supported separately. See [the granted-skill evidence and mapping](POE2-WORKSHOP-GRANTS.md).

## Alloys and Fluxes (verified against pinned 1.0 item data)

The pinned raw source is `data-sources/poe2/items/raw/base_items.json`, RePoE export `1.0.0.2.8` at commit [`5fd57bd592f1d08a9768e3283aa14ba7fbc71511`](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data). The 13 Verisium Alloy IDs and their 46 base-class-specific forced modifier records are checked by `node scripts/poe2-workshop-artifice.mjs`. Alloys require Rare items and add one guaranteed Alloy modifier after removing an eligible explicit modifier. Fractured modifiers remain protected; the directional Crystallisation Omens choose which side can be removed. Existing crafted modifier or special/pending state blocks Alloy use. The 46 guaranteed modifier definitions are retained outside `engine.mods` and must enter the engine lookup through `artificeForcedMods` so imports can validate them by provenance.

The four Arcane Fluxes are drop-level 65, stack 10, and their pinned directions require a Magic or Rare item:

| Raw ID suffix | Name | Pinned 1.0 effect |
|---|---|---|
| `CurrencyArcaneFluxFire` | Blazing Flux | Random Cold or Lightning resistance modifier → equivalent Fire resistance |
| `CurrencyArcaneFluxCold` | Chilling Flux | Random Fire or Lightning resistance modifier → equivalent Cold resistance |
| `CurrencyArcaneFluxLightning` | Crackling Flux | Random Fire or Cold resistance modifier → equivalent Lightning resistance |
| `CurrencyArcaneFluxChaos` | Void Flux | Random Fire, Cold or Lightning resistance modifier → equivalent Chaos resistance |

In 1.0 each use changes one eligible modifier, not every matching modifier, and cannot create a second modifier of the same output type. It rerolls the numeric value. Fractured modifiers cannot be transformed (0.5.1 Hotfix 8). The item must have an eligible explicit modifier; implicits and unrelated lines are not candidates. The target type may already be present, but a conversion is not legal if it would create a duplicate output family. The engine samples eligible lines and legal target rolls uniformly as an illustrative model; exact odds are not documented.

Source conflict: the [older Flux wiki page](https://www.poe2wiki.net/wiki/Flux), retrieved 2026-12-22, still describes the original 0.5 behavior that transformed *all* matching modifiers. The pinned raw descriptions say “a random” modifier, and the reproduced [1.0 patch notes](https://exilesbase.com/poe2/patch-notes/1.0.0) change Fluxes to one random modifier and prevent same-type duplicates. The [0.5.1 Hotfix 8 notes](https://www.reddit.com/r/PathOfExile2/comments/1u0vsrr/) separately say fractured modifiers can no longer be transformed. The implemented Chaos tier map is T1–2 same tier, T3–4 improved by one, T5–8 improved by two. This uses the later wiki tier mapping as evidence; 1.0 notes do not independently restate it. Exact eligible source and target records are checked against pinned data; conversions without a mapped equivalent remain unavailable.

Perfect Flux has raw ID `Metadata/Items/Currency/CurrencyUpgradeInherentTo20`, drop level 75, stack 10, and description “Upgrades the Skills on an item to Level 20.” The [PoE2 Wiki granted-skill list](https://www.poe2wiki.net/wiki/List_of_passive_skills_granting_skills) and [skill page](https://www.poe2wiki.net/wiki/Skill), retrieved 2026-12-22, confirm that Perfect Flux sets skills granted by an item to level 20 and applies to all those skills. Local raw base data has `skills_granted` on 58 item bases; `artificeGrantedSkills(engine, base)` exposes their exact metadata identities. Perfect Flux changes the granted skill level, not the skill socket count; Jeweller's Orbs control sockets separately.

Perfect Flux is supported for verified equipment grants. It records a `PerfectFluxState` containing the exact granted skill IDs, source currency ID, and level-20 override; the grant's recorded generated level remains as provenance, and its existing support-socket count is preserved. Items without a validated `grantedSkills` record, already level-20 grants, and repeated Perfect Flux overrides are rejected. The operation changes granted skill level, not support sockets. `validatePerfectFlux(engine,item)` certifies the state against grant identities. See [the grant evidence and level mapping](POE2-WORKSHOP-GRANTS.md).

## Omen inventory by behavior

PoE2DB currently enumerates 51 Omen entries. Roughly 36 relate broadly to item crafting/desecration; the rest affect character combat, logbooks, shrines, strongboxes, monsters, vendors, or recombination. Do not count the website's 51 as 51 gear crafts or treat the baseline 36 displayed inventory as full coverage.

| Omen | Trigger | Reference effect | Compatibility / notes |
|---|---|---|---|
| Whittling | Chaos Orb | Remove lowest-level modifier, then chaos replacement | Level means required item level of the mod, not affix tier. Lowest ties are random. Fractures are protected. |
| Sinistral Erasure | Chaos Orb | Remove prefix only, then replacement | Chaos remains remove+add. |
| Dextral Erasure | Chaos Orb | Remove suffix only, then replacement | Same. |
| Sinistral Alchemy | Orb of Alchemy | Result has maximum prefix count | Alchemy produces four random explicit modifiers; side composition is subject to item caps and legal pool. |
| Dextral Alchemy | Orb of Alchemy | Result has maximum suffix count | Opposite directional Omens together are unresolved/conflicting. |
| Sinistral Coronation | Regal Orb | Add prefix only | One mod; magic to rare. |
| Dextral Coronation | Regal Orb | Add suffix only | One mod; magic to rare. |
| Homogenising Coronation | Regal Orb | Added mod same type as existing mod | “Type” is shared tag relationship, not prefix/suffix. Needs an existing compatible tag-bearing mod. |
| Corruption | Vaal Orb | Guarantees a change outcome | No-op excluded; does not guarantee a beneficial outcome. Corruption blocks ordinary crafting. |
| Greater Exaltation | Exalted Orb | Add two random modifiers | Needs enough open/legal affix slots and candidate mods. |
| Sinistral Exaltation | Exalted Orb | Add prefix only | Can combine with Greater for two prefixes, if legal/open. |
| Dextral Exaltation | Exalted Orb | Add suffix only | Can combine with Greater similarly. |
| Greater Annulment | Orb of Annulment | Remove two modifiers | Two distinct eligible mods; fracture protected. |
| Sinistral Annulment | Orb of Annulment | Remove prefix only | Needs eligible prefix. |
| Dextral Annulment | Orb of Annulment | Remove suffix only | Needs eligible suffix. |
| Homogenising Exaltation | Exalted Orb | Add mod of same type as existing mod | Shares one or more tags with existing explicit mods; actual legal pool/side restrictions still apply. |
| Blessed | Divine Orb | Reroll implicit modifiers only | Does not reroll explicits. No variable implicit means invalid/no-op. |
| Chance | Orb of Chance | Prevent destruction | Community guide says this guarantees unique of exact base type, while DB text only promises non-destruction; verify outcome distribution in target patch. |
| Ancients | Orb of Chance | Upgrade to random unique of same item class | Not exact base. Distinct from Chance; same-trigger pair resolution unknown. |
| Sanctification | Divine Orb on rare | Sanctify item | Reported to reroll modifier values in 78–122% usual range and lock crafting. Distinct from Blessed; simultaneous pair priority/consumption needs proof. |
| Dextral Crystallisation | Alloy, Perfect, or Corrupted Essence | Remove suffix only | Not ordinary Lesser/Greater Essence. Then add guaranteed essence mod. |
| Sinistral Crystallisation | Alloy, Perfect, or Corrupted Essence | Remove prefix only | Same, prefix. “Alloy” identity needs target patch verification. |
| Catalysing Exaltation | Exalted Orb | Consume catalyst quality to boost corresponding-tag chance | Magnitude/formula unknown; do not model as deterministic filtering. Rings/amulets and catalyst tag map matter. |
| Abyssal Echoes | Reveal desecrated mods | Allows one reroll of reveal options | Reveal-time, not bone-application action; keep initial/rerolled choices auditable. |
| Sovereign | Desecration | Guarantee random Ulaman mod on weapon/jewellery | Requires matching bone/target and eligible pool. |
| Liege | Desecration | Guarantee random Amanamu mod on weapon/jewellery | Same. |
| Blackblooded | Desecration | Guarantee random Kurgal mod on weapon/jewellery | Same. |
| Putrefaction | Desecration | Replace all mods, create up to six unrevealed desecrated mods, corrupt item | Destructive, corruption finality; not routine bone append. |
| Light | Orb of Annulment | Remove only Desecrated mods | Needs eligible desecrated mod. Pairing with directional/Greater Annulment unverified. |
| Sinistral Necromancy | Desecration | Add prefix only | Restricts newly desecrated option pool. |
| Dextral Necromancy | Desecration | Add suffix only | Same. |
| Recombination | Recombination | Next recombination is lucky | Outside orb workshop; do not route to crafting orb. |
| Chaotic Rarity | Chaos Orb | Replace Waystone mods excluding rarity mods | Waystone-only special action. |
| Chaotic Quantity | Chaos Orb | Replace Waystone mods excluding pack-size mods | Waystone-only. |
| Chaotic Monsters | Chaos Orb | Replace Waystone mods excluding monster-rarity mods | Waystone-only. |
| Chaotic Effectiveness | Chaos Orb | Replace Waystone mods excluding monster-effectiveness mods | Waystone-only. |
| Refreshment | Low life | Restore flask/charm charges | Character effect. |
| Resurgence | Low life | Restore Life/Mana/ES | Character effect. |
| Amelioration | Death | Prevent 75% experience loss | Character effect. |
| Answered Prayers | Shrine click | Additional shrine effect | World interaction. |
| Secret Compartments | Strongbox click | Strongbox reopenable | World interaction. |
| Hunt | Possessed monster kill | Manifest Azmeri spirits | World interaction. |
| Reinforcements | Rogue Exile encounter | Summons ally | Encounter. |
| Gambling | Gamble purchase | 50% free/no Omen consumption | Vendor UI. |
| Bartering | Sell item | Vendor misvalues item | Vendor UI. |
| Aldur's Saga | Logbook | Adds modifiers to revealed Grand Expedition areas | Expedition. |
| Medved's Saga | Logbook | Guarantees Medved | Expedition. |
| Vorana's Saga | Logbook | Guarantees Vorana | Expedition. |
| Uhtred's Saga | Logbook | Guarantees Uhtred | Expedition. |
| Olroth's Saga | Logbook | Guarantees Olroth | Expedition. |
| Mysterious Rites | Ritual encounter/passive | Ritual Queen modifiers | Not an active crafting currency effect. |

## Orb and interaction rules to preserve

1. **Fracturing:** Require rare and >=4 eligible *fracturable* explicit mods, no existing fracture, then uniformly select among eligible mods. Exclude desecrated/unrevealed or otherwise nonfracturable mods from count and selection. Current `workshop.ts` checks only `modifiers.length >= 4`, so it can accept three legal mods plus an ineligible one. Preserve fractured id/values through chaos, annulment, essence, and other rerolls.
2. **Alchemy:** Normal/magic to rare with four random mods. Omen asks maximum prefix/suffix, so resolve side count using target class cap (ordinary gear 3+3, jewel 2+2; special bases can differ), with four generated mods total, not four per side. Opposite directional Omens conflict; reject or mark unsupported until verified. Current code's expected-side fallback for `i >= cap` can silently choose opposite side and may be wrong for nonstandard caps.
3. **Divine:** Ordinary Divine rerolls implicit and unlocked explicit numeric values. Blessed makes next Divine reroll implicits only. Sanctification is another Divine trigger with rare-only gate, changes values and locks crafting; do not approximate as normal Divine. If Blessed and Sanctification coexist, do not silently consume/apply both absent proof.
4. **Essences:** Crystallisation side-selects removal only for eligible Alloy/Perfect/Corrupted variants. Ordinary/Lesser/Greater tiers must not inherit the removal rule. Preserve fracture. Local `essences.ts` only uses `startsWith('Perfect ')` for rare-removal family and does not expose all live Essence families; essence owner should extend this.
5. **Omen activation/consumption:** Active Omens persist until matching trigger; unrelated ones remain. Compatible same-trigger effects stack (e.g. Greater + Dextral Exaltation); apply count then side restriction to every added mod. Conflicting controls (Sinistral+Dextral; Blessed+Sanctification; Chance+Ancients; Homogenising without a matching-tag candidate) need explicit conflict semantics, not order-dependent map lookup.
6. **Homogenising:** “Same type” means sharing one or more tags with a current explicit modifier, per detailed community explanation. It is not same prefix/suffix. If no tagged candidate exists, reject visibly. Current availability may differ from the live definition due to later patch changes.
7. **Whittling:** Compare modifiers' own minimum spawn/item-level thresholds, not tier, UI order, or item's ilvl. Remove one lowest threshold; random among ties. Then add a Chaos replacement with pool recomputation. Exact possibility of re-adding removed mod needs test.
8. **Order:** Removal occurs before recomputing Chaos/Essence add pool, since freed tags/family/slot can change legal additions. Greater additions should re-evaluate pool/side after each addition. Preview must not consume RNG or Omen state.
9. **Corruption/Abyss:** Vaal + Corruption forces a changing outcome but still needs per-item corruption outcome model. Putrefaction itself corrupts/replaces all affixes; later ordinary orb actions generally become illegal. Desecration Omens affect bone/desecration; reveal Omens act later. Abyssal Echoes permits one reveal reroll; lineage and direction Omens constrain desecration. Light targets desecrated mods with Annulment.

## Existing implementation mismatches

`crafting-engine/poe2/workshop.ts` maps 16 Omens: directional Alchemy/Coronation/Exaltation/Erasure/Annulment, Greater Exalt/Annul, Blessed, Whittling, and Homogenising Coronation/Exaltation. It omits Corruption, Sanctification, Chance, Ancients, both Crystallisation Omens, Catalysing Exaltation, all desecration/reveal Omens, and Waystone-only controls; this is partial coverage.

- `removable()` excludes `fracturedId`; Whittling uses a threshold but falls back to `requiredLevel`, which may not be exact spawn level. Prefer pinned `requiredItemLevelById`; expose unknown ordering rather than invent one.
- Fracturing eligibility must count only records confirmed as fracturable; an ineligible displayed line cannot satisfy the four-modifier minimum.
- Omen target matching strips Greater/Perfect prefixes; confirm exact behavior for enhanced orb variants against target item descriptions. Alchemy target is exact.
- Homogenising's any-shared-tag filter agrees with community detail, but candidates must still pass base, level, side, family and slot legality.
- Essence dispatch precedes Omen logic, so Crystallisation cannot affect Essence. No Corrupted/Alloy essence actions are wired.
- Omens use distinct trigger phases; reveal, Vaal, Chance, and desecration effects must be routed at their matching action rather than treated as modifiers to ordinary orb rolls.
- Greater + directional Exaltation appears compatible (guide example); every added mod must follow direction and enhanced-tier constraints.

## Unresolved target-patch checks

- Hotfix 9 alignment/availability for live web catalog, especially Homogenising availability, “Alloy Essence” identity, Chance+Ancients, Blessed+Sanctification, Greater+directional Annulment/Alchemy, and Light+directional Annulment.
- Whether Putrefaction's “up to 6” respects normal side caps for special bases.
- Exact Chance/Sanctification item gates and whether fractured items are Chance-ineligible.
- Catalyst Omen numerical weight; evidence supports an increased chance only, so odds should remain unknown.
- Alchemy side split for nonstandard affix caps and which Alchemy variants trigger it.
- Whittling tie behavior and whether replacement can reproduce removed mod.
