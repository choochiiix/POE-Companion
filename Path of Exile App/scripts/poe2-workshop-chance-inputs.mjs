// Retrieved 2026-12-22. Patch 1.0 table at https://brandon-van-zyl.github.io/poe2-crafting-guide/uniques/chancing/
// The guide labels this as its price-ranked top 80 chanceable uniques, not an
// exhaustive set. Names are kept here as the auditable source-to-local join keys.
export const guideTargets = [
  'Headhunter', 'The Vertex', 'The Fallen Formation', 'Astramentis', 'Prism Guardian',
  'Irongrasp', 'The Hammer of Faith', 'Blackflame', 'Defiance of Destiny', 'Alpha\'s Howl',
  'Original Sin', 'Chernobog\'s Pillar', 'The Bringer of Rain', 'Kaom\'s Heart', 'Greymake',
  'Leopold\'s Applause', 'Sunsplinter', 'The Searing Touch', 'Crown of Eyes',
  'Zerphi\'s Serape', 'Doomfletch', 'Candlemaker', 'Mjölner', 'Ryslatha\'s Coil',
  'Fireflower', 'Coward\'s Legacy', 'Blackbraid', 'Essentia Sanguis', 'Rathpith Globe',
  'Maligaro\'s Virtuosity', 'Cornathaum', 'Goldrim', 'The Lethal Draw', 'Thrillsteel',
  'Hyrri\'s Ire', 'Trampletoe', 'Treefingers', 'Cloak of Flame', 'Bones of Ullr',
  'Andvarius', 'Dream Fragments', 'Atziri\'s Acuity', 'Elevore', 'Redblade Banner',
  'The Coming Calamity', 'Quill Rain', 'Serpent\'s Egg', 'Snakepit', 'Crown of the Victor',
  'Plaguefinger', 'Asphyxia\'s Wrath', 'Voltaxic Rift', 'Surefooted Sigil', 'Prized Pain',
  'Queen of the Forest', 'Thunderstep', 'Windscream', 'Silks of Veneration', 'Spire of Ire',
  'Saitha\'s Spear', 'Trenchtimbre', 'Pillar of the Caged God', 'Carnage Heart',
  'Shavronne\'s Satchel', 'Levinstone', 'Ghostwrithe', 'The Brass Dome',
  'Belly of the Beast', 'Snakebite', 'Sacrosanctum', 'Wake of Destruction', 'Aurseize',
  'Starkonja\'s Head', 'Hrimnor\'s Hymn', 'Tidebreaker', 'Bijouborne', 'Blackheart',
  'Ghostmarch', 'Darkray Vectors', 'Radiant Grief',
];

// Pinned uniques have no drop-restriction field. Check every member separately, including
// lower value items absent from the price-ranked guide. Runemastered outputs are bench-only.
export const focusIndex = 'https://ninthskygames.com/en/poe2/items/foci/base-types';
export const ancientsRule = 'https://www.poe2wiki.net/wiki/Omen_of_the_Ancients';
export const focusAcquisition = new Map([
  ['Deathrattle', 'https://exilenexus.com/poe2/uniques/deathrattle'],
  ['Threaded Light', 'https://www.poe2wiki.net/wiki/Threaded_Light'],
  ['Effigy of Cruelty', 'https://www.poe2wiki.net/wiki/Effigy_of_Cruelty'],
  ['Carrion Call', 'https://www.poe2wiki.net/wiki/Carrion_Call'],
  ["Serpent's Lesson", 'https://exilenexus.com/poe2/uniques/serpents-lesson'],
  ['The Eternal Spark', 'https://www.poe2wiki.net/wiki/The_Eternal_Spark'],
  ["Apep's Supremacy", 'https://www.poe2wiki.net/wiki/Apep%27s_Supremacy'],
  ['Rathpith Globe', 'https://www.poe2wiki.net/wiki/Rathpith_Globe'],
]);


const wiki = page => 'https://www.poe2wiki.net/wiki/' + page;
const guide = 'https://brandon-van-zyl.github.io/poe2-crafting-guide/uniques/chancing/';
export const directChance = new Map([
  ...guideTargets.map(name => [name, guide]),
  ...focusAcquisition,
  ['Bramblejack', wiki('Bramblejack')],
  ['The Blood Thorn', wiki('The_Blood_Thorn')],
  ['The Sentry', 'https://exilenexus.com/poe2/uniques/the-sentry'],
  ['Matsya', wiki('Matsya')],
  ["Nazir's Judgement", wiki('Nazir%27s_Judgement')],
  ["Ako's Answer", 'https://metabot.gg/en/path-of-exile-2/uniques/akos-answer'],
  ["Ming's Heart", wiki('Ming%27s_Heart')],
  ['Perandus Seal', wiki('Perandus_Seal')],
  ["Ventor's Gamble", wiki('Ventor%27s_Gamble')],
  ['Polcirkeln', wiki('Polcirkeln')],
  ['Whisper of the Brotherhood', wiki('Whisper_of_the_Brotherhood')],
  ['Heartbound Loop', wiki('Heartbound_Loop')],
  ['Evergrasping Ring', wiki('Evergrasping_Ring')],
  ['Venopuncture', 'https://exilenexus.com/poe2/uniques/venopuncture'],
  ['Icefang Orbit', wiki('Icefang_Orbit')],
  ['The Burrower', 'https://metabot.gg/en/path-of-exile-2/uniques/the-burrower'],
  ['Call of the Brotherhood', wiki('Call_of_the_Brotherhood')],
  ["Widow's Reign", wiki('Widow%27s_Reign')],
  ['The Sunken Vessel', 'https://exilenexus.com/poe2/uniques/the-sunken-vessel'],
  ['Waistgate', wiki('Waistgate')],
  ['Revered Resin', 'https://rankedboost.com/path-of-exile-2/uniques/revered-resin/'],
  ['Bonemeld', 'https://exilenexus.com/poe2/uniques/bonemeld'],
  ['Eye of Chayula', wiki('Eye_of_Chayula')],
  ['Beacon of Azis', wiki('Beacon_of_Azis')],
]);

// Reject a whole base if one of its possible outcomes remains unresolved. Exclusions
// are item-specific checks against the patch, never inferred from a missing guide row.
export const restrictedChance = new Map([
  ["Zerphi's Genesis", ['Trialmaster', wiki('Zerphi%27s_Genesis')]],
  ['Darkness Enthroned', ['Vessel of Kulemak', wiki('Darkness_Enthroned')]],
  ['Choir of the Storm', ['Xesht', wiki('Choir_of_the_Storm')]],
  ["Xoph's Blood", ['Xesht', wiki('Xoph%27s_Blood')]],
  ['Strugglescream', ['Simulacrum', wiki('Strugglescream')]],
  ['Veilpiercer', ['The Raven Trickster', 'https://poe2db.tw/us/The_Raven_Trickster']],
  ['Perfidy', ['Simulacrum', wiki('Perfidy')]],
  ['Temporalis', ['Zarokh with The Last Flame', wiki('Temporalis')]],
  ['Collapsing Horizon', ['Simulacrum', wiki('Collapsing_Horizon')]],
  ['Duality', ['Runeforging with Warding Starlit Ore', wiki('Duality')]],
]);

// Additional pinned records with no linked base in the old text dataset are still
// relevant to eligibility. Never issue a singleton when a sibling is unresolved.
export const unlinkedChanceBases = new Map([
  ['Ornate Belt', ['Siegebreaker']],
  ['Stellar Amulet', ['Fellflight', "Hinekora's Will"]],
]);
export function reviewChanceGroup(rows, isComplete) {
  const eligible = rows.filter(row => directChance.has(row.name));
  const unresolved = rows.filter(row => !directChance.has(row.name) && !restrictedChance.has(row.name));
  for (const name of unlinkedChanceBases.get(rows[0]?.baseType) ?? []) {
    if (!rows.some(u => u.name === name)) unresolved.push({ name });
  }
  const incomplete = eligible.filter(row => !isComplete(row));
  return {
    eligible, unresolved, incomplete,
    complete: !!eligible.length && !unresolved.length && !incomplete.length,
  };
}
