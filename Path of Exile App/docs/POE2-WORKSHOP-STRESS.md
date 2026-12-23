# Integrated Workshop stress report

Generated from pinned item catalog SHA-256 `8b46a5ec5cede6ca6f0d71e0e78416cdd002eb969d83ada1708db092f55ccc3b` and target supplement SHA-256 `687cd6005c55141b16fdf283286f0d67a836b178dc1370420f964bc411e5f3fe` (patch 1.0.0.2.8, RePoE revision 5fd57bd592f1d08a9768e3283aa14ba7fbc71511).

- Successful and validated transitions: 100173 / 100000 target
- Paid currency identities: 290 / 290. Missing IDs: 0
- Rejection and RNG restoration checks: 8778
- Scenario rows: 329; failures: 0; missing families: 0
- Replay seed formula: `0xA51B1E + i*7919 + family.length*313 (uint32)`
- Reproduce: `node scripts/poe2-workshop-stress.mjs`; verify: `node scripts/poe2-workshop-stress.mjs --check`

## Per-family results

| Family | Scenario | Base | Transitions | Undo | Redo | Fork | Replay |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| ordinary | Exalted Orb | Rawhide Belt | 2565 | 2565 | 26 | 26 | 26 |
| essence | Essence of the Abyss | Rawhide Belt | 2565 | 2565 | 26 | 26 | 26 |
| alloy | Runic Alloy | Rawhide Belt | 2565 | 2565 | 26 | 26 | 26 |
| quality | Blacksmith's Whetstone | Shortbow | 2565 | 2565 | 26 | 26 | 26 |
| socket | Artificer + Soul Core | Golden Blade | 2566 | 2566 | 26 | 13 | 13 |
| special | Orb of Chance | Spiked Club | 855 | 855 | 9 | 9 | 9 |
| special | Mirror of Kalandra | Rawhide Belt | 855 | 855 | 9 | 9 | 9 |
| special | Hinekora's Lock | Rawhide Belt | 855 | 855 | 9 | 9 | 9 |
| forgemark | Crimson Iron | Shortbow | 2566 | 2566 | 26 | 13 | 13 |
| distillation | Liquid Emotion | Emerald | 2565 | 2565 | 26 | 26 | 26 |
| gem | Lesser Jeweller's Orb | Abyssal Pact | 2565 | 2565 | 26 | 26 | 26 |
| flux | Thaumaturgic Flux (Level 2) | Animus Exchange | 2565 | 2565 | 26 | 26 | 26 |
| waystone | Omen of Chaotic Rarity | Waystone (Tier 1) | 2565 | 2565 | 26 | 26 | 26 |
| instill | Finesse | Crimson Amulet | 2565 | 2565 | 26 | 26 | 26 |
| extraction | Orb of Extraction | Golden Blade | 2565 | 2565 | 27 | 9 | 9 |
| recombination | Recombination | Golden Blade | 2565 | 2565 | 26 | 26 | 26 |
| abyss | Preserved Collarbone | Ruby Ring | 2568 | 2568 | 28 | 7 | 7 |
| putrefaction | Omen of Putrefaction | Ruby Ring | 2574 | 2574 | 26 | 2 | 2 |
| bloodforged | Bloodvial of Komaki | Golden Blade | 642 | 642 | 8 | 4 | 4 |
| bloodforged | Bloodvial of Eldra | Rusted Cuirass | 642 | 642 | 8 | 4 | 4 |
| bloodforged | Bloodvial of Rithva | Crimson Amulet | 642 | 642 | 8 | 4 | 4 |
| bloodforged | Bloodvial of Sevira | Crimson Amulet | 642 | 642 | 8 | 4 | 4 |
| vaal | Vaal Orb | Rawhide Belt | 2565 | 2565 | 26 | 26 | 26 |
| sanctification | Omen of Sanctification + Divine Orb | Rawhide Belt | 2565 | 2565 | 26 | 26 | 26 |
| core-destabiliser | Core Destabiliser | Rough Greaves | 2565 | 2565 | 26 | 26 | 26 |
| infuser | Vaal Armourer's Infuser | Rusted Cuirass | 642 | 642 | 7 | 7 | 7 |
| infuser | Vaal Blacksmith's Infuser | Golden Blade | 642 | 642 | 7 | 7 | 7 |
| infuser | Vaal Arcanist's Infuser | Withered Wand | 642 | 642 | 7 | 7 | 7 |
| infuser | Vaal Catalysing Infuser | Crimson Amulet | 642 | 642 | 7 | 7 | 7 |
| socket-special | Cadigan's Epiphany | Stocky Mitts | 570 | 570 | 6 | 3 | 3 |
| socket-special | Astrid's Creativity | Golden Blade | 570 | 570 | 6 | 3 | 3 |
| socket-special | Serle's Triumph | Golden Blade | 570 | 570 | 6 | 3 | 3 |
| socket-special | Masterwork Rune | Golden Blade | 855 | 855 | 9 | 3 | 3 |
| warping-influence | Uhtred's Sidereus opens Chronomancy pool | Rough Greaves | 2566 | 2566 | 26 | 13 | 13 |
| runeforge | Runeforging recipe | Golden Blade | 2565 | 2565 | 26 | 26 | 26 |
| aldur-legacy | Aldur's Legacy on Bramblejack | Rusted Cuirass | 2566 | 2566 | 26 | 13 | 13 |
| rune-conversion | Ire of Aldur | Withered Wand | 855 | 855 | 9 | 9 | 9 |
| rune-conversion | Breath of Aldur | Withered Wand | 855 | 855 | 9 | 9 | 9 |
| rune-conversion | Passion of Aldur | Withered Wand | 855 | 855 | 9 | 9 | 9 |
| catalog/Abyssal materials | Preserved Rib | Rusted Cuirass | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Ancient Rib | Rusted Cuirass | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Gnawed Rib | Rusted Cuirass | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Altered Collarbone | Crimson Amulet | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Preserved Cranium | Ruby | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Preserved Collarbone | Crimson Amulet | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Ancient Collarbone | Crimson Amulet | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Gnawed Collarbone | Crimson Amulet | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Preserved Vertebrae | Waystone (Tier 1) | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Preserved Jawbone | Golden Blade | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Ancient Jawbone | Golden Blade | 214 | 214 | 3 | 3 | 3 |
| catalog/Abyssal materials | Gnawed Jawbone | Golden Blade | 214 | 214 | 3 | 3 | 3 |
| catalog/Forgemarks | Incurable Hide | Rusted Cuirass | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Undying Hide | Rusted Cuirass | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Scarlet Hide | Rusted Cuirass | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Crimson Leather | Rusted Cuirass | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Bloodvial of Eldra | Rusted Cuirass | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Raw Bloodstone | Ruby | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Auric Gold | Crimson Amulet | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Eternal Gold | Crimson Amulet | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Vermilion Gold | Crimson Amulet | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Crimson Silver | Crimson Amulet | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Bloodvial of Komaki | Golden Blade | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Bloodvial of Rithva | Crimson Amulet | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Bloodvial of Sevira | Crimson Amulet | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Sanguine Iron | Golden Blade | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Sovereign Iron | Golden Blade | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Crimson Iron | Golden Blade | 151 | 151 | 2 | 2 | 2 |
| catalog/Forgemarks | Crimson Copper | Golden Blade | 151 | 151 | 2 | 2 | 2 |
| catalog/Orbs | Artificer's Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Orb of Augmentation | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Greater Orb of Augmentation | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Perfect Orb of Augmentation | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Exalted Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Greater Exalted Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Perfect Exalted Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Lesser Jeweller's Orb | Withered Wand | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Greater Jeweller's Orb | Withered Wand | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Perfect Jeweller's Orb | Withered Wand | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Vaal Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Mirror of Kalandra | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Fracturing Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Hinekora's Lock | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Divine Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Orb of Annulment | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Chaos Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Greater Chaos Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Perfect Chaos Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Regal Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Greater Regal Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Perfect Regal Orb | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Orb of Chance | Spiked Club | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Orb of Transmutation | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Greater Orb of Transmutation | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Perfect Orb of Transmutation | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Orbs | Orb of Alchemy | Golden Blade | 95 | 95 | 1 | 1 | 1 |
| catalog/Fluxes | Void Flux | Rusted Cuirass | 642 | 642 | 7 | 7 | 7 |
| catalog/Fluxes | Chilling Flux | Diamond | 642 | 642 | 7 | 7 | 7 |
| catalog/Fluxes | Blazing Flux | Diamond | 642 | 642 | 7 | 7 | 7 |
| catalog/Fluxes | Crackling Flux | Diamond | 642 | 642 | 7 | 7 | 7 |
| catalog/Quality | Armourer's Scrap | Rusted Cuirass | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Glassblower's Bauble | Lesser Life Flask | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Gemcutter's Prism | Abyssal Pact | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Vaal Arcanist's Infuser | Withered Wand | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Vaal Catalysing Infuser | Crimson Amulet | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Vaal Blacksmith's Infuser | Golden Blade | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Vaal Armourer's Infuser | Rusted Cuirass | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Arcanist's Etcher | Withered Wand | 285 | 285 | 3 | 3 | 3 |
| catalog/Quality | Blacksmith's Whetstone | Golden Blade | 285 | 285 | 3 | 3 | 3 |
| catalog/Essences | Essence of the Abyss | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of the Breach | Crimson Amulet | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Horror | Stocky Mitts | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Hysteria | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Insanity | Rawhide Belt | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Command | Rattling Sceptre | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Battle | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of the Infinite | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Sorcery | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Ruin | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Ice | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Thawing | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Seeking | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Enhancement | Garment | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Flames | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Insulation | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of the Body | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Electricity | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Grounding | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of the Mind | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Abrasion | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Opulence | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Haste | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Essence of Alacrity | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Command | Rattling Sceptre | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Battle | Stocky Mitts | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of the Infinite | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Sorcery | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Ruin | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Ice | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Thawing | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Seeking | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Enhancement | Garment | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Flames | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Insulation | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of the Body | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Electricity | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Grounding | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of the Mind | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Abrasion | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Opulence | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Haste | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Greater Essence of Alacrity | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Command | Rattling Sceptre | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Battle | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of the Infinite | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Sorcery | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Ruin | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Ice | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Thawing | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Seeking | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Enhancement | Garment | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Flames | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Insulation | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of the Body | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Electricity | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Grounding | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of the Mind | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Abrasion | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Opulence | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Haste | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Lesser Essence of Alacrity | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Command | Rattling Sceptre | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Battle | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of the Infinite | Crimson Amulet | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Sorcery | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Ruin | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Ice | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Thawing | Rusted Greathelm | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Seeking | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Enhancement | Crimson Amulet | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Flames | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Insulation | Rawhide Belt | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of the Body | Rusted Cuirass | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Electricity | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Grounding | Stocky Mitts | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of the Mind | Iron Ring | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Abrasion | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Opulence | Stocky Mitts | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Haste | Golden Blade | 32 | 32 | 1 | 1 | 1 |
| catalog/Essences | Perfect Essence of Alacrity | Withered Wand | 32 | 32 | 1 | 1 | 1 |
| catalog/Special crafting | Architect's Orb | Golden Blade | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Orb of Extraction | Golden Blade | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Core Destabiliser | Rawhide Belt | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Kopec's Orb of Sacrifice | Rusted Cuirass | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Yugul's Orb of Sacrifice | Ruby | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Kamasa's Orb of Sacrifice | Crimson Amulet | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Yaomac's Orb of Sacrifice | Golden Blade | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Vaal Cultivation Orb | Diamond | 257 | 257 | 3 | 3 | 3 |
| catalog/Special crafting | Vaal Siphoner | Crimson Amulet | 514 | 514 | 6 | 3 | 3 |
| catalog/Catalysts | Reaver Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Adaptive Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Sibilant Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Chayula's Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Tul's Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Carapace Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Xoph's Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Flesh Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Esh's Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Neural Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Necrotic Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Uul-Netol's Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Skittering Catalyst | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Reaver Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Adaptive Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Sibilant Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Chayula's Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Tul's Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Carapace Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Xoph's Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Flesh Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Esh's Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Neural Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Necrotic Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Uul-Netol's Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Catalysts | Refined Skittering Catalyst | Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Skill gem | Thaumaturgic Flux (Level 10) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 11) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 12) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 13) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 14) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 15) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 16) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 17) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 18) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 19) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 2) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 20) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 3) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 4) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 5) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 6) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 7) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 8) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Thaumaturgic Flux (Level 9) | Animus Exchange | 129 | 129 | 2 | 2 | 2 |
| catalog/Skill gem | Perfect Flux | Withered Wand | 129 | 129 | 2 | 2 | 2 |
| catalog/Alloys | Runic Alloy | Crimson Amulet | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Celestial Alloy | Golden Blade | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Transcendent Alloy | Golden Blade | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | The Runebinder's Alloy | Withered Wand | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | The Runefather's Alloy | Wooden Club | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Adaptive Alloy | Withered Wand | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Protective Alloy | Golden Blade | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Expansive Alloy | Rusted Cuirass | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Swift Alloy | Stocky Mitts | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Cyclonic Alloy | Rusted Cuirass | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Prismatic Alloy | Golden Blade | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Mystic Alloy | Withered Wand | 198 | 198 | 2 | 2 | 2 |
| catalog/Alloys | Sovereign Alloy | Golden Blade | 198 | 198 | 2 | 2 | 2 |
| catalog/Runeforging | Verisium | Rusted Cuirass | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Exceptional Verisium | Sacrificial Regalia | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Medved's Crest of the Circle | Bastard Sword | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Vorana's Crest of the Scythe | Arced Blade | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Uhtred's Crest of the Chalice | Morning Star | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Olroth's Crest of the Sun | Vampiric Longsword | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Veridical Starlit Ore | Rawhide Belt | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Venerable Starlit Ore | Rawhide Belt | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Starlit Ore | Rawhide Belt | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Warding Starlit Ore | Rawhide Belt | 234 | 234 | 3 | 3 | 3 |
| catalog/Runeforging | Revered Starlit Ore | Rawhide Belt | 234 | 234 | 3 | 3 | 3 |
| catalog/Distilled emotions | Diluted Liquid Ire | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Concentrated Liquid Isolation | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Diluted Liquid Guilt | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Diluted Liquid Greed | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Liquid Paranoia | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Liquid Envy | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Liquid Disgust | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Liquid Despair | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Concentrated Liquid Fear | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Concentrated Liquid Suffering | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Diluted Liquid Ire | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Concentrated Liquid Isolation | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Diluted Liquid Guilt | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Diluted Liquid Greed | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Liquid Paranoia | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Liquid Envy | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Liquid Disgust | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Liquid Despair | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Concentrated Liquid Fear | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Concentrated Liquid Suffering | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Potent Liquid Melancholy | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Potent Liquid Ferocity | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Potent Liquid Contempt | Crimson Amulet | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Potent Liquid Melancholy | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Potent Liquid Ferocity | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Distilled emotions | Ancient Potent Liquid Contempt | Time-Lost Ruby | 99 | 99 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Necromancy | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Necromancy | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of the Sovereign | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of the Liege | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of the Blackblooded | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Abyssal Echoes | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Putrefaction | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Alchemy | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Alchemy | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Light | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Annulment | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Annulment | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Greater Annulment | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of the Ancients | Twig Focus | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Chance | Spiked Club | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Whittling | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Chaotic Rarity | Waystone (Tier 1) | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Chaotic Effectiveness | Waystone (Tier 1) | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Chaotic Monsters | Waystone (Tier 1) | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Chaotic Quantity | Waystone (Tier 1) | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Erasure | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Erasure | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of the Blessed | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sanctification | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Homogenising Exaltation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Exaltation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Exaltation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Greater Exaltation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Catalysing Exaltation | Crimson Amulet | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Crystallisation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Crystallisation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Homogenising Coronation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Sinistral Coronation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Dextral Coronation | Golden Blade | 74 | 74 | 1 | 1 | 1 |
| catalog/Omens | Omen of Corruption | Golden Blade | 74 | 74 | 1 | 1 | 1 |

## Added mechanics covered

The expanded scenarios include every Bloodvial, all four Vaal Infusers, Vaal Orb, Omen of Sanctification with a Divine Orb, Core Destabiliser, Runeforging, Bramblejack through Aldur's Legacy, three verified elemental Rune conversions, Cadigan's Epiphany, Astrid's Creativity, Serle's Triumph, Masterwork Rune, and the Warping influence pool. The Warping fixture commits Uhtred's Sidereus and checks all 17 Chronomancy modifiers become eligible on Rough Greaves. Random Alchemy output is not used as the positive witness for that family. Well of Souls coverage retains stacked Omens, Echoes rerolls, protected removals, stale selections and bounded Putrefaction.

## Controls and gaps

All failure controls must be true: `{"staleChoice":true,"invalidReveal":true,"freeReroll":true,"putrefactionBounded":true,"lockForecastPreserved":true,"lockClearedAfterUse":true,"rngMismatchDetected":true,"incorrectCostDetected":true,"lostFractureDetected":true,"originalEmotionOverflowRejected":true,"infuserBelowMaximumQualityRejected":true,"coreWithoutInputRejected":true,"staleRuneforgeRecipeRejected":true,"sanctificationRepeatRejected":true,"fracturedRuneConversionPreserved":true,"cadiganSocketBoundProtected":true}`. The regression fixture is a rare Emerald Jewel at item level 80 with modifiers `JewelFlaskChargesGained, JewelCharmChargesGained, JewelFragmentDamage, JewelQuiverEffect`; the fixed verifier checks that Diluted Liquid Ire (`Metadata/Items/Currency/DistilledEmotion1`) cannot commit the previously observed 2-prefix/2-suffix overflow under RNG seed 10847895. Unsupported or undiscovered scenarios are recorded in the JSON report and cause a nonzero exit.

The verifier validates the engine's deterministic model and replay behavior. It does not establish actual in-game odds; the JSON report records all sampled base/action pairs and seeds.
