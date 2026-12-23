# PoE2 Workshop target supplement

The deterministic [target catalog](../renderer/public/poe2/crafting/targets.json)
adds real non-equipment bases while keeping each source item class. Its
[provenance sidecar](../renderer/public/poe2/crafting/targets.provenance.json)
records input and output SHA-256 values. Regenerate it with
`node scripts/poe2-workshop-targets.mjs` after the pinned item and skill data are
present.

## Current target inventory

The current pinned export contributes 16 Waystones (`itemClass: Map`), 8 tower
tablets (`TowerAugmentation`), 7 relic bases, 19 life and mana flasks, 13 utility
flasks (charms), 2 Expedition Logbook records, and 384 standalone released
active or meta skill gem bases. The gem filter requires a real base under
`Metadata/Items/Gems/`; granted/internal skills, support gems, ascendancy
variants, and unreleased records do not qualify. Refutation is omitted after its [1.0 removal](https://poe2k.com/db/patch-notes/1.0/skills). The 22 rows tagged `runeforged`
are the Kalguuran Skill Gem targets for Thaumaturgic Flux.

The 449 targets refer to 424 normalized modifier IDs already present in
`renderer/public/poe2/items/items.json`; no modifier records are duplicated.
Artwork exists for 283 targets. The remaining 166 IDs and all source hashes are
in the provenance sidecar. Missing artwork remains `null` rather than borrowing
another item's image.

The RePoE item and skill snapshots are pinned to revision
`5fd57bd592f1d08a9768e3283aa14ba7fbc71511` / export `1.0.0.2.8`. They are
community data, not a complete official game export. Source gaps remain visible
in the sidecar.

## Target rules

- Life and Mana Flasks can have one prefix and one suffix as Magic items. Utility
  Flasks are charms, not flasks, and do not accept Glassblower's Baubles in this
  model. Flask and charm bases remain separate in the target catalog.
- Relics are modeled as Magic targets with one prefix and one suffix. Waystones
  use normal 0/0, magic 1/1, and rare 3/3 affix capacity.
- Tablets have real `tower_augment` bases and `tablet`-domain prefix/suffix
  pools. Normal tablets have no explicit affixes; ordinary Magic tablet crafting
  permits one prefix and one suffix. Rare tablets require the Atlas passives
  Reverse Transcription and Partial Translation, which the current `Item` model
  does not record, so rare tablet capacity is unavailable in this workshop.
- Expedition Logbook bases are retained as a distinct target kind, but their
  `expedition_logbook` encounter modifiers are not normal prefix/suffix pools.
  They are excluded from ordinary magic-affix crafting.
- Lesser, Greater, and Perfect Jeweller's Orbs set a standalone gem's support
  socket count to 3, 4, and 5. The Perfect Orb can set a two-socket gem directly
  to five. The default for gems with no stored socket count is two; attempts to
  use an orb at or below the current count are rejected. Jeweller tiers also
  apply to [recorded equipment grants](POE2-WORKSHOP-GRANTS.md).
- Thaumaturgic Flux sets an eligible Kalguuran gem to its listed level, with a
  minimum starting level of 1 in this model. No pinned data supports level 0
  uncut Kalguuran gems. A Flux that would not increase the level is rejected.
- Gemcutter's Prism adds 5 quality points per use and stops at 20%. This reflects
  the PoE2 change recorded for version 0.1.0c. Glassblower's Bauble applies to
  Life and Mana Flasks; its exact item-level-dependent gain is not represented,
  so the shared quality implementation uses a one-point approximation.
- Four Waystone Omens arm a Chaos replacement that rerolls every modifier while
  excluding mods whose pinned stats grant the selected Waystone bonus. The
  filters use normalized stat IDs, not display text: `map_item_drop_rarity_+%_final_from_map`,
  `map_pack_size_+%_final_from_map`,
  `map_number_of_magic_and_rare_packs_+%_final_and_rare_monster_modifiers_chance_+%_final_from_map`,
  and `map_monster_potency_+%_final_from_map`. The handler filters the eligible
  pool again for each replacement draw.

## Evidence and limitations

Local evidence comes from `base_items.json`, `mods_by_base.json`, and
`mods.json` under `data-sources/poe2/items/raw`, plus the generated skill
catalog. Public mechanic references include the [Waystone page](https://www.poe2wiki.net/wiki/Waystone),
[Precursor Tablet page](https://www.poe2wiki.net/wiki/Precursor_tablet),
[Expedition Logbook page](https://www.poe2wiki.net/wiki/Expedition_Logbook),
[Jeweller's Orb page](https://www.poe2wiki.net/wiki/Jeweller's_Orb), and
[Gemcutter's Prism page](https://www.poe2wiki.net/wiki/Gemcutter's_Prism).
No general modifier probability is claimed because the pinned normalized export
does not provide complete spawn odds. Waystone Omen tests resolve all four
stat IDs against actual area-domain modifiers from a real tier 1 Waystone pool.
