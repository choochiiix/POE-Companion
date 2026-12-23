# PoE2 Workshop Liquid Emotions

## Jewel crafting

The pinned `base_items.json` records confirm each 1–10 emotion removes one
random modifier and adds one guaranteed crafted modifier to a Rare Basic Jewel.
Ancient 1–10 emotions target Rare Time-Lost Jewels instead. The three 1.0 Potent
emotions and their Ancient Time-Lost variants are also included in the 1.0 pin.
The pinned RePoE `mods.json` contains no Liquid Emotion outcome records. The
engine therefore preserves only literal effect text in stable local IDs derived
from currency, base, color, and outcome position. It creates no synthetic stat
IDs, numeric rolls, or calculation values; these lines are explicitly marked
`text-only-unresolved`.

The catalog data does not include spawn weights for the random removal, nor the
forced outcome modifier definitions. The simulator labels its sample as uniform
over legal removal/outcome pairs; it rejects an item when an unverified random
removal could leave no legal affix slot. This conservative validity check does
not claim that the game chooses only legal pairs. For Diamond jewels, the
community reference lists three color-specific outcomes for ordinary emotions.
These are sampling assumptions, not claims about game odds. Existing crafted modifiers,
unique, corrupted, mirrored or sanctified items are blocked. Emotion rolls retain
`origin: emotion`, exact `sourceId`, and the crafted modifier ID for validation.
The supported currency identities are 10 ordinary emotions, their 10 Ancient
Time-Lost counterparts, 3 Potent emotions, and their 3 Ancient Potent
counterparts. Ancient variants are accepted only with the Time-Lost jewel family;
non-Ancient variants may target either supported jewel family.

The endgame Potent and Ancient Potent effects include radius modifications,
prefix/suffix capacity changes and the fractured +1 allowance effect. Those are
stored as explicit special text and, for the fractured +1 allowance outcome,
`fracturedId` is set. Unsupported effects remain visible as text-only modifiers;
the calculation engine does not infer numeric behavior from their prose.

## Instilling an amulet

The passive tree export at `data-sources/poe2/tree/source-1.0.0/data.json` stores
ordered three-emotion recipes directly on notable nodes. The generator
[`poe2-workshop-distillation.mjs`](../scripts/poe2-workshop-distillation.mjs)
produces 959 exact recipe rows: 958 notables plus Zarokh's Gift. Three normal or
Potent emotion IDs in their selected order map to a supported result; Ancient emotions are rejected because
their descriptions specify Time-Lost jewel use only. A missing recipe is blocked.
An existing instill is overwritten by a successful new instill. `applyInstill`
returns the exact three currency IDs for session spending and stores the notable
ID, name and emotion tuple on the item.

The item model has no character passive allocation state, so the simulator cannot
warn that a notable is already allocated in the active build. It also does not
model ordinary crafting consequences for Raven-Touched items.

Instilling checks the ordered three-currency tuple against the pinned tree recipe
table and stores the exact notable ID/name and selected currency IDs. It can
replace a different existing instill when the recipe is valid; applying the same
notable again is blocked. This does not simulate allocation or grant the notable
to character calculations.

## Sources and limitations

- Pinned source records: RePoE `base_items.json` at the project's pinned revision
  `5fd57bd592f1d08a9768e3283aa14ba7fbc71511`, exact `DistilledEmotion*` and
  `EndgameDistilledEmotion*` currency descriptions and directions.
- Pinned recipe source: `data-sources/poe2/tree/source-1.0.0/data.json`, `nodes[].recipe`.
- [PoE2DB Basic Jewel](https://poe2db.tw/us/Basic_Jewel) and the [1.0 Liquid
  Emotion reference](https://625th.github.io/poe2-emotion/) corroborate effect
  text not present in pinned modifier records; these are community sources, not
  raw modifier identities.
- [PoE2 Wiki Liquid Emotion](https://www.poe2wiki.net/wiki/Liquid_emotion)
  corroborates Rare jewel application, random removal, ordered instilling and
  Ancient emotion restrictions.
- [Time-Lost Ruby modifier reference](https://raiddex.com/en/path-of-exile-2/items/time-lost-ruby)
  and the [1.0 Liquid Emotion reference](https://625th.github.io/poe2-emotion/)
  provide the written jewel effect families not present in the pinned modifier
  pool. Special effects are preserved as text; actual pool weights are unavailable.

## Verification

From `Path of Exile App/`, run
`node scripts/poe2-workshop-distillation.mjs --check` to verify all 959 generated
ordered recipe rows against the pinned passive-tree source. Focused engine
coverage is in `crafting-engine/test/poe2-workshop-distillation.test.ts`.
