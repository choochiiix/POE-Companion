# PoE2 Workshop corruption

## Source and patch boundary

Currency identities and modifier records are pinned to RePoE export `1.0.0.2.8`, revision `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, retrieved 2026-12-12. The raw item provenance records the source digest and notes that the export does not independently name Hotfix 9. The implementation therefore follows the selected pin and does not claim complete live-game parity. Current community references corroborate broad outcome rules; they do not supply missing pinned-patch probability weights.

## Vaal Orb

The current adapter handles non-Unique equipment and Jewels with a compatible pinned base. It rejects corrupted, mirrored, sanctified, destroyed, pending, and unsupported special-origin items. Corruption puts the item into a terminal ordinary-crafting state.

Implemented branches are:

- No change, unless Omen of Corruption or a recognized forced-corruption Soul Core removes that branch.
- Add a compatible Vaal corruption enchantment. Existing enchantment modifier groups are excluded from a second roll.
- Add one Augment socket where the base and socket cap permit it.
- Replace one to three unlocked explicit modifiers. The replacements are chosen sequentially from the legal normal affix pool after earlier replacements, and fractured modifiers cannot be selected.
- Jewel-specific modifier addition or loss where the pinned Jewel pool validates it. Adding a modifier can promote Normal to Magic or Magic to Rare to respect rarity-side limits.

A belt with Essence of Insanity has a special verified path that adds two different corruption enchantments. Its input restrictions are checked and the two groups cannot duplicate. Omen of Corruption removes only the unchanged branch; it neither guarantees an enchantment nor resolves an empty result pool.

The simulation samples applicable branches, eligible removals, and legal modifier IDs uniformly. It does not claim the game's real odds or modifier weights. `corruptionPaths` is a controlled branch forecast; `applyCorruption` still chooses from the unforced complete legal set.

## Architect's Orb and Sacrifice Orbs

Architect's Orb is accepted only on already-corrupted, supported non-Unique equipment or Jewels. It samples destruction or a second corruption enchantment at 50/50 as a declared preview assumption. If it survives, the added enchantment comes from the remaining compatible corruption pool, excluding groups already present. A twice-corrupted item is blocked from another Vaal/Architect operation.

The four slot-class Orbs of Sacrifice are accepted only for a corrupted Rare item of the matching class, with a verified upgrade available on an existing corruption enchantment and an unlocked explicit modifier to remove. The supported path upgrades one eligible enchantment and removes one random unlocked explicit modifier. The engine blocks items whose prior corruption added/replaced a modifier because its removal behavior is unresolved. It also rejects missing or unsupported upgrade lineage. Sacrifice is not enabled for Unique items.

## Omen, Putrefaction, and exclusions

Omen of Corruption is consumed as a Vaal Orb meta-craft, not a standalone item action. Omen of Putrefaction and Putrefaction's broader reveal/corruption sequence are outside this adapter; the normal Vaal model does not invent their reveal reservation rules. Unique corruption tables are excluded even where current guides show an item-specific case. Non-equipment outcomes (gems, Waystones, Tablets, and Relics), Crystallised Corruption, and Vaal Cultivation are handled or blocked separately in [POE2-WORKSHOP-VAAL-TARGETS.md](POE2-WORKSHOP-VAAL-TARGETS.md) and [POE2-WORKSHOP-SPECIAL.md](POE2-WORKSHOP-SPECIAL.md).

## Evidence

- [PoE2DB Corrupted](https://poe2db.tw/us/Corrupted) lists current corruption outcome families and notes item-dependent constraints. It is current, not tied to RePoE `1.0.0.2.8`, so it corroborates families but does not set weights here.
- [PoE2 Wiki: Vaal Orb](https://www.poe2wiki.net/wiki/Vaal_Orb), [Architect's Orb](https://www.poe2wiki.net/wiki/Architect%27s_Orb), and [Omen of Corruption](https://www.poe2wiki.net/wiki/Omen_of_Corruption) describe corruption, second corruption/destruction, and the removal of the unchanged outcome.
- [GGG 1.0 notes](https://pathofexile2.com/community/post/683/comment/1831) and the [PoE2DB 1.0 notes](https://poe2db.tw/us/Version_1.0.0) are the patch references for the release boundary. The exact supported modifier identities/ranges come from the pinned raw records bundled in `corruption-mods.generated.ts`, not from current web lists.
- [PoE2DB Omen of Putrefaction](https://poe2db.tw/Omen_of_Putrefaction) describes its distinct setup/effect; that action is not represented as an ordinary Vaal branch.

## API and state checks

`canCorrupt` validates target class, state, and availability; `vaalBranches` reports the currently legal broad branches; `corruptionPaths` provides deterministic controlled preview pools; `applyCorruption` commits a sampled result; and `validateCorruption` authenticates enchantment sources, upgrade lineage, ranges, and target constraints. The state is carried in `Item.corruption` plus `Item.special.corrupted`. A destroyed Architect result retains an unusable item record for history.

The related focused regression suite is `crafting-engine/test/poe2-workshop-corruption.test.ts`. Results are preview models with explicit uniform assumptions, not official odds.
