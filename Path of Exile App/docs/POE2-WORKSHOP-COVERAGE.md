# Workshop currency coverage

Reproduce with `node scripts/poe2-workshop-coverage.mjs` and compare with `--check`.
The [JSON registry](POE2-WORKSHOP-COVERAGE.json) records raw identities, rules, limitations, target examples, selections, observed changes and rejection reasons. Its inputs include the [namespace inventory](POE2-WORKSHOP-INVENTORY.md).

## Counts by category

| Group | IDs | Paid | Verified | Simulated | Partial | Blocked | Historical |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Abyssal materials | 12 | 12 | 0 | 11 | 1 | 0 | 0 |
| Forgemarks | 17 | 17 | 0 | 0 | 17 | 0 | 0 |
| Orbs | 27 | 27 | 2 | 20 | 5 | 0 | 0 |
| Fluxes | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Quality | 9 | 9 | 1 | 4 | 4 | 0 | 0 |
| Essences | 82 | 81 | 0 | 81 | 0 | 1 | 0 |
| Special crafting | 11 | 9 | 1 | 0 | 8 | 2 | 0 |
| Catalysts | 26 | 26 | 0 | 0 | 26 | 0 | 0 |
| Skill gem | 21 | 20 | 19 | 0 | 1 | 1 | 0 |
| Alloys | 13 | 13 | 0 | 0 | 13 | 0 | 0 |
| Runeforging | 11 | 11 | 0 | 0 | 11 | 0 | 0 |
| Distilled emotions | 26 | 26 | 0 | 0 | 26 | 0 | 0 |
| Omens | 36 | 35 | 0 | 27 | 8 | 0 | 1 |
| Total | 295 | 290 | 23 | 143 | 124 | 4 | 1 |

Paid includes verified, simulated and partial identities. A paid step must change state or produce an output. The audit checks actual effects, costs, validation and undo/redo, including resolution of intermediate steps. Its 4,305 examples are deterministic regression cases. They supply no live drop or crafting odds.

## Change since 003d160d

| Group | IDs | Paid | Verified | Simulated | Partial | Blocked | Historical |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 81 | 79 | 2 | 62 | 15 | 1 | 1 |
| added | 107 | 104 | 20 | 4 | 80 | 3 | 0 |
| action | 107 | 107 | 1 | 77 | 29 | 0 | 0 |

## Catalogued items with no executable operation

- **Essence of Delirium** (`Metadata/Items/Currency/CurrencyCorruptedEssenceDelirium`) — The Body Armour prefix allocates a random Notable. The eligible Notable pool is missing.
- **Ancient Infuser** (`Metadata/Items/Currency/CurrencyIncursionCorruptTablet`) — The added-use range and Tablet transformation pools are incomplete.
- **Crystallised Corruption** (`Metadata/Items/Currency/CurrencyIncursionDoubleCorruptGem`) — No consistent gem corruption table establishes the legal double-corruption outcomes.
- **Thaumaturgic Flux (Level 1)** (`Metadata/Items/Currency/CurrencySetKalguuranSkillGemLevel1`) — The pin describes an upgrade to level 1. No eligible gem below level 1 is verified.
- **Omen of Recombination** (`Metadata/Items/Currency/OmenRecombination`) — GGG removed this Omen and disabled the Recombinator in 0.5.0. Only the historical bench experiment remains.

## Interpretation

- **verified** — Deterministic supported change with no sampled outcome. This classification does not imply complete game parity.
- **simulated** — A supported operation with stated sampling assumptions. Binary spawn flags establish eligibility only.
- **partial** — A paid change was verified. At least one target, range, rule, or outcome remains unresolved.
- **unavailable** — A catalogued identity with insufficient evidence for an executable operation.
- **historical** — Retained identity explicitly removed by GGG. Excluded from the current action count.

Each partial entry carries its exact limitation in the registry. Consult [Runeforging](POE2-WORKSHOP-RUNEFORGING.json), [Essences](../crafting-engine/poe2/essence-runtime-audit.json), [ordinary eligibility](POE2-WORKSHOP-POOLS.json), [the Well](POE2-WORKSHOP-WELL-AUDIT.json), [socket coverage](POE2-WORKSHOP-SOCKETS.md) and [artwork](POE2-WORKSHOP-ART.md) for the separate denominators.

## Paid examples by target

One paid representative per witnessed target group. Different Jewel colours and Time-Lost variants are separate. Missing pairs are not a proof of illegality. See the base, Essence, Runeforge, Well and socket matrices for broader sweeps.

Each row counts distinct identities with a paid example on this target. A currency may be present on more than one row. The status columns describe the whole identity across all targets.

| Group | IDs | Paid | Verified | Simulated | Partial | Blocked | Historical |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Active Skill Gem | 5 | 5 | 1 | 1 | 3 | 0 | 0 |
| Active Skill Gem (Kalguuran) | 24 | 24 | 20 | 1 | 3 | 0 | 0 |
| Amulet | 130 | 130 | 1 | 77 | 52 | 0 | 0 |
| Belt | 96 | 96 | 1 | 73 | 22 | 0 | 0 |
| Body Armour | 97 | 97 | 3 | 69 | 25 | 0 | 0 |
| Boots | 99 | 99 | 3 | 71 | 25 | 0 | 0 |
| Bow | 102 | 102 | 3 | 77 | 22 | 0 | 0 |
| Buckler | 86 | 86 | 3 | 61 | 22 | 0 | 0 |
| Claw | 64 | 64 | 3 | 48 | 13 | 0 | 0 |
| CrestShield | 88 | 88 | 3 | 61 | 24 | 0 | 0 |
| Crossbow | 100 | 100 | 3 | 77 | 20 | 0 | 0 |
| Dagger | 97 | 97 | 3 | 77 | 17 | 0 | 0 |
| Diamond | 76 | 76 | 0 | 38 | 38 | 0 | 0 |
| Diamond · The Adorned | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Emerald | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| Expedition2Logbooks | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| ExpeditionLogbook | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Flail | 98 | 98 | 3 | 77 | 18 | 0 | 0 |
| Focus | 87 | 87 | 3 | 58 | 26 | 0 | 0 |
| Gloves | 107 | 107 | 3 | 76 | 28 | 0 | 0 |
| Helmet | 99 | 99 | 3 | 71 | 25 | 0 | 0 |
| LifeFlask | 9 | 9 | 0 | 8 | 1 | 0 | 0 |
| ManaFlask | 9 | 9 | 0 | 8 | 1 | 0 | 0 |
| Map | 46 | 46 | 0 | 41 | 5 | 0 | 0 |
| Meta Skill Gem | 5 | 5 | 1 | 1 | 3 | 0 | 0 |
| Meta Skill Gem (Kalguuran) | 24 | 24 | 20 | 1 | 3 | 0 | 0 |
| One Hand Axe | 98 | 98 | 3 | 77 | 18 | 0 | 0 |
| One Hand Mace | 102 | 102 | 3 | 77 | 22 | 0 | 0 |
| One Hand Sword | 100 | 100 | 3 | 78 | 19 | 0 | 0 |
| Quiver | 62 | 62 | 1 | 46 | 15 | 0 | 0 |
| Relic | 8 | 8 | 0 | 8 | 0 | 0 | 0 |
| Ring | 111 | 111 | 1 | 74 | 36 | 0 | 0 |
| Ruby | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| Sapphire | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| Sceptre | 76 | 76 | 3 | 51 | 22 | 0 | 0 |
| Soul Core tier 1 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Soul Core tier 2 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Soul Core tier 3 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Soul Core tier 4 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Spear | 101 | 101 | 3 | 77 | 21 | 0 | 0 |
| Staff | 92 | 92 | 3 | 61 | 28 | 0 | 0 |
| Starlit Ore → Amulet | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Starlit Ore → Body Armour | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Starlit Ore → One Hand Mace | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Starlit Ore → Targe | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Starlit Ore → Warstaff | 1 | 1 | 0 | 0 | 1 | 0 | 0 |
| Talisman | 99 | 99 | 3 | 77 | 19 | 0 | 0 |
| Targe | 86 | 86 | 3 | 61 | 22 | 0 | 0 |
| Time-Lost Diamond | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| Time-Lost Emerald | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| Time-Lost Ruby | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| Time-Lost Sapphire | 73 | 73 | 0 | 38 | 35 | 0 | 0 |
| TowerAugmentation | 8 | 8 | 0 | 8 | 0 | 0 | 0 |
| TowerShield | 88 | 88 | 3 | 61 | 24 | 0 | 0 |
| TrapTool | 103 | 103 | 3 | 77 | 23 | 0 | 0 |
| Two Hand Axe | 98 | 98 | 3 | 77 | 18 | 0 | 0 |
| Two Hand Mace | 102 | 102 | 3 | 77 | 22 | 0 | 0 |
| Two Hand Sword | 99 | 99 | 3 | 77 | 19 | 0 | 0 |
| Unique Amulet | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique Belt | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique Body Armour | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Boots | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Bow | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Buckler | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique CrestShield | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique Crossbow | 5 | 5 | 0 | 0 | 5 | 0 | 0 |
| Unique Focus | 5 | 5 | 0 | 0 | 5 | 0 | 0 |
| Unique Gloves | 5 | 5 | 0 | 0 | 5 | 0 | 0 |
| Unique Helmet | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique One Hand Mace | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Spear | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Talisman | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Targe | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique TowerShield | 5 | 5 | 0 | 0 | 5 | 0 | 0 |
| Unique Two Hand Mace | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique Two Hand Sword | 5 | 5 | 0 | 0 | 5 | 0 | 0 |
| Unique Wand | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique Warstaff | 6 | 6 | 0 | 0 | 6 | 0 | 0 |
| Unique · Atziri's Acuity | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Atziri's Contempt | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · Atziri's Rule | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · Beetlebite | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Bijouborne | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Brutus' Lead Sprinkler | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Choir of the Storm | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Corpsewade | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Cursecarver | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Double Vision | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Dusk Vigil | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Earthbound | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Enezun's Charge | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Eventide Petals | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Fairgraves' Curse | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Font of Power | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Forgotten Warden | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · Fury of the King | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · Horror's Flight | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Hysseg's Claw | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Lifesprig | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Lightning Coil | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Liminal Coil | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Mjölner | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Murkshaft | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Nightfall | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · Palm of the Dreamer | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Periphery | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Reverie | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Runeseeker's Call | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Sadist's Mercy | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Sands of Silk | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Sanguine Diviner | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Serle's Grit | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Shankgonne | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Sire of Shards | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Spire of Ire | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Spiteful Floret | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Svalinn | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Sylvan's Effigy | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Taryn's Shiver | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · The Auspex | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · The Burden of Shadows | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · The Coming Calamity | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · The Covenant | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · The Hollow Mask | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · The Ordained | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · The Raven's Flock | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · The Searing Touch | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · The Unborn Lich | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · The Whispering Ice | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| Unique · The Wicked Quill | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Thunderfist | 3 | 3 | 0 | 0 | 3 | 0 | 0 |
| Unique · Thunderstep | 4 | 4 | 0 | 0 | 4 | 0 | 0 |
| Unique · Twisted Empyrean | 2 | 2 | 0 | 0 | 2 | 0 | 0 |
| UtilityFlask | 8 | 8 | 0 | 8 | 0 | 0 | 0 |
| Wand | 90 | 90 | 3 | 61 | 26 | 0 | 0 |
| Warstaff | 102 | 102 | 3 | 77 | 22 | 0 | 0 |
