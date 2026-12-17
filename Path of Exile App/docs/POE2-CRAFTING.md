# PoE2 crafting workshop

For ring objectives, cross-tier matching, reference restrictions and cancellable batches, see [PoB2 experiment workflow](BUILD-INTELLIGENCE.md#pob2-experiment-workflow).

See [Build Intelligence](BUILD-INTELLIGENCE.md) for targets, forks, saved currency recipes, 500-trial batches and candidate comparisons. A fork preserves history in memory. A saved recipe records supported steps and targets for replay. Neither changes the operation roster below.

Updated December 15, 2026. The game data target remains 1.0.0 Hotfix 9.

## Try a craft

Select a base, item level and seed in Crafting and choose **Create session**. Search across names and effects, or choose a currency family. **Usable only** hides disabled and reference entries. Expand **Effect** or **Why unavailable?** for details.

For a first run, choose a bow at item level 85. Use an Orb of Transmutation, arm Omen of Sinistral Coronation, then use a Perfect Regal Orb. The Omen targets the added prefix. Undo restores the item, the Omen, the spending tally and the seeded random stream. A matching orb consumes the Omen only if the action succeeds. Another Omen replaces the armed one.

Sessions survive game switches in the same tab. Refresh clears history. Equip the result to save equipment in the current build. Jewel crafting is a preview and has no passive-tree socket handoff.

## Coverage

The catalog has 188 entries and 183 local icon files. Some variants share source art. Greater and Perfect orbs have tier badges. 107 entries have actions with at least one supported use. The remaining 81 are reference-only.

| Family | Actions | Behavior |
| --- | ---: | --- |
| Basic, Greater and Perfect orbs | 19 | Rarity changes, addition, removal, replacement, Divine rerolls and socket creation. Greater and Perfect Transmutation and Augmentation use modifier floors of 44 and 70. Regal, Chaos and Exalted use 35 and 50. The highest available tier of each eligible family remains possible. |
| Fracturing Orb | 1 | Locks one random affix on an unfractured rare with at least four fracturable modifiers. Removal and Divine rerolls preserve it. |
| Essences | 42 | Guaranteed affixes on verified class and modifier combinations. The supported Perfect Essence replaces an affix. A second crafted modifier is blocked. |
| Omens | 16 | Directional Alchemy, Coronation, Exaltation, Erasure and Annulment, double addition or removal, shared-tag Coronation and Exaltation, Whittling and implicit-only Divine rerolls. |
| Quality and catalysts | 29 | Three equipment currencies, 13 jewellery catalysts and 13 refined jewel catalysts. Changing catalyst type resets quality. |

The existing Augment picker is separate. The 318 Augment records are excluded from the currency counts.

## Simulation limits

- Real spawn odds are unavailable in the pinned export. The simulator samples eligible modifier IDs uniformly. Numeric ranges roll independently. No expected cost or probability is claimed.
- The planner estimates one quality point per use because the exact level-dependent formula is unavailable. Tagged modifier values and supported base stats are scaled. Caster gem quality, complex local stat ordering and fixed numbers embedded in descriptions can differ from the game.
- Only one Omen can be armed. Whittling uses the minimum linked modifier level with random tie-breaking. Homogenising uses shared tags. Unsupported essence and base pairings remain disabled.
- Corruption, chance outcomes, mirroring, desecration, unsupported Omens and special crafting benches remain outside the simulation. The catalog covers selected equipment crafting families. It is not an exhaustive list of every currency in the game.

## Reproduction and verification

From the app directory, stage the pinned RePoE archive with scripts/poe2-stage.ps1. Run the following with both package dependency sets installed.

~~~powershell
node scripts/poe2-items.mjs
node scripts/poe2-crafting-art.mjs
node scripts/poe2-crafting-audit.mjs
node scripts/poe2-manifest.mjs --strict --out docs/POE2-SOURCES-MANIFEST.json
node --test crafting-engine/test/poe2*.test.ts
~~~

Rebuild the renderer before running scripts/test-poe2-build-flow.mjs and scripts/test-poe2-workspace-qa.mjs with Edge and Playwright. See [QA](POE2-QA.md).

## Sources

- The [pinned export](https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data) provides item classes, currency descriptions, modifier pools and most artwork. The [crafting provenance](../data-sources/poe2/crafting/provenance.json) records hashes and two supplemental images from [Necrotic Catalyst](https://poe2db.tw/us/Necrotic_Catalyst) and [Refined Necrotic Catalyst](https://poe2db.tw/us/Refined_Necrotic_Catalyst).
- [Crafting rules](https://poe2db.tw/us/Crafting), [fractured modifiers](https://poe2db.tw/us/Fractured_Modifiers), [Blessed](https://poe2db.tw/us/Omen_of_the_Blessed) and [Homogenising](https://www.poe2wiki.net/wiki/Omen_of_Homogenising_Exaltation) inform the eligibility checks.
- [Essences](https://www.poe2wiki.net/wiki/Essences) are matched to local mod IDs in [essences.ts](../crafting-engine/poe2/essences.ts), with wiki revision IDs by name. See [Quality](https://poe2db.tw/us/Quality) for equipment effects.
