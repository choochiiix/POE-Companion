# PoE2 Vaal Infuser evidence

Research date: 2026-12-22. Project target pin is `poe2-1.0.0-hotfix9`; local item IDs/text come from pinned RePoE commit `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, export `1.0.0.2.8`. The active web databases may reflect later content, so exact Hotfix 9 probability alignment is unconfirmed.

## Four Infuser identities and targets

| Raw ID | Name | Raw description target | Local modeled classes |
|---|---|---|---|
| `Metadata/Items/Currency/CurrencyIncursionWeaponOrArmourQualityHigh` | Vaal Armourer's Infuser | Armour | Body Armour, Helmet, Gloves, Boots, Shield/TowerShield/Targe/CrestShield/Buckler, Focus |
| `Metadata/Items/Currency/CurrencyIncursionMartialWeaponQuality` | Vaal Blacksmith's Infuser | Martial Weapon | One/Two Hand Axe, Bow, Claw, Crossbow, Dagger, Flail, One/Two Hand Mace, Warstaff, Spear, One/Two Hand Sword, Talisman, Traptool |
| `Metadata/Items/Currency/CurrencyIncursionCasterWeaponQuality` | Vaal Arcanist's Infuser | Wand, Staff, Sceptre | Wand, Staff, Sceptre |
| `Metadata/Items/Currency/CurrencyIncursionJewelleryQuality` | Vaal Catalysing Infuser | Ring or Amulet | Ring, Amulet |

Each pinned raw currency record's directions requires a target already at or above maximum quality. Its description says quality can exceed maximum by up to 10% and has a chance to Corrupt the target. The [0.5 patch page](https://poe2k.com/db/patch-notes/0.5/endgame) (read 2026-12-22) records the split into the four type-specific Infusers and the at-maximum-quality gate. [PoE2DB Quality](https://poe2db.tw/us/Quality), retrieved 2026-12-22, confirms the item descriptions and the normal 20% maximum. The pinned raw currency records have `drop_level: 1`, stack 10, class-specific directions and metadata IDs above.

## Outcome evidence and limits

- [PoE2 Wiki Infuser](https://www.poe2wiki.net/wiki/Infuser), retrieved 2026-12-22, reports each use adds at least 1% quality and may instead add 2% for high item-level items (an observed ~1/6 at item level 82). It does not provide a reliable item-level cutoff or exact probability. Implementation samples `+1`/`+2` uniformly and labels this an illustrative simulator, not game odds.
- The same page reports corruption chance increases with starting quality (approximate observation around 5% at 21% to 45% at 29%). No exact rate is represented; implementation samples corrupted/not-corrupted uniformly and labels the odds model accordingly.
- Corruption outcome is reported as only adding the Corrupted tag, without a Vaal Orb modifier reroll, socket, enchantment, or destruction outcome. See the Infuser page and its linked data observations. The result is recorded as `item.special.corrupted = true`.
- Infusers may be repeated while the item is uncorrupted and remains below maximum+10. The final +2 sample is clamped at maximum+10. The item's existing quality type (including jewellery Catalyst type) is preserved.
- Base-specific maximum quality is calculated from quality maximum override/addition stats when present, with `qualityCap()` as fallback. This includes base-local exceptions such as Breach Rings and explicit/implicit maximum-quality modifiers. The project generic item validator must use the same maximum and must allow a valid Infusion state up to that maximum+10.

The class split mirrors local quality currency classification for Armour/Martial/Caster/jewellery. Where a future item class or source changes that classification, the registry should be reconciled with the pinned base items and in-game directions.

## API state required for integration

`infusers.ts` exports `InfusionState`, `infuserNames`, `canApplyInfuser`, `applyInfuser`, and `validateInfusedQuality`. Parent integration should add `Item.infusion?: InfusionState`, preserve it through item history/serialization, and keep `qualityType` unchanged. The state carries exact raw source ID, maximum quality, pre/post quality, the sampled +1/+2 roll, corruption result, and explicit `uniform-legal-sample` odds label. Corrupted results must set the shared corruption tag/state and cause later crafting validation to block ordinary actions.

`validateInfusedQuality(item, engine)` should be called when validating an infused item. It checks the recorded cap against current base/modifier data, the quality arithmetic and ceiling, class/source pairing, quality type, and corruption state. If the Infuser itself corrupted the item, the shared Corrupted flag must remain set. If the Infuser left the item clean and a later Vaal Orb or Putrefaction corrupts it, validation requires `item.corruption` or `item.special.putrefied`; the broader corruption validator must authenticate that later state. An Infusion state without an engine can only be fully validated when no explicit item modifiers affect maximum quality; otherwise the helper returns that the engine is required.

## Vaal Siphoner (researched, not implemented)

Raw ID `Metadata/Items/Currency/CurrencyIncursionVaalIncubator`; name Vaal Siphoner. Raw description says apply to corrupted rare jewellery, adds a kill threshold, then siphons a random modifier and improves numeric values of the other modifiers. Threshold, selection weights, exact reroll bounds, and timing require a separate progression-state model. This is not an Infuser quality action and is intentionally excluded from this module.
