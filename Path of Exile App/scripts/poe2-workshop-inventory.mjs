import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const check = process.argv.includes('--check');
const basePath = 'data-sources/poe2/items/raw/base_items.json';
const catalogPath = 'renderer/public/poe2/currency/catalog.json';
const bases = JSON.parse(await readFile(resolve(root, basePath), 'utf8'));
const catalog = JSON.parse(await readFile(resolve(root, catalogPath), 'utf8')).currencies;
const runeforging = JSON.parse(await readFile(resolve(root, 'data-sources/poe2/items/runeforging-recipes.json'), 'utf8'));
const catalogById = new Map(catalog.map(entry => [entry.id, entry]));
const artworkFiles = new Set(catalog.map(entry => entry.icon).filter(Boolean)).size;
const active = Object.entries(bases).filter(([id]) => id.startsWith('Metadata/Items/Currency/'));
const norm = value => typeof value === 'string' ? value.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim() : '';
const research = {
  'Metadata/Items/Currency/CurrencyIncursionVaalIncubator': {
    disposition: 'candidate', targets: ['jewellery'],
    reason: 'Pinned source calls this an IncubatorStackable and describes a Corrupted Rare Jewellery target; current PoE2DB confirms it applies a kill threshold, then downgrades one random modifier and improves other modifier values. It is a real item-modifying incubator, but the engine owner must model delayed completion and outcomes.',
    refs: ['https://poe2db.tw/us/Vaal_Siphoner'],
  },
  'Metadata/Items/Currency/CurrencyRerollRemnant': {
    disposition: 'excluded', targets: [],
    reason: 'Pinned description says it starts a Runic Remnant encounter with a random inscription. Current PoE2DB identifies the target as a Runic Remnant, not a craftable item.',
    refs: ['https://poe2db.tw/Liquid_Verisium', 'https://poe2db.wiki/db/currency/liquid-verisium'],
  },
  'Metadata/Items/Currency/ConquerorsReforgeVampireJewel': {
    disposition: 'quarantined', targets: ['jewel'],
    reason: 'Pinned StackableCurrency has no effect description. PoE2DB pages conflict: English lists a 2,500 Gold exchange fee while regional pages report Acquisition: Not in game. Do not infer Bloodmark behavior from its ID/name.',
    refs: ['https://poe2db.tw/us/Bloodstone_of_Sevira', 'https://poe2db.tw/ru/Bloodstone_of_Sevira'],
  },
  'Metadata/Items/Currency/MoltenLump': {
    disposition: 'quarantined', targets: [],
    reason: 'Pinned record is item_class Currency (not StackableCurrency), has no description, and uses a QuestItems art path. Current item databases confirm a 2x2 Currency base with no modifiers, but provide no use/effect. Community recipe theories are not validated item behavior.',
    refs: ['https://poe2db.tw/us/Coalesced_Essence', 'https://pathofmuffins.com/items/coalesced-essence'],
  },
  'Metadata/Items/Currency/Conquerors/EzomyteKey': {
    disposition: 'excluded', targets: [], reason: 'Pinned item class is PinnacleKeyStackable; PoE2DB labels this a Pinnacle Key with quest_item tag. It opens progression content, not an item-modification target.', refs: ['https://poe2db.tw/us/Seviras_First_Signet'],
  },
  'Metadata/Items/Currency/Conquerors/MarakethKey': {
    disposition: 'excluded', targets: [], reason: 'Pinned item class is PinnacleKeyStackable; the matching PoE2DB key record is a Pinnacle Key with quest_item tag, not an item-modification currency.', refs: ['https://poe2db.tw/us/Seviras_Second_Signet'],
  },
  'Metadata/Items/Currency/Conquerors/KaruiKey': {
    disposition: 'excluded', targets: [], reason: 'Pinned item class is PinnacleKeyStackable; the matching PoE2DB key record is a Pinnacle Key with quest_item tag, not an item-modification currency.', refs: ['https://poe2db.tw/us/Seviras_Third_Signet'],
  },
  'Metadata/Items/Currency/CurrencyConflictOrb': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB item page says Acquisition: Not in game. The source effect references Searing Exarch/Eater of Worlds influence, but this is a retained legacy record, not current PoE2 crafting evidence.', refs: ['https://poe2db.tw/pt/Orb_of_Conflict'],
  },
  'Metadata/Items/Currency/CurrencyRerollMagic': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB page explicitly says Acquisition: Not in game; retained Orb of Alteration record is a legacy identity.', refs: ['https://poe2db.tw/us/Orb_of_Alteration'],
  },
  'Metadata/Items/Currency/CurrencyConvertToNormal': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB page explicitly says Acquisition: Not in game; retained Orb of Scouring record is legacy.', refs: ['https://poe2db.tw/us/Orb_of_Scouring'],
  },
  'Metadata/Items/Currency/CurrencyBreachUpgradeUniqueChaos': { disposition: 'excluded', targets: [], reason: 'PoE2DB page explicitly reports Acquisition: Not in game for Blessing of Chayula; retained Breach-unique upgrade record is not an available PoE2 currency.', refs: ['https://poe2db.tw/us/Blessing_of_Chayula'] },
  'Metadata/Items/Currency/CurrencyBreachUpgradeUniqueCold': { disposition: 'excluded', targets: [], reason: 'Legacy PoE1 Breach blessing family; current PoE2DB identifies the corresponding item as not in game. This raw ID is not evidence of a PoE2 item craft.', refs: ['https://poe2db.tw/us/Blessing_of_Tul'] },
  'Metadata/Items/Currency/CurrencyBreachUpgradeUniqueFire': { disposition: 'excluded', targets: [], reason: 'Legacy PoE1 Breach blessing family; current PoE2DB identifies the corresponding item as not in game. This raw ID is not evidence of a PoE2 item craft.', refs: ['https://poe2db.tw/us/Blessing_of_Xoph'] },
  'Metadata/Items/Currency/CurrencyBreachUpgradeUniqueLightning': { disposition: 'excluded', targets: [], reason: 'Legacy PoE1 Breach blessing family; current PoE2DB identifies the corresponding item as not in game. This raw ID is not evidence of a PoE2 item craft.', refs: ['https://poe2db.tw/us/Blessing_of_Esh'] },
  'Metadata/Items/Currency/CurrencyBreachUpgradeUniquePhysical': { disposition: 'excluded', targets: [], reason: 'Legacy PoE1 Breach blessing family; current PoE2DB identifies the corresponding item as not in game. This raw ID is not evidence of a PoE2 item craft.', refs: ['https://poe2db.tw/us/Blessing_of_Uul-Netol'] },
  'Metadata/Items/Currency/CurrencyDelveCraftingSockets': { disposition: 'excluded', targets: [], reason: 'Fundamental Fossil is a retained Delve fossil record; current PoE2DB explicitly reports Acquisition: Not in game.', refs: ['https://poe2db.tw/us/Fundamental_Fossil'] },
  'Metadata/Items/Currency/CurrencyIncursionExtractAllSocketablesBench': {
    disposition: 'excluded', targets: [],
    reason: 'This is the released bench/service token duplicate named Orb of Extraction, with no effect description. The distinct `CurrencyIncursionExtractAllSocketablesCurrency` identity has the actual item-use description and is the currency listed for the live Fate of the Vaal Kishara’s Acquisition craft; do not expose this bench token as a second player currency.',
    refs: ['https://poe2db.tw/Fate_of_the_Vaal_league', 'https://poe2db.tw/us/Orb_of_Extraction'],
  },
  'Metadata/Items/Currency/CurrencyIncursionDoubleCorrupt': {
    disposition: 'candidate', targets: ['equipment', 'jewel'],
    reason: 'Current Fate of the Vaal craft list includes Architect’s Orb under Corruption Altar. The pinned released item description says it unpredictably modifies or destroys corrupted equipment or a jewel; its outcome pool is not modeled in the Workshop yet.',
    refs: ['https://poe2db.tw/Fate_of_the_Vaal_league', 'https://poe2db.tw/us/Architects_Orb'],
  },
  'Metadata/Items/Currency/CurrencyIncursionDoubleCorruptGem': {
    disposition: 'candidate', targets: ['gem'],
    reason: 'Current Fate of the Vaal craft list includes Crystallised Corruption under Corruption Altar. The pinned released description says it unpredictably modifies or destroys a corrupted skill gem; outcome weights and legal gem states remain unmodeled.',
    refs: ['https://poe2db.tw/Fate_of_the_Vaal_league', 'https://poe2db.tw/us/Crystallised_Corruption'],
  },
  'Metadata/Items/Currency/CurrencyIncursionMutateUnique': {
    disposition: 'candidate', targets: ['equipment', 'jewel'],
    reason: 'Current Fate of the Vaal craft list includes Vaal Cultivation Orb under Juatalotli’s Triumph. Its pinned released description applies to corrupted Vaal uniques and can replace non-Vaal uniques with a corrupted Vaal unique of the same item class; the output pools and weights remain unmodeled.',
    refs: ['https://poe2db.tw/Fate_of_the_Vaal_league', 'https://poe2db.tw/us/Vaal_Cultivation_Orb'],
  },
  'Metadata/Items/Currency/CurrencyIncursionExtractAllSocketablesCurrency': {
    disposition: 'candidate', targets: ['equipment'],
    reason: 'Current Fate of the Vaal craft list includes Orb of Extraction under Kishara’s Acquisition. The pinned description destroys equipment and returns non socket-bound augments; socket-bound runes/soul cores are explicitly excluded by the source wording.',
    refs: ['https://poe2db.tw/Fate_of_the_Vaal_league', 'https://poe2db.tw/us/Orb_of_Extraction'],
  },
  'Metadata/Items/Currency/CurrencyVerisiumMetalBreach1': {
    disposition: 'quarantined', targets: ['equipment'],
    reason: 'Evidence conflicts: current client-derived PoE2 item pages show an Anvil “transform Equipment” tooltip, but PoE2DB marks the identity Not in game and the checked 811 Runeforging rows contain none of the three Mutated/Founders/Corrupted Verisium IDs. No live craft/output evidence is verified.',
    refs: ['https://pathofmuffins.com/items/mutated-verisium', 'https://poe2db.tw/us/Mutated_Verisium', 'https://poe2dat.com/en/endgame/runeforging'],
  },
  'Metadata/Items/Currency/CurrencyVerisiumMetalKalguur1': {
    disposition: 'quarantined', targets: ['equipment'],
    reason: 'Evidence conflicts: current client-derived PoE2 item pages show an Anvil “transform Equipment” tooltip, but PoE2DB marks the identity Not in game and the checked 811 Runeforging rows contain none of the three Mutated/Founders/Corrupted Verisium IDs. No live craft/output evidence is verified.',
    refs: ['https://pathofmuffins.com/items/founders-verisium', 'https://poe2db.tw/Founders_Verisium', 'https://poe2dat.com/en/endgame/runeforging'],
  },
  'Metadata/Items/Currency/CurrencyVerisiumMetalVaal1': {
    disposition: 'quarantined', targets: ['equipment'],
    reason: 'Evidence conflicts: current client-derived PoE2 item pages show an Anvil “transform Equipment” tooltip, but current PoE2DB availability and the checked 811 Runeforging rows provide no evidence of this identity in a current craft. No live craft/output evidence is verified.',
    refs: ['https://pathofmuffins.com/items/corrupted-verisium', 'https://poe2db.tw/us/Corrupted_Verisium', 'https://poe2dat.com/en/endgame/runeforging'],
  },
  'Metadata/Items/Currency/MoltenLump': {
    disposition: 'quarantined', targets: [],
    reason: 'Pinned record is a 2×2 Currency item called Coalesced Essence with no effect description and a QuestItems art path. Current data source confirms the base exists but supplies no effect or acquisition; community hypotheses are not evidence of a craft.',
    refs: ['https://pathofmuffins.com/items/coalesced-essence', 'https://poe2db.tw/us/Coalesced_Essence'],
  },
  'Metadata/Items/Currency/CurrencyRerollMapType': {
    disposition: 'candidate', targets: ['waystone'],
    reason: 'PoE2-specific 0.5.5 item data gives Orb of Horizons the effect “Reforges a map item as another of the same tier”; the current PoE2 Waystone is the craftable item placed in the Map Device, and the pinned Waystone bases use item class Map. This supports a Waystone target, not arbitrary named PoE1 maps.',
    refs: ['https://pathofmuffins.com/items/orb-of-horizons', 'https://www.poe2wiki.net/wiki/Waystone', 'https://github.com/repoe-fork/poe2/blob/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data/base_items.json'],
  },
  'Metadata/Items/Currency/ConquerorsReforgeWeaponLowQuest': {
    disposition: 'excluded', targets: [],
    reason: 'This is the old Crimson Copper quest/cost record, not the current Forgemark item identity. PoE2 references document the 1.0.0c rename to Sanguar Resin; the active player currency has a separate metadata ID and is inventoried there.',
    refs: ['https://poe2db.tw/us/Forged_in_Blood', 'https://necrohorde.com/crafting'],
  },
  'Metadata/Items/Currency/CurrencyInstillingOrb': {
    disposition: 'excluded', targets: ['flask'],
    reason: 'The pinned flask-enchant effect is a legacy PoE1-style record; current PoE2DB explicitly reports Acquisition: Not in game for this exact metadata ID.',
    refs: ['https://poe2db.tw/us/Instilling_Orb'],
  },
  'Metadata/Items/Currency/CurrencyEnkindlingOrb': {
    disposition: 'excluded', targets: ['flask'],
    reason: 'The pinned flask-enchant effect is a legacy PoE1-style record; current PoE2DB explicitly reports Acquisition: Not in game for this exact metadata ID.',
    refs: ['https://poe2db.tw/us/Enkindling_Orb'],
  },
  'Metadata/Items/Currency/CurrencyRerollSocketColours': {
    disposition: 'excluded', targets: ['gem'],
    reason: 'Chromatic Orb is a retained legacy identity and current PoE2DB explicitly reports Acquisition: Not in game. PoE2 gem socketing uses its own active item systems.',
    refs: ['https://poe2db.tw/sp/Chromatic_Orb'],
  },
  'Metadata/Items/Currency/CurrencyRerollDefences': {
    disposition: 'excluded', targets: ['armour'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Sacred Orb; the pinned effect alone is not evidence this PoE1 armour-base reroller is usable in PoE2.',
    refs: ['https://poe2db.tw/ru/Sacred_Orb'],
  },
  'Metadata/Items/Currency/CurrencyRerollImplicit': {
    disposition: 'excluded', targets: ['equipment'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Blessed Orb; the pinned implicit-reroll tooltip is a retained legacy item record.',
    refs: ['https://poe2db.tw/sp/Blessed_Orb'],
  },
  'Metadata/Items/Currency/CurrencyRerollSocketLinks': {
    disposition: 'excluded', targets: ['equipment'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Orb of Fusing; the socket-link effect is a retained legacy record.',
    refs: ['https://poe2db.tw/sp/Orb_of_Fusing'],
  },
  'Metadata/Items/Currency/CurrencyHellscapeRerollSocketLinks': {
    disposition: 'excluded', targets: ['equipment'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Tainted Orb of Fusing; it is a retained PoE1 Scourge/Hellscape-era item.',
    refs: ['https://poe2db.tw/us/Tainted_Orb_of_Fusing'],
  },
  'Metadata/Items/Currency/CurrencyMapQuality': {
    disposition: 'excluded', targets: ['waystone'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Cartographer’s Chisel; map quality is not evidence this retained PoE1 item is usable on PoE2 Waystones.',
    refs: ['https://poe2db.tw/Cartographers_Chisel'],
  },
  'Metadata/Items/Currency/CurrencyAddGemExperience': {
    disposition: 'excluded', targets: ['gem'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Facetor’s Lens. A retained gem-level experience tooltip does not establish PoE2 availability.',
    refs: ['https://poe2db.tw/th/Facetors_Lens'],
  },
  'Metadata/Items/Currency/CurrencyExtractOil': {
    disposition: 'excluded', targets: [],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Oil Extractor. The item depends on extracting anoint oils from items, a legacy system not established in PoE2.',
    refs: ['https://poe2db.tw/ru/Oil_Extractor'],
  },
  'Metadata/Items/Currency/CurrencyUpgradeToRareAndSetSockets': {
    disposition: 'excluded', targets: ['equipment'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Orb of Binding; retained PoE1 item record.',
    refs: ['https://poe2db.tw/ru/Orb_of_Binding'],
  },
  'Metadata/Items/Currency/CurrencyUpgradeInfluenceMod': {
    disposition: 'excluded', targets: ['armour'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Orb of Dominance. The described influence modifier system belongs to retained PoE1 records.',
    refs: ['https://poe2db.tw/us/Orb_of_Dominance'],
  },
  'Metadata/Items/Currency/CurrencyUpgradeMapTier': {
    disposition: 'excluded', targets: ['waystone'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Harbinger’s Orb. It upgrades named Atlas maps in a legacy PoE1 system; no current PoE2 Waystone use is evidenced.',
    refs: ['https://poe2db.tw/kr/Harbingers_Orb'],
  },
  'Metadata/Items/Currency/CurrencyRerollUnique': {
    disposition: 'excluded', targets: ['equipment'],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Ancient Orb; retained legacy unique reroll identity.',
    refs: ['https://poe2db.tw/sp/Ancient_Orb'],
  },
  'Metadata/Items/Currency/CurrencyStrongboxQuality': {
    disposition: 'excluded', targets: [],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Engineer’s Orb; its target is a Strongbox, not a craftable item base.',
    refs: ['https://poe2db.tw/us/Engineers_Orb'],
  },
  'Metadata/Items/Currency/CurrencyStrongboxQualityInfused': {
    disposition: 'excluded', targets: [],
    reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Infused Engineer’s Orb; its effect targets Strongboxes, not item bases.',
    refs: ['https://poe2db.tw/us/Infused_Engineers_Orb'],
  },
  'Metadata/Items/Currency/CurrencyRespecShapersOrb': {
    disposition: 'excluded', targets: [],
    reason: 'Unshaping Orb changes Atlas completion state, not a map item. Its operation depends on the named-map Atlas system rather than the PoE2 Waystone crafting pool.',
    refs: ['https://poe2db.tw/us/Unshaping_Orb', 'https://www.poe2wiki.net/wiki/Waystone'],
  },
  'Metadata/Items/Currency/CurrencyItemiseCapturedMonster': {
    disposition: 'excluded', targets: [],
    reason: 'Bestiary Orb itemises a captured monster for later Menagerie release; this is a Bestiary capture/service object, not an item-modifying craft target.',
    refs: ['https://poe2db.tw/us/Bestiary_Orb'],
  },
  'Metadata/Items/Currency/CurrencyItemisedCapturedMonster': {
    disposition: 'excluded', targets: [],
    reason: 'Imprinted Bestiary Orb stores a captured monster imprint; it is not a player item-modification currency. Its retained legacy status is separate from this target-type exclusion.',
    refs: ['https://poe2db.tw/us/Imprinted_Bestiary_Orb'],
  },
  'Metadata/Items/Currency/ConquerorsReforgeVampireJewel': {
    disposition: 'excluded', targets: ['jewel'],
    reason: 'PoE2DB explicitly reports Acquisition: Not in game for this exact item ID. A 2500 Gold currency exchange listing is not item acquisition and the pinned record has no effect description.',
    refs: ['https://poe2db.tw/ru/Bloodstone_of_Sevira'],
  },
  'Metadata/Items/Currency/CurrencyRefreshExpedition': {
    disposition: 'excluded', targets: [],
    reason: 'Exotic Coinage is a live PoE2 Expedition vendor/service currency used with Dannig; its record is currency-like but does not modify an item or item base.',
    refs: ['https://poe2db.tw/Exotic_Coinage', 'https://poe2db.tw/us/Expedition_league'],
  },
  'Metadata/Items/Currency/CurrencySkillGemToken': {
    disposition: 'excluded', targets: ['gem'],
    reason: 'Uncarved Gemstone is a retained gem-currency identity without a current PoE2 effect. PoE2’s current gem items are distinct Uncut Skill Gems, so this name/class alone does not identify an active gem-crafting currency.',
    refs: ['https://poe2db.tw/us/Uncarved_Gemstone', 'https://poe2db.tw/us/Uncut_Skill_Gem'],
  },
  'Metadata/Items/Currency/CurrencyItemisedProphecy': {
    disposition: 'excluded', targets: [],
    reason: 'Prophecy is a PoE1 prophecy-system item record; that system is not a current PoE2 item crafting process.',
    refs: ['https://poe2db.tw/us/Prophecy'],
  },
  'Metadata/Items/Currency/CurrencyPerandusCoin': {
    disposition: 'excluded', targets: [],
    reason: 'Perandus Coin is a vendor/exchange currency without an item-modifying target; the pinned record has no item-effect description.',
    refs: ['https://poe2db.tw/us/Perandus_Coin'],
  },
  'Metadata/Items/Currency/CurrencySilverCoin': {
    disposition: 'excluded', targets: [],
    reason: 'Silver Coin is a legacy Prophecy offering token with no item-modifying target; the pinned record has no effect description.',
    refs: ['https://poe2db.tw/us/Silver_Coin'],
  },
  'Metadata/Items/Currency/Expedition/ExpeditionPinnacleKeyShard': {
    disposition: 'excluded', targets: [],
    reason: 'Shattered Triskelion is an Expedition pinnacle-access fragment/reward, not an item modifier. Current Expedition references place it among logbook/pinnacle progression rewards.',
    refs: ['https://poe2db.tw/us/Expedition_league', 'https://poe2db.tw/Expedition_Logbook'],
  },
  'Metadata/Items/Currency/HarvestSeedBlue': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Primal Crystallised Lifeforce; this is a retained PoE1 Harvest currency identity.', refs: ['https://poe2db.tw/Primal_Crystallised_Lifeforce'],
  },
  'Metadata/Items/Currency/HarvestSeedGreen': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Vivid Crystallised Lifeforce; this is a retained PoE1 Harvest currency identity.', refs: ['https://poe2db.tw/Vivid_Crystallised_Lifeforce'],
  },
  'Metadata/Items/Currency/HarvestSeedRed': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Wild Crystallised Lifeforce; this is a retained PoE1 Harvest currency identity.', refs: ['https://poe2db.tw/Wild_Crystallised_Lifeforce'],
  },
  'Metadata/Items/Currency/HarvestSeedBoss': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for Sacred Crystallised Lifeforce; this is a retained PoE1 Harvest currency identity.', refs: ['https://poe2db.tw/Sacred_Crystallised_Lifeforce'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialBossAmulet': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Sacrifice'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialBossFlask': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/ru/Vial_of_the_Ghost'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialBossJewel': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Transcendence'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialFire': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/sp/Vial_of_Fate'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialHealing': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Summoning'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialLightning': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_the_Ritual'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialMinion': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Consequence'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialPoison': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Awakening'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialTrap': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Dominance'],
  },
  'Metadata/Items/Currency/CurrencyIncursionVialBossJewel': {
    disposition: 'excluded', targets: [], reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this Vial; it is not an active Vaal craft input.', refs: ['https://poe2db.tw/us/Vial_of_Transcendence'],
  },
};
const fossils = {
  CurrencyDelveCraftingAbyss: 'Hollow_Fossil', CurrencyDelveCraftingAttackMods: 'Serrated_Fossil',
  CurrencyDelveCraftingBleedPoison: 'Corroded_Fossil', CurrencyDelveCraftingCasterMods: 'Aetheric_Fossil',
  CurrencyDelveCraftingChaos: 'Aberrant_Fossil', CurrencyDelveCraftingCold: 'Frigid_Fossil',
  CurrencyDelveCraftingCorruptEssence: 'Glyphic_Fossil', CurrencyDelveCraftingDefences: 'Dense_Fossil',
  CurrencyDelveCraftingElemental: 'Prismatic_Fossil', CurrencyDelveCraftingEnchant: 'Deft_Fossil',
  CurrencyDelveCraftingFire: 'Scorched_Fossil', CurrencyDelveCraftingGemLevel: 'Faceted_Fossil',
  CurrencyDelveCraftingLife: 'Pristine_Fossil', CurrencyDelveCraftingLightning: 'Metallic_Fossil',
  CurrencyDelveCraftingLuckyModRolls: 'Sanctified_Fossil', CurrencyDelveCraftingMana: 'Lucent_Fossil',
  CurrencyDelveCraftingMinionsAuras: 'Bound_Fossil', CurrencyDelveCraftingMirror: 'Fractured_Fossil',
  CurrencyDelveCraftingPhysical: 'Jagged_Fossil', CurrencyDelveCraftingQuality: 'Perfect_Fossil',
  CurrencyDelveCraftingRandom: 'Tangled_Fossil', CurrencyDelveCraftingSellPrice: 'Gilded_Fossil',
  CurrencyDelveCraftingSpeed: 'Shuddering_Fossil', CurrencyDelveCraftingVaal: 'Bloodstained_Fossil',
};
for (const [suffix, slug] of Object.entries(fossils)) research[`Metadata/Items/Currency/${suffix}`] = {
  disposition: 'excluded', targets: [],
  reason: `Current PoE2DB identifies the pinned ${suffix} identity as a Fossil but explicitly reports Acquisition: Not in game; the modifier-crafting tooltip is retained from PoE1 Delve.`,
  refs: [`https://poe2db.tw/us/${slug}`],
};
const unavailable = {
  CurrencyAddAtlasMod: 'Simple_Sextant', CurrencyAddAtlasModMid: 'Prime_Sextant',
  CurrencyAddAtlasModHigh: 'Awakened_Sextant', CurrencyAddAtlasModMaven: 'Elevated_Sextant',
  CurrencyRerollSkillQualityType: 'Prime_Regrading_Lens', CurrencyRerollSupportQualityType: 'Secondary_Regrading_Lens',
  CurrencyHellscapeAddModToRare: 'Tainted_Exalted_Orb', CurrencyHellscapeArmourQuality: 'Tainted_Armourers_Scrap',
  CurrencyHellscapeRerollRare: 'Tainted_Chaos_Orb', CurrencyHellscapeRerollSocketColours: 'Tainted_Chromatic_Orb',
  CurrencyHellscapeRerollSocketNumbers: 'Tainted_Jewellers_Orb', CurrencyHellscapeUpgradeModTier: 'Tainted_Divine_Teardrop',
  CurrencyHellscapeUpgradeToUnique: 'Tainted_Mythic_Orb', CurrencyHellscapeWeaponQuality: 'Tainted_Blacksmiths_Whetstone',
  OmenGambleNoGoldCost: 'Omen_of_Gambling', OmenOnDeathPreventExpLoss: 'Omen_of_Amelioration',
  OmenOnLowLifeFullyHeal: 'Omen_of_Resurgence', OmenOnLowLifeRecoverCharges: 'Omen_of_Refreshment',
  OmenRogueExileSummonsPartyMember: 'Omen_of_Reinforcements', OmenSellVendorRandomise: 'Omen_of_Bartering',
  OmenShrineAdditionalEffect: 'Omen_of_Answered_Prayers', OmenStrongboxOpenableAgain: 'Omen_of_Secret_Compartments',
  OmenTormentedMonsterReleased: 'Omen_of_the_Hunt',
};
for (const [suffix, slug] of Object.entries(unavailable)) research[`Metadata/Items/Currency/${suffix}`] = {
  disposition: 'excluded', targets: [],
  reason: suffix.startsWith('Omen')
    ? `This Omen is a current PoE2 gameplay trigger for ${slug.replaceAll('_', ' ')} but does not alter a craftable item. It is excluded from the item-currency inventory by target type.`
    : `Current PoE2DB explicitly reports Acquisition: Not in game for this exact retained legacy currency identity; pinned item-effect text is not current PoE2 availability evidence.`,
  refs: suffix.startsWith('Omen') ? ['https://pathofmuffins.com/currency?cat=Omen'] : [`https://poe2db.tw/us/${slug}`],
};
const eldritch = {
  CurrencyEldritchAddModToRare: 'Eldritch_Exalted_Orb',
  CurrencyEldritchEmber1: 'Lesser_Eldritch_Ember', CurrencyEldritchEmber2: 'Greater_Eldritch_Ember',
  CurrencyEldritchEmber3: 'Grand_Eldritch_Ember', CurrencyEldritchEmber4: 'Exceptional_Eldritch_Ember',
  CurrencyEldritchIchor1: 'Lesser_Eldritch_Ichor', CurrencyEldritchIchor2: 'Greater_Eldritch_Ichor',
  CurrencyEldritchIchor3: 'Grand_Eldritch_Ichor', CurrencyEldritchIchor4: 'Exceptional_Eldritch_Ichor',
  CurrencyEldritchRemoveMod: 'Eldritch_Orb_of_Annulment', CurrencyEldritchRerollRare: 'Eldritch_Chaos_Orb',
};
for (const [suffix, slug] of Object.entries(eldritch)) research[`Metadata/Items/Currency/${suffix}`] = {
  disposition: 'excluded', targets: ['armour'],
  reason: 'Current PoE2DB explicitly reports Acquisition: Not in game for this retained Eldritch currency. Its effect is tied to Searing Exarch/Eater of Worlds influence, not a current PoE2 influence system.',
  refs: [`https://poe2db.tw/us/${slug}`],
};
for (const [id, slug, effect] of [
  ['Metadata/Items/Currency/CurrencyAddAtlasMod', 'Simple_Sextant', 'adds or rerolls a modifier on a Voidstone'],
  ['Metadata/Items/Currency/CurrencyAddAtlasModMid', 'Prime_Sextant', 'adds or rerolls a modifier on a Voidstone'],
  ['Metadata/Items/Currency/CurrencyAddAtlasModHigh', 'Awakened_Sextant', 'adds or rerolls a modifier on a Voidstone'],
  ['Metadata/Items/Currency/CurrencyAddAtlasModMaven', 'Elevated_Sextant', 'adds or rerolls a modifier on a Voidstone'],
  ['Metadata/Items/Currency/CurrencyItemiseSextantModifier', 'Surveyors_Compass', 'stores a Sextant modifier from a Voidstone'],
  ['Metadata/Items/Currency/CurrencyItemisedSextantModifier', 'Charged_Compass', 'applies a stored Sextant modifier to a Voidstone'],
]) research[id] = {
  disposition: 'quarantined', targets: [],
  reason: `The pinned effect (${effect}) requires a Voidstone. Current PoE2DB says Ceremonial and Decayed Voidstones and Prime Sextant are unavailable, while current Path of Muffins 1.0 currency data still lists Sextants. PoE2’s documented map-item bases are tiered Waystones. This evidence conflicts on raw item presence versus current player use, so these atlas modifiers remain quarantined.`,
  refs: [`https://poe2db.tw/us/${slug}`, 'https://pathofmuffins.com/currency?cat=Currency', 'https://poe2db.tw/us/Ceremonial_Voidstone', 'https://poe2db.tw/us/Decayed_Voidstone', 'https://www.poe2wiki.net/wiki/Waystone'],
};
for (const [id, slug] of [
  ['Metadata/Items/Currency/CurrencyHeistArmourEnchant', 'Tailoring_Orb'],
  ['Metadata/Items/Currency/CurrencyHeistWeaponEnchant', 'Tempering_Orb'],
]) research[id] = {
  disposition: 'quarantined', targets: [id.endsWith('ArmourEnchant') ? 'armour' : 'weapon'],
  reason: 'This is a Heist enchant currency with an item-modifying pinned tooltip, but the current PoE2 evidence found does not establish a live PoE2 drop/use. Keep individually quarantined until a current patch source resolves the PoE2DB item record.',
  refs: [`https://poe2db.tw/us/${slug}`],
};
for (const [id, slug] of [
  ['Metadata/Items/Currency/CurrencySealMapHigh', 'Master_Cartographers_Seal'],
  ['Metadata/Items/Currency/CurrencySealMapLow', 'Apprentice_Cartographers_Seal'],
  ['Metadata/Items/Currency/CurrencySealMapMid', 'Journeyman_Cartographers_Seal'],
]) research[id] = {
  disposition: 'excluded', targets: [],
  reason: 'This Cartographer’s Seal changes Atlas completion state for named maps; it does not modify a map item. Pinned source retains this legacy PoE1 Atlas operation.',
  refs: [`https://poe2db.tw/us/${slug}`, 'https://www.poe2wiki.net/wiki/Waystone'],
};
for (const [id, slug] of [
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportBlighted', 'Blighted_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportBreachstone', 'Otherworldly_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportCorrupted', 'Vaal_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportDelirium', 'Delirious_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportExplorers', 'Explorers_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportGuardian', 'Influenced_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportJuiced', 'Operatives_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportMoreHidden', 'Comprehensive_Scouting_Report'],
  ['Metadata/Items/Currency/ScoutingReports/AtlasScoutingReportUnique', 'Singular_Scouting_Report'],
]) research[id] = {
  disposition: 'excluded', targets: [],
  reason: 'This scouting report rerolls Kirac Atlas missions; it does not modify a craftable item. Its pinned referenced Kirac/mission operations belong to the retained PoE1 system.',
  refs: [`https://poe2db.tw/us/${slug}`],
};
research['Metadata/Items/Currency/CurrencyIdentification'] = {
  disposition: 'excluded', targets: [], reason: 'Scroll of Wisdom identifies an item but does not change its crafting state or modifiers; it is an inspection utility rather than a Workshop craft.', refs: ['https://pathofmuffins.com/currency?cat=Currency'],
};
research['Metadata/Items/Currency/StrongboxKey'] = {
  disposition: 'excluded', targets: [], reason: 'Cryptic Key is an access key for opening a Strongbox a second time; the target is a container, not a craftable item base.', refs: ['https://poe2db.tw/Cryptic_Key'],
};
for (const [id, slug] of [
  ['Metadata/Items/Currency/CurrencyKiwiFeather', 'jade-kiwi-feather'],
  ['Metadata/Items/Currency/CurrencyPeacockFeather', 'stygian-peacock-feather'],
  ['Metadata/Items/Currency/CurrencyRhoaFeather', 'albino-rhoa-feather'],
  ['Metadata/Items/Currency/CurrencyToucanFeather', 'rainbow-toucan-feather'],
  ['Metadata/Items/Currency/CurrencyVultureFeather', 'golden-vulture-feather'],
]) research[id] = {
  disposition: 'quarantined', targets: [],
  reason: 'The pinned record gives this specific Avian feather a player-facing name and currency class but no effect or properties.description. Current PoE2 client-derived pages likewise give no crafting purpose. Keep identity visible and do not infer a craft from the shared feather theme.',
  refs: [`https://pathofmuffins.com/items/${slug}`],
};
for (const [id, slug, reason] of [
  ['Metadata/Items/Currency/CurrencySealMapHigh', 'Master_Cartographers_Seal', 'Atlas completion state, not a map item craft'],
  ['Metadata/Items/Currency/CurrencySealMapLow', 'Apprentice_Cartographers_Seal', 'Atlas completion state, not a map item craft'],
  ['Metadata/Items/Currency/CurrencySealMapMid', 'Journeyman_Cartographers_Seal', 'Atlas completion state, not a map item craft'],
  ['Metadata/Items/Currency/CurrencyAddGemExperience', 'Facetors_Lens', 'PoE2DB marks this retained gem-experience currency Not in game'],
]) if (!research[id]) research[id] = { disposition: 'excluded', targets: [], reason, refs: [`https://poe2db.tw/us/${slug}`] };
for (const input of runeforging.currencyInputs) {
  const recipeOutputs = runeforging.recipes.filter(recipe => recipe.inputs.some(item => item.id === input.id)).map(recipe => recipe.output);
  research[input.id] = {
    disposition: 'candidate',
    targets: [...new Set(recipeOutputs.map(output => ({ 'body armour': 'armour', shield: 'armour', weapon: 'weapon', jewellery: 'jewellery' })[output.class] ?? 'equipment'))],
    reason: `${input.evidence} This item is a Runeforging input/cost, not a direct random-modifier orb; exact linked recipe examples and output classes are in data-sources/poe2/items/runeforging-recipes.json.`,
    refs: [runeforging.sourceUrl],
  };
}
const targets = (id, base, description) => {
  const s = `${id} ${base.name} ${description}`.toLowerCase();
  const out = [];
  if (/skill gem|gem quality|gem socket|support gem|active gem/.test(s)) out.push('gem');
  if (/waystone|map item|map quality/.test(s)) out.push('waystone');
  if (/jewellery|jewelry/.test(s)) out.push('jewellery');
  if (/jewel/.test(s)) out.push('jewel');
  if (/flask/.test(s)) out.push('flask');
  if (/wand|staff|sceptre|martial weapon/.test(s)) out.push('weapon');
  if (/weapon|quiver/.test(s)) out.push('weapon');
  if (/armour|armor|shield|helmet|body armour|boots|gloves/.test(s)) out.push('armour');
  if (/ring|amulet|belt|jewellery|jewelry/.test(s)) out.push('jewellery');
  if (/equipment|item|modifier|affix|rare item/.test(s) && !out.length) out.push('equipment');
  return [...new Set(out)];
};
const entries = active.sort(([a], [b]) => a.localeCompare(b, 'en')).map(([id, base]) => {
  const cat = catalogById.get(id);
  const description = norm(base.properties?.description);
  const className = base.item_class ?? null;
  let disposition = 'quarantined';
  let reason = `Pinned record ${id} is named “${base.name}” and has item class ${className}; no properties.description is supplied to verify a current crafting target or behavior.`;
  const researchEntry = research[id];
  if (cat) { disposition = 'catalogued'; reason = researchEntry?.reason ?? 'Present in the pinned Workshop catalog; source identity and display name are preserved.'; }
  else if (researchEntry) { disposition = researchEntry.disposition; reason = researchEntry.reason; }
  else if (base.release_state !== 'released') { disposition = 'excluded'; reason = `Pinned source release_state is ${base.release_state ?? 'missing'}.`; }
  else if (/\/RandomFossilOutcome\d+$/.test(id)) { disposition = 'excluded'; reason = `Internal numbered outcome record ${id.split('/').at(-1)} has no player-facing display name or effect description in pinned RePoE; this is a random-result table identity, not a usable currency item.`; }
  else if (!base.name || /^\[DNT\]/i.test(base.name)) { disposition = 'excluded'; reason = `Pinned display name “${base.name ?? '(missing)'}” marks this as an unnamed or [DNT] record; no player-facing currency identity is supplied.`; }
  else if ((base.tags ?? []).some(tag => ['currency_shard', 'breachstone_splinter', 'legion_splinter'].includes(tag)) || /splinter|shard|fragment/i.test(base.name)) { disposition = 'excluded'; reason = `Pinned identity “${base.name}” is a shard/splinter/fragment (tags: ${(base.tags ?? []).join(', ')}); no direct item-target effect is defined, so it is an ingredient/progression piece rather than a Workshop craft.`; }
  else if (!['StackableCurrency', 'Omen'].includes(className)) { disposition = 'excluded'; reason = `Non-crafting inventory class ${className ?? 'unknown'}; not an item-modifying currency target.`; }
  else if (/item|equipment|weapon|armour|armor|jewel|gem|flask|waystone|map|socket|rarity|modifier|quality|corrupt|craft|essence|remove|add|reroll|recombin|affix|bench|abyss|resistance|forgemark/i.test(description)) {
    disposition = 'candidate'; reason = `Pinned source description is “${description}”. This describes an item interaction, but the local record alone does not establish current patch availability and complete legal targets.`;
  } else if (description) { disposition = 'excluded'; reason = `Pinned source description is “${description}”; it does not identify an item-modifying target or effect.`; }
  return { id, name: base.name, itemClass: className, releaseState: base.release_state ?? null,
    description, disposition, reason, targets: researchEntry?.targets ?? targets(id, base, description),
    sourceMetadata: { tags: base.tags ?? [], dropLevel: base.drop_level ?? null, stackSize: base.stack_size ?? null, dimensions: base.dimensions ?? null, visualIdentity: base.visual_identity ?? null },
    evidence: { dataset: basePath, revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511', fields: ['release_state', 'item_class', 'name', 'properties.description', 'tags', 'drop_level', 'stack_size', 'visual_identity'], sourceRecord: id },
    category: cat?.category ?? null, icon: cat?.icon ?? null, artReason: cat?.artReason ?? null, artLead: cat?.artLead ?? null,
    ...(researchEntry?.refs ? { externalEvidence: researchEntry.refs } : {}),
    ...(id === 'Metadata/Items/Currency/CurrencyIncursionDoubleCorruptGem' ? { externalEvidence: ['https://poe2db.tw/Corrupted'] } : {}) };
});
assert.equal(new Set(entries.map(x => x.id)).size, entries.length);
const outOfNamespaceClasses = new Set(['Currency', 'StackableCurrency', 'IncubatorStackable', 'PinnacleKeyStackable']);
const outsideRefs = new Map([
  ['Metadata/Items/AtlasExiles/AddModToRareCrusader', 'https://poe2db.tw/de/Crusaders_Exalted_Orb'],
  ['Metadata/Items/AtlasExiles/AddModToRareRedeemer', 'https://poe2db.tw/us/Redeemers_Exalted_Orb'],
  ['Metadata/Items/AtlasExiles/AddModToRareHunter', 'https://poe2db.tw/kr/Hunters_Exalted_Orb'],
  ['Metadata/Items/AtlasExiles/AddModToRareWarlord', 'https://poe2db.tw/kr/Warlords_Exalted_Orb'],
  ['Metadata/Items/AtlasExiles/ApplyInfluence', 'https://poe2db.tw/de/Awakeners_Orb'],
  ['Metadata/Items/MapFragments/CurrencyMavenKeyFragment', 'https://poe2db.tw/kr/Crescent_Splinter'],
]);
const outsideNamespace = Object.entries(bases).filter(([id, base]) => !id.startsWith('Metadata/Items/Currency/') && outOfNamespaceClasses.has(base.item_class)).map(([id, base]) => {
  const description = norm(base.properties?.description);
  const external = outsideRefs.get(id);
  let disposition = 'excluded';
  let reason = description ? `Pinned source description: “${description}”. Its item class is ${base.item_class}; the description indicates ${base.item_class === 'PinnacleKeyStackable' ? 'encounter access' : 'vendor/service/encounter currency'}, not item modification.` : `Pinned item class ${base.item_class} and name “${base.name}” identify a non-workshop currency/key; no item-modifying description is supplied.`;
  if (base.release_state !== 'released') reason = `Pinned source release_state is ${base.release_state ?? 'missing'}; not active in the pinned patch.`;
  if (outsideRefs.has(id)) reason = `Current PoE2DB item page explicitly reports Acquisition: Not in game for this retained legacy identity; source item effect does not make it an active PoE2 craft.`;
  return { id, name: base.name, itemClass: base.item_class, releaseState: base.release_state ?? null, description, disposition, reason,
    sourceMetadata: { tags: base.tags ?? [], dropLevel: base.drop_level ?? null, stackSize: base.stack_size ?? null, dimensions: base.dimensions ?? null, visualIdentity: base.visual_identity ?? null },
    evidence: { dataset: basePath, revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511', sourceRecord: id, fields: ['release_state', 'item_class', 'name', 'properties.description', 'tags'] },
    ...(external ? { externalEvidence: [external] } : {}) };
});
const relatedQuestSignets = Object.entries(bases).filter(([id, base]) => id.startsWith('Metadata/Items/QuestItems/Gallows/Endgame/Conquerors') && /Sevira's (?:First|Second|Third) Signet/.test(base.name ?? '')).map(([id, base]) => ({ id, name: base.name, itemClass: base.item_class, releaseState: base.release_state ?? null, description: norm(base.properties?.description), relation: 'quest-item duplicate of a PinnacleKeyStackable currency record; encounter access, not crafting' }));
const nameGroups = new Map();
for (const entry of entries) nameGroups.set(entry.name, [...(nameGroups.get(entry.name) ?? []), entry.id]);
const duplicateNames = [...nameGroups].filter(([, ids]) => ids.length > 1).map(([name, ids]) => ({ name, ids }));
const waystoneBases = Object.entries(bases).filter(([, base]) => base.item_class === 'Map').map(([id, base]) => ({ id, name: base.name, releaseState: base.release_state, itemClass: base.item_class, targetFamily: 'waystone', evidence: ['https://www.poe2wiki.net/wiki/Waystone'] }));
assert(waystoneBases.every(base => /^Waystone \(Tier \d+\)$/.test(base.name)));
const atlasUpgradeItems = Object.entries(bases).filter(([id, base]) => id.startsWith('Metadata/Items/AtlasUpgrades/') && base.item_class === 'AtlasUpgradeItem').map(([id, base]) => {
  const isVoidstone = /Voidstone$/.test(base.name ?? '');
  return { id, name: base.name, releaseState: base.release_state, itemClass: base.item_class,
    disposition: isVoidstone ? 'quarantined' : 'excluded',
    reason: isVoidstone
      ? 'Voidstone identity exists in the released AtlasUpgradeItem data, but current PoE2DB marks sampled Voidstones unavailable and no current player use was verified; unresolved conflict.'
      : 'Named Watchstone is an AtlasUpgradeItem, not a PoE2 Map-class item. Current PoE2 map items are tiered Waystones; no current Watchstone player use was verified.',
    evidence: isVoidstone
      ? ['https://poe2db.tw/us/Ceremonial_Voidstone', 'https://poe2db.tw/us/Decayed_Voidstone', 'https://www.poe2wiki.net/wiki/Waystone']
      : ['https://www.poe2wiki.net/wiki/Waystone'] };
});
const atlasReview = { waystoneBases, waystoneEvidence: ['https://www.poe2wiki.net/wiki/Waystone', 'https://pathofmuffins.com/items/orb-of-horizons'], atlasUpgradeItemCount: atlasUpgradeItems.length, legacyAtlasUpgradeItems: atlasUpgradeItems, voidstoneEvidence: ['https://poe2db.tw/us/Ceremonial_Voidstone', 'https://poe2db.tw/us/Decayed_Voidstone'], voidstoneCurrencyStatus: 'unresolved-conflict', note: 'Pinned Map class contains only Waystone Tiers 1–16. The separate pinned AtlasUpgradeItem class contains legacy Watchstones and four named Voidstones; current PoE2DB marks Ceremonial and Decayed Voidstone unavailable, while current Path of Muffins currency data still lists Sextant bases. No independently verified current player use for a Voidstone was found, so Voidstones and all Sextant/Compass effects remain quarantined.' };
const registry = { game: 'poe2', patch: '1.0.0-hotfix9', source: { path: basePath, revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511', version: '1.0.0.2.8', url: 'https://github.com/repoe-fork/poe2/tree/5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data' }, policy: 'Preserve distinct metadata IDs. RePoE release_state and an item description are discovery signals, not independent proof that an item is available in this PoE2 patch. Non-catalogued candidates are quarantined from runtime until patch identity and operation evidence are reviewed.', totals: Object.fromEntries(['catalogued','candidate','quarantined','excluded'].map(k => [k, entries.filter(x => x.disposition === k).length])), rawIdentityCount: entries.length, distinctDisplayNames: nameGroups.size, duplicateDisplayNameGroups: duplicateNames.length, duplicateNames, outsideNamespaceIdentityCount: outsideNamespace.length, outsideNamespaceDispositionCounts: Object.fromEntries([...new Set(outsideNamespace.map(x => x.disposition))].map(k => [k, outsideNamespace.filter(x => x.disposition === k).length])), outsideNamespace, relatedQuestSignets, atlasReview, runeforging: { source: runeforging.sourceUrl, dataPath: 'data-sources/poe2/items/runeforging-recipes.json', currencyInputCount: runeforging.currencyInputs.length, evidencedRecipeExamples: runeforging.recipes.length, scope: runeforging.scope, outputClasses: [...new Set(runeforging.recipes.map(recipe => recipe.output.class))].sort() }, entries };
const json = `${JSON.stringify(registry, null, 2)}\n`;
const md = `# PoE2 Workshop currency inventory\n\nGenerated from the pinned RePoE base item snapshot and Workshop catalog. Every raw Metadata/Items/Currency identity is represented; the raw release flag alone does not establish current PoE2 availability. The separately inventoried currency-like records outside that namespace are not included in its denominator.\n\n- Raw currency namespace identities: **${registry.rawIdentityCount}**\n- Distinct display names: **${registry.distinctDisplayNames}**\n- Duplicate display-name groups: **${registry.duplicateDisplayNameGroups}**; IDs remain separate in the registry\n- Catalogued identities: **${registry.totals.catalogued}**, including the preserved starting catalog\n- Item-modifying candidates awaiting patch/behavior evidence: **${registry.totals.candidate}**\n- Descriptionless/unresolved records awaiting identity research: **${registry.totals.quarantined}**\n- Excluded by source release state, inventory class, non-item effect, or current not-in-game evidence: **${registry.totals.excluded}**\n- Other namespace currency-like records: **${registry.outsideNamespaceIdentityCount}**; see individual disposition/evidence in the JSON\n- Catalog artwork: **${artworkFiles} files**, ${catalog.filter(x => !x.icon).length} missing-art mappings\n\n## Waystones and atlas records\n\nPinned item_class Map contains ${atlasReview.waystoneBases.length} identities: Waystone Tiers 1–16. No named map base item is present in this pool. The raw AtlasUpgradeItem pool contains ${atlasReview.atlasUpgradeItemCount} Watchstone/Voidstone identities; these are retained legacy records, not proof of currently usable PoE2 map targets. Current sources conflict on Sextant presence: PoE2DB marks some Voidstones and Sextants unavailable, while Path of Muffins current client-derived currency data still lists Sextant bases. No independent current PoE2 player-use evidence for Voidstones was found. All four Sextants plus Surveyor’s/Charged Compass remain quarantined with source URLs and exact raw IDs in the registry. Orb of Horizons is separately supported as a Waystone operation by PoE2-specific item data and Waystone item-base evidence.\n\n## Runeforging\n\nThe catalog includes ${runeforging.currencyInputs.length} evidence-backed Runeforging inputs: Verisium, Exceptional Verisium, four boss Crests, and five Starlit Ores. The checked-in [recipe evidence table](../data-sources/poe2/items/runeforging-recipes.json) records ${runeforging.recipes.length} linked examples. These outputs include ordinary equipment, Runeforged equipment made from unique inputs, and five named unique items; their base classes are recorded per output. This is an evidence sample, not an exhaustive recipe database. Mutated, Corrupted and Founders Verisium are omitted because the inspected Runeforging recipe source did not show them as inputs.\n\nOther individually researched records include Vaal Siphoner (delayed corrupted-jewellery effect), active Fate of the Vaal craft inputs (Architect’s Orb, Crystallised Corruption, Vaal Cultivation Orb and Orb of Extraction), non-crafting Liquid Verisium and Expedition currencies, unverified Coalesced Essence and Verisium variants, and the three signets (Pinnacle Keys, with QuestItems duplicates cross-referenced). The machine-readable [registry](POE2-WORKSHOP-INVENTORY.json) records exact pinned source identity and external URLs for each researched exception.\n\nThe new Forgemark art leads have no identified distribution grant: those entries stay offline with icon null and source page/image/hash retained. The currency artwork generator checks catalog and existing art digests with node scripts/poe2-crafting-art.mjs --check.\n`;
const outputs = [['docs/POE2-WORKSHOP-INVENTORY.json', json], ['docs/POE2-WORKSHOP-INVENTORY.md', md]];
for (const [path, content] of outputs) {
  const full = resolve(root, path);
  if (check) assert.equal(await readFile(full, 'utf8'), content, `${path} is stale; run node scripts/poe2-workshop-inventory.mjs`);
  else await writeFile(full, content);
}
console.log(JSON.stringify(registry.totals));
