# PoE2 Workshop socketed influence pools

This report covers the six warping Runes whose socketed effect adds an item tag and thereby unlocks influence modifiers. Each identity and category is joined by metadata ID to pinned `augments.json`; each added tag is checked against the corresponding exact stat ID (`warping_rune_add_item_tag_1` through `_6`). The exact category target is checked as well. The current [PoE2DB Augment index](https://poe2db.tw/us/Augment) and its [Runes of Aldur list](https://poe2db.tw/us/Runes_of_Aldur) independently show the same identities, targets and “Can roll … modifiers” lines.

## Verified identity and pool matrix

| Augment | Injected tag | Allowed base class | Positive candidate mods | Eligible base/mod pairs | Raw `required_level` values (PoE2DB tier levels) |
| --- | --- | --- | ---: | ---: | --- |
| Uhtred’s Sidereus | `chronomancy` | Boots | 17 | 3,264 (192 bases × 17) | 45, 55, 65, 70, 78 |
| Medved’s Tending | `soul` | Body Armour | 21 | 4,300 (370 bases) | 65 |
| Vorana’s Carnage | `berserking` | Helmet | 30 | 7,800 (260 × 30) | 45, 65, 75 |
| Kolr’s Hunt | `marksman` | Gloves | 28 | 5,684 (203 × 28) | 45, 65, 75 |
| Katla’s Gloom | `decay` | Gloves | 23 | 4,669 (203 bases; some level and class-tag conditions are source-driven) | 45, 75 |
| Thrud’s Might | `destruction` | Weapons: TrapTool, Bow, Claw, Crossbow, Dagger, Flail, One Hand Axe, One Hand Mace, One Hand Sword, Spear, Talisman, Two Hand Axe, Two Hand Mace, Two Hand Sword, Warstaff, Wand, Staff, Sceptre | 7 | 3,155 (507 bases; one family mod applies to 113 bases) | 65 |

Totals: **126 positive modifier records**, **28,872 base/mod witnesses**, and two additional Destruction records at weight zero. The base counts use released pinned raw item bases and exact `item_class`, not class-name substring matching. The deterministic per-base ID witness map is stored in `augment-influence-witnesses.generated.json`; it is not imported into the production bundle.

The six families are **newly added pool candidates** after the augment’s tag is present. No target base had a positive matching influence candidate before that tag was added. The positive candidate records carry their family tag at weight `1` and terminal `default=0`; no baseline positive weight silently makes these affixes available without the Rune. Their weights describe eligibility only. They do not establish a roll probability.

## Modifier groups and class-local exclusions

Each candidate preserves its source `groups[]`, `generation_type`, exact text, stat ranges, raw `spawn_weights`, and `required_level`. Same-group modifiers remain mutually exclusive under the normal affix-group rule. Marksman and Decay share the `CurseEffectiveness` group; the pool API exposes a grouped view so downstream crafting code can reject a second modifier from that group. Other family group names are retained verbatim in the registry.

The pool calculation uses the modifier’s **first matching source spawn weight** against the base’s exact tags plus the inserted influence tag(s). A zero weight earlier in that ordered list remains a class restriction. For example, the Destruction Mana modifier lists zero weights for sword, axe, mace, spear, claw, dagger, flail, crossbow, warstaff and talisman before `destruction=1`; it is therefore available on only 113 of 507 allowed weapon bases. The Speed and Critical Destruction modifiers have `destruction=0` and are never returned. This keeps the JSON’s zero weights meaningful instead of treating every occurrence of the influence tag as permission.

## Level evidence and limits

The normalized table returns both `requiredLevel` (the raw mod field) and `minimumItemLevel` (the corresponding affix tier gate). The pinned `mods_by_base.json` contains 102,627 numeric base/mod links across 3,741 unique IDs; all 3,741 link to a `mods.json` record, and every linked value equals that record’s `required_level`. The influence-only modifiers are absent from the unaugmented base links, so that equality is corroboration, not their sole proof.

Current PoE2DB Rune pages show complete modifier tier tables with the level per tier: [Uhtred’s Sidereus](https://poe2db.tw/Uhtreds_Sidereus), [Vorana’s Carnage](https://poe2db.tw/us/Voranas_Carnage), [Kolr’s Hunt](https://poe2db.tw/Kolrs_Hunt), [Medved’s Tending](https://poe2db.tw/Medveds_Tending), [Thrud’s Might](https://poe2db.tw/Thruds_Might), and [Katla’s Gloom](https://poe2db.tw/us/Katlas_Gloom). Their published rows match the pinned per-mod IDs, affix sides, stat text/ranges and `required_level` values. The [PoE2 item-level reference](https://www.poe2wiki.net/wiki/Item_level) describes item level as the gate for which modifier tiers may roll; accordingly, the published modifier level column is used as the minimum item-level gate, separate from the eventual item’s character equip requirement. Data alignment is pinned to RePoE `1.0.0.2.8`, revision `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`; the pinned provenance does not assert exact Hotfix 9 alignment.

## API and deterministic evidence

`augmentInfluencePool(baseId, itemClass, baseTags, augmentIds)` in `crafting-engine/poe2/augment-influence.ts` validates canonical IDs and exact target classes, combines added influence tags, applies raw ordered spawn weights, and returns eligible records plus a `byGroup` index. It does not roll, normalize chance, mutate an item, or accept client-supplied mod data. The owning engine must pass its verified raw base tags and still apply item-level, current-group, prefix/suffix capacity, item-state, and random-selection rules using these source fields. The two Decay/Marksman tags can both be present on gloves; their pools combine and shared groups remain enforced by group identity.

Regenerate or check the registry from the pinned raw JSON:

```powershell
node scripts/poe2-workshop-influence.mjs
node scripts/poe2-workshop-influence.mjs --check
node --experimental-strip-types --test crafting-engine/test/poe2-workshop-influence.test.ts
```

The generator checks all six raw augment identity/tag/target joins, tag records, item-domain affix candidates, source default weights, exact released-base pair maps, and raw modifier-link/level integrity. Tests compare all 28,872 generated legal base/mod witnesses to runtime output and cover base-local zero weights, both zero-weight Destruction rows, wrong class, unknown ID, shared group visibility, and generation drift.

Pinned source-file SHA-256 values are recorded in `data-sources/poe2/items/provenance.json` (`raw/augments.json`, `raw/base_items.json`, `raw/mods.json`, `raw/mods_by_base.json`, and `raw/tags.json`). PoE2DB is a current community database, not the pinned game export; its tier tables are used as an independent cross-check, and patch differences remain possible.
