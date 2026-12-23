# Aldur Rune modifier conversion

`crafting-engine/poe2/augment-conversion.ts` implements the four Aldur conversion Runes
through the Workshop socket path. Pinned descriptions in `data-sources/poe2/items/raw/`
require a Rare weapon with an empty Augment socket, convert existing modifiers when
socketed, leave later modifiers alone, and make the Rune socket-bound. The mechanic
comes from the four raw records in `augments.json` and item restrictions in
`base_items.json`.

## Verified mapping policy

The [Betrayal of Aldur equivalency table](https://poe2db.tw/us/Betrayal_of_Aldur) lists
87 Fire, Cold, Lightning, and Chaos modifier equivalencies. The table pairs displayed
modifier tiers, but does not document whether a numeric roll is preserved, scaled by
percentile, or rerolled when the ranges differ. This implementation does not infer that
policy: it converts only when the pinned source and target have the same stat shape,
modifier level, affix side, and exact numeric bounds, then preserves the number. A
range mismatch is rejected with the modifier ID and reason.

Three direct Fire/Cold/Lightning spell-damage-as-extra witnesses work in the normal
Wand pool, including all three supported directional conversions. Pinned raw data also
contains 12 matching Converted Chaos records:

| Source tier | One-hand output | Two-hand output | Required level |
| --- | --- | --- | ---: |
| `SpellDamageGainedAs*1` | `ConvertedSpellDamageGainedAsChaos1` | `ConvertedSpellDamageGainedAsChaosTwoHand1` | 5 |
| `SpellDamageGainedAs*2` | `ConvertedSpellDamageGainedAsChaos2` | `ConvertedSpellDamageGainedAsChaosTwoHand2` | 16 |
| `SpellDamageGainedAs*3` | `ConvertedSpellDamageGainedAsChaos3` | `ConvertedSpellDamageGainedAsChaosTwoHand3` | 33 |
| `SpellDamageGainedAs*4` | `ConvertedSpellDamageGainedAsChaos4` | `ConvertedSpellDamageGainedAsChaosTwoHand4` | 46 |
| `SpellDamageGainedAs*5` | `ConvertedSpellDamageGainedAsChaos5` | `ConvertedSpellDamageGainedAsChaosTwoHand5` | 60 |
| `SpellDamageGainedAs*6` | `ConvertedSpellDamageGainedAsChaos6` | `ConvertedSpellDamageGainedAsChaosTwoHand6` | 80 |

For each one-hand tier, source and target ranges are identical: 13–15, 16–18, 19–21,
22–24, 25–27, and 28–30. The same-tier two-hand source and target ranges also match.
All 12 IDs are conversion-only records with zero spawn weight. The generator
`scripts/poe2-conversion-mods.mjs` reads the pinned `mods.json` and emits the small
static lookup. `conversionDefinitions(base)` exposes only target IDs for tiers whose
original elemental source ID appears in that base's `modPool`; it never adds them to
the natural pool.

The raw snapshot also contains Converted Chaos flat local-damage and nearby-ally
records. They are included in the generated lookup when the base has a corresponding
source tier, but many have different ranges from their elemental sources. They remain
blocked until a numeric conversion rule is sourced. Other raw `Converted*` records,
including Essence, Abyss, and conditional Runic Ward records, are not admitted as Rune
targets without an exact natural-source match.

## Protections and unsupported cases

- An application with no eligible unfractured elemental modifier is rejected. If all
  matches are fractured, the failure says that those modifiers are protected.
- Fractured modifiers remain unchanged. The 0.5.1 Hotfix 8 notes state that all four
  Aldur Runes can no longer transform fractured modifiers
  ([patch note mirror](https://vaal.tools/patch-notes/0-5-1-hotfix-8/)).
- Special-origin modifiers such as Essence, Artifice, Emotion, Bloodforged, and
  Desecrated rolls are rejected when they would be converted because the available
  equivalency evidence does not establish their provenance conversion.
- Multi-element, non-affix, unknown, duplicate/conflicting, or range-changing outputs
  fail safely. A concrete range-mismatch witness is `LocalAddedFireDamage1` to
  `ConvertedLocalAddedChaosDamage1` on Wooden Club: source ranges 1–2 and 3–5 differ
  from target ranges 1–3 and 3–5.
- The exact 87-row table does not expose the underlying mapping IDs or numeric roll
  transformation rule. This module supports the pinned exact-range cases above and
  same-range pool equivalents. It does not claim coverage of all 87 displayed pairs.

Converted rolls carry `origin: 'converted'`, the raw Rune ID in `sourceId`, and a
`convertedFrom` source roll. `validateConversionRoll` checks the matching socket-bound
Rune, the natural base-pool source, item-level eligibility, exact source/target tier,
and valid target values. The original source is required to be a natural, non-nested
roll. Divine rerolls may change the current converted values within the same exact
target range without falsifying source provenance.

## API

```ts
previewRuneConversion(engine, item, rawAugmentId, socketIndex)
commitRuneConversion(engine, item, rawAugmentId, socketIndex)
conversionDefinitions(base)
validateConversionRoll(engine, item, row)
```

`previewSocket` calls the preview helper and returns the converted item with the Rune
socketed atomically. Commit uses the same deterministic result and consumes no RNG.
`conversionDefinitions` supplies conversion-only records to `engine.byId`; the engine
keeps them out of `engine.mods` and each base's natural pool.

Focused checks:

```sh
node scripts/poe2-conversion-mods.mjs --check
node --experimental-strip-types --test crafting-engine/test/poe2-workshop-augment-conversion.test.ts
```
