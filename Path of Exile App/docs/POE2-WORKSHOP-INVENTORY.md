# PoE2 Workshop currency inventory

Generated from the pinned RePoE base item snapshot and Workshop catalog. Every raw Metadata/Items/Currency identity is represented; the raw release flag alone does not establish current PoE2 availability. The separately inventoried currency-like records outside that namespace are not included in its denominator.

- Raw currency namespace identities: **1028**
- Distinct display names: **535**
- Duplicate display-name groups: **35**; IDs remain separate in the registry
- Catalogued identities: **295**, including the preserved starting catalog
- Item-modifying candidates awaiting patch/behavior evidence: **1**
- Descriptionless/unresolved records awaiting identity research: **17**
- Excluded by source release state, inventory class, non-item effect, or current not-in-game evidence: **715**
- Other namespace currency-like records: **29**; see individual disposition/evidence in the JSON
- Catalog artwork: **254 files**, 17 missing-art mappings

## Waystones and atlas records

Pinned item_class Map contains 16 identities: Waystone Tiers 1–16. No named map base item is present in this pool. The raw AtlasUpgradeItem pool contains 61 Watchstone/Voidstone identities; these are retained legacy records, not proof of currently usable PoE2 map targets. Current sources conflict on Sextant presence: PoE2DB marks some Voidstones and Sextants unavailable, while Path of Muffins current client-derived currency data still lists Sextant bases. No independent current PoE2 player-use evidence for Voidstones was found. All four Sextants plus Surveyor’s/Charged Compass remain quarantined with source URLs and exact raw IDs in the registry. Orb of Horizons is separately supported as a Waystone operation by PoE2-specific item data and Waystone item-base evidence.

## Runeforging

The catalog includes 11 evidence-backed Runeforging inputs: Verisium, Exceptional Verisium, four boss Crests, and five Starlit Ores. The checked-in [recipe evidence table](../data-sources/poe2/items/runeforging-recipes.json) records 11 linked examples. These outputs include ordinary equipment, Runeforged equipment made from unique inputs, and five named unique items; their base classes are recorded per output. This is an evidence sample, not an exhaustive recipe database. Mutated, Corrupted and Founders Verisium are omitted because the inspected Runeforging recipe source did not show them as inputs.

Other individually researched records include Vaal Siphoner (delayed corrupted-jewellery effect), active Fate of the Vaal craft inputs (Architect’s Orb, Crystallised Corruption, Vaal Cultivation Orb and Orb of Extraction), non-crafting Liquid Verisium and Expedition currencies, unverified Coalesced Essence and Verisium variants, and the three signets (Pinnacle Keys, with QuestItems duplicates cross-referenced). The machine-readable [registry](POE2-WORKSHOP-INVENTORY.json) records exact pinned source identity and external URLs for each researched exception.

The new Forgemark art leads have no identified distribution grant: those entries stay offline with icon null and source page/image/hash retained. The currency artwork generator checks catalog and existing art digests with node scripts/poe2-crafting-art.mjs --check.
