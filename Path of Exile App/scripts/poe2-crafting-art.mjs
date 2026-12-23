import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const check = process.argv.includes('--check');
const revision = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511';
const version = '1.0.0.2.8';
const expectedBasesHash = '8116f0177c49cf6bf657fc416bdabb3bba43ee2e34efdacf546ef2e247012475';
const stagedRoot = join(root, '.validation', 'poe2-pinned', `poe2-${revision}`);
const basesPath = join(root, 'data-sources/poe2/items/raw/base_items.json');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const basesBytes = await readFile(basesPath);
assert.equal(sha256(basesBytes), expectedBasesHash, 'Pinned RePoE base item snapshot changed.');
assert.equal((await readFile(join(stagedRoot, 'version.txt'), 'utf8')).trim(), version,
  'Stage the pinned RePoE archive with `pwsh -File scripts/poe2-stage.ps1` first.');
const bases = JSON.parse(basesBytes);
const runeforgingPath = 'data-sources/poe2/items/runeforging-recipes.json';
const runeforgingBytes = await readFile(join(root, runeforgingPath));
const runeforging = JSON.parse(runeforgingBytes);
assert.equal(runeforging.sourceSnapshot.sha256, expectedBasesHash, 'Runeforging evidence points at a different base snapshot.');
const runeforgingInputs = new Map(runeforging.currencyInputs.map(input => [input.id, input]));
assert.equal(runeforgingInputs.size, runeforging.currencyInputs.length, 'Duplicate Runeforging currency identity.');
for (const input of runeforging.currencyInputs) {
  assert.equal(bases[input.id]?.release_state, 'released', `Runeforging input is not in the pinned released snapshot: ${input.id}`);
  assert.equal(bases[input.id]?.name, input.name, `Runeforging input name does not match pinned record: ${input.id}`);
}
for (const recipe of runeforging.recipes) for (const input of recipe.inputs) {
  if (input.id?.startsWith('Metadata/Items/Currency/')) {
    assert.ok(runeforgingInputs.has(input.id), `Recipe uses uncatalogued Runeforging currency: ${input.id}`);
    assert.equal(runeforgingInputs.get(input.id).name, input.name, `Recipe currency name mismatch: ${input.id}`);
  }
}
const runeforgingTargets = new Map();
for (const recipe of runeforging.recipes) {
  const target = ({ 'body armour': 'armour', shield: 'armour', weapon: 'weapon', jewellery: 'jewellery' })[recipe.output.class];
  for (const input of recipe.inputs) if (input.id?.startsWith('Metadata/Items/Currency/')) {
    const values = runeforgingTargets.get(input.id) ?? new Set();
    if (target) values.add(target);
    runeforgingTargets.set(input.id, values);
  }
}

const legacy = new Map([
  ['CurrencyUpgradeToMagic', 'transmutation'],
  ['CurrencyAddModToMagic', 'augmentation'],
  ['CurrencyUpgradeMagicToRare', 'regal'],
  ['CurrencyUpgradeToRare', 'alchemy'],
  ['CurrencyAddEquipmentSocket', 'artificer'],
  ['CurrencyAddModToRare', 'exalted'],
  ['CurrencyRerollRare', 'chaos'],
  ['CurrencyRemoveMod', 'annulment'],
  ['CurrencyModValues', 'divine'],
]);
// These two released bases have no WebP in the pinned archive. Their exact
// matching images and metadata IDs were checked against PoE2DB and vendored.
const supplements = new Map([
  ['ConquerorsReforgeArmourLow', { filename: 'ScarletHide.webp', sha256: '65a0734ed12e636d5ed094838523d4a0ff87bee68c03a13000df0d382c2439c2', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/ScarletHide.webp' }],
  ['ConquerorsReforgeArmour', { filename: 'RefinedScarletHide.webp', sha256: '34482c787ab3ff4c3d5d058465cf5b97a8d12ad06e95c6dadf04d7091470c01c', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/RefinedScarletHide.webp' }],
  ['ConquerorsReforgeArmourHigh', { filename: 'PerfectScarletHide.webp', sha256: '8fce03c31f11c6d556e97e6ef05602a67ec268c0590385b6a4e4ec19b294e84e', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/PerfectScarletHide.webp' }],
  ['ConquerorsReforgeArmourModTier', { filename: 'CrimsonLeather.webp', sha256: '9b6be8fbe51b8bc00baa114bc4bebb9fe8ebbe5957d3d03009ec704f9f3d0089', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/CrimsonLeather.webp' }],
  ['ConquerorsReforgeEzomyte', { filename: 'EzomyteBossBloodVial.webp', sha256: 'b6fbcfa418101d961f8130d56caedc80b67d8c084708dc0008d10e11df89e4c7', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/EzomyteBossBloodVial.webp' }],
  ['ConquerorsReforgeJewel', { filename: 'RawBloodstone.webp', sha256: '7276d9abf00af4db29160a2bbc04cd232cd445c23702805a13d55b137d1c0920', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/RawBloodstone.webp' }],
  ['ConquerorsReforgeJewelleryLow', { filename: 'VermilionGold.webp', sha256: '86de9fbed34e6c6afa94955c3d1c853ffdb9d408fa149852c13709000a346bd5', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/VermilionGold.webp' }],
  ['ConquerorsReforgeJewellery', { filename: 'RefinedVermilionGold.webp', sha256: '919ed747a2ec1c5b9470f51c844cb0079845b2434b33cdfe e085591f86c83af4'.replaceAll(' ', ''), page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/RefinedVermilionGold.webp' }],
  ['ConquerorsReforgeJewelleryHigh', { filename: 'PerfectVermilionGold.webp', sha256: '97bbd3b2004d3a352a98bed62289a3684a24da9a12348622720a7a31b134e82f', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/PerfectVermilionGold.webp' }],
  ['ConquerorsReforgeJewelleryModTier', { filename: 'CrimsonSilver.webp', sha256: 'c11393e0f7236adc36f03af65df80bd7c743fd8cc511f5e97005669f0cf94a9d', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/CrimsonSilver.webp' }],
  ['ConquerorsReforgeKarui', { filename: 'KaruiBossBloodVial.webp', sha256: '00d491c1471b4525e2b15a63dec8ab07164779b68e121fb4744a26f2c6eb8bb1', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/KaruiBossBloodVial.webp' }],
  ['ConquerorsReforgeMaraketh', { filename: 'MarakethBossBloodVial.webp', sha256: '8c5e9992f750f7651917c3bf1808f5339b5ac2b78c91d6a3453a374f18e445e3', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/MarakethBossBloodVial.webp' }],
  ['ConquerorsReforgeVampireJewellery', { filename: 'VampireBossBloodVial1.webp', sha256: '707be9861f6ec77f66d4669ad5eeafc7a2d206c1591a6dd3759f965058649670', page: 'https://poe2db.tw/Forgemarks', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/VampireBossBloodVial1.webp' }],
  ['ConquerorsReforgeWeaponLow', {
    filename: 'CrimsonIron.webp', sha256: '51a8359bbcfd7129b9927b5e882914a70c964be1a2e1a1230ae0f1884cf4a815',
    page: 'https://poe2db.tw/Crimson_Iron', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/CrimsonIron.webp',
  }],
  ['ConquerorsReforgeWeapon', {
    filename: 'RefinedCrimsonIron.webp', sha256: '0bf4ecad2798baccc864afb3cc3a3ce1ff323c965781fe6d97e74305eaee90ef',
    page: 'https://poe2db.tw/Sanguine_Iron', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/RefinedCrimsonIron.webp',
  }],
  ['ConquerorsReforgeWeaponHigh', {
    filename: 'PerfectCrimsonIron.webp', sha256: '713e94d9958f88de0fd23a419258f18ff5fb6b0f496409abd6b35dd068f2735c',
    page: 'https://poe2db.tw/Sovereign_Iron', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/PerfectCrimsonIron.webp',
  }],
  ['ConquerorsReforgeWeaponModTier', {
    filename: 'CrimsonCopper.webp', sha256: '6f3d48288df89167ae3e11e5b6d572b5f72e914f988efeaa4377abfb884b5223',
    page: 'https://poe2db.tw/Crimson_Copper', image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/ConquerorsofWraeclast/CrimsonCopper.webp',
  }],
  ['CurrencyJewelleryQualityMinion', {
    filename: 'necrotic.webp',
    sha256: '76af18f798cc4a25d9c61785466202827cca4ab63690632059d2afd3da391b7f',
    page: 'https://poe2db.tw/us/Necrotic_Catalyst',
    image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/Breach/BreachCatalystNecrotic.webp',
  }],
  ['CurrencyJewelQualityMinion', {
    filename: 'refined-necrotic.webp',
    sha256: '253028a40a9f30a15ce7361d2b8247e7807a0b79ab0988223bf05761587dd235',
    page: 'https://poe2db.tw/us/Refined_Necrotic_Catalyst',
    image: 'https://cdn.poe2db.tw/image/Art/2DItems/Currency/Breach/JewelCatalystNecrotic.webp',
  }],
]);
// Explicit families avoid the numerous legacy and internal entries also marked released.
const core = /^(?:Currency(?:UpgradeToMagic|AddModToMagic|UpgradeMagicToRare|AddModToRare|RerollRare)(?:[23])?|CurrencyUpgradeToRare|CurrencyUpgradeRandomly|CurrencyRemoveMod|CurrencyModValues|CurrencyAddEquipmentSocket|CurrencyAddSkillGemSocket[345]|CurrencyCorrupt|CurrencyDuplicate|CurrencyFractureRare|CurrencyHinekorasLock)$/;
const quality = /^(?:CurrencyWeaponQuality|CurrencyMagicQuality|CurrencyArmourQuality|CurrencyFlaskQuality|CurrencyGemQuality|CurrencyJewelleryQuality(?:Life|Mana|Defences|Physical|Fire|Cold|Lightning|Chaos|Attack|Caster|Speed|Attribute|Minion)|CurrencyJewelQuality(?:Life|Mana|Defences|Physical|Fire|Cold|Lightning|Chaos|Attack|Caster|Speed|Attribute|Minion))$/;
const clean = value => typeof value === 'string'
  ? value.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\r/g, '').trim()
  : '';
function categoryFor(id, base) {
  const key = id.split('/').at(-1);
  if (runeforgingInputs.has(id)) return 'Runeforging';
  if (id.startsWith('Metadata/Items/Currency/') && core.test(key)) return 'Orbs';
  if (id.startsWith('Metadata/Items/Currency/') && /^CurrencyIncursion(?:DoubleCorrupt(?:Gem)?|ModifySoulCore|ExtractAllSocketablesCurrency|CorruptTablet|MutateUnique|MutateCorruptionEnchant(?:Armour|Jewel|Jewellery|Weapon)|VaalIncubator)$/.test(key)) return 'Special crafting';
  if (id.startsWith('Metadata/Items/Currency/') && /^CurrencyIncursion(?:WeaponOrArmourQualityHigh|MartialWeaponQuality|CasterWeaponQuality|JewelleryQuality)$/.test(key)) return 'Quality';
  if (id.startsWith('Metadata/Items/Currency/') && /^CurrencyVerisiumAlloy(?:[1-9]|1[0-3])$/.test(key)) return 'Alloys';
  if (id.startsWith('Metadata/Items/Currency/') && /^CurrencyArcaneFlux(?:Fire|Cold|Lightning|Chaos)$/.test(key)) return 'Fluxes';
  if (id.startsWith('Metadata/Items/Currency/') && /^(?:CurrencyUpgradeInherentTo20|CurrencySetKalguuranSkillGemLevel(?:[1-9]|1\d|20))$/.test(key)) return 'Skill gem';
  if (id.startsWith('Metadata/Items/Currency/') && /^(?:DistilledEmotion|EndgameDistilledEmotion)(?:TimeLost)?(?:[1-9]|10)$/.test(key)) return 'Distilled emotions';
  if (id.startsWith('Metadata/Items/Currency/') && /^ConquerorsReforge(?:Weapon|Armour|Jewellery|Jewel|Karui|Ezomyte|Maraketh|VampireJewellery)(?:Low|High|ModTier)?$/.test(key)) return 'Forgemarks';
  if (id.startsWith('Metadata/Items/Currency/') && quality.test(key)) {
    return /Catalyst/i.test(base.name) ? 'Catalysts' : 'Quality';
  }
  if (id.startsWith('Metadata/Items/Currency/') && /^Currency(?:Lesser|Greater|Perfect|Corrupted)?Essence|^CurrencyCorruptedEssence/.test(key)
      && /Essence/i.test(base.name)) return 'Essences';
  if (id.startsWith('Metadata/Items/Currency/') && base.item_class === 'Omen'
      && /^OmenOn(?:Chaos|Alchemy|Regal|Exalt|Annul|Vaal|Divine|Chance|PerfectEssence|Abyss)|^OmenRecombination$|^OmenOn(?:ExaltConsumeQuality)$/.test(key)) return 'Omens';
  if (id.startsWith('Metadata/Items/Currency/') && /^AbyssalBenchTicket(?:Weapon|Armour|Jewellery|Jewel|Waystone|Breach)(?:Low|High)?$/.test(key)) return 'Abyssal materials';
  return null;
}
function targetFamilies(id, description) {
  const key = id.split('/').at(-1);
  if (runeforgingInputs.has(id) && !key.includes('OreUnique')) return ['equipment'];
  const recipeTargets = runeforgingTargets.get(id);
  if (recipeTargets?.size) return [...recipeTargets].sort();
  if (runeforgingInputs.has(id)) return ['equipment'];
  const text = `${key} ${description}`.toLowerCase();
  if (/mutatecorruptionenchantarmour|weaponorarmourqualityhigh/.test(key.toLowerCase())) return ['armour'];
  if (/mutatecorruptionenchantjewel/.test(key.toLowerCase())) return ['jewel'];
  if (/mutatecorruptionenchantjewellery|jewelleryquality/.test(key.toLowerCase())) return ['jewellery'];
  if (/mutatecorruptionenchantweapon|martialweaponquality|casterweaponquality/.test(key.toLowerCase())) return ['weapon', 'quiver'];
  if (/incursiondoublecorruptgem|setkalguuranskillgemlevel/.test(key.toLowerCase())) return ['gem'];
  if (/incursioncorrupttablet/.test(key.toLowerCase())) return ['tablet'];
  if (/incursionmodifysoulcore/.test(key.toLowerCase())) return ['soul-core'];
  if (/chaosmap/.test(key.toLowerCase())) return ['waystone'];
  if (/addskillgemsocket|gemquality|skill gem/.test(text)) return ['gem'];
  if (/waystone/.test(text)) return ['waystone'];
  if (/wand|staff|sceptre|martial weapon/.test(text)) return ['weapon'];
  if (/jewellery|jewelry/.test(text)) return ['jewellery'];
  if (/jewel/.test(text)) return ['jewel'];
  if (/flask|charm/.test(text)) return ['flask'];
  if (/weapon|quiver/.test(text)) return ['weapon', 'quiver'];
  if (/armour|armor/.test(text)) return ['armour'];
  if (/amulet|ring|belt|jewellery|jewelry/.test(text)) return ['jewellery'];
  if (/arcane|alloy|revorger|forgemark|conquerorsreforge/.test(text)) {
    if (/conquerorsreforgeweapon/.test(text)) return ['weapon', 'quiver'];
    return ['equipment'];
  }
  if (/corruptgem|skillgem/.test(text)) return ['gem'];
  if (/extractallsocketables/.test(text)) return ['equipment'];
  if (/modify|unpredictably|modifier|item|equipment/.test(text)) return ['equipment'];
  return [];
}

const sourceDirectory = join(root, 'data-sources/poe2/crafting/raw/currency');
const outputDirectory = join(root, 'renderer/public/poe2/crafting/currency');
const catalogPath = 'renderer/public/poe2/currency/catalog.json';
await mkdir(sourceDirectory, { recursive: true });
await mkdir(outputDirectory, { recursive: true });
await mkdir(dirname(join(root, catalogPath)), { recursive: true });
const inputFiles = [{ path: '../items/raw/base_items.json', sha256: expectedBasesHash },
  { path: '../items/runeforging-recipes.json', sha256: sha256(runeforgingBytes) }];
const outputFiles = [catalogPath];
const assets = [];
const currencies = [];
const written = new Set();
const unresolved = [];

for (const [id, base] of Object.entries(bases).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
  if (base.release_state !== 'released') continue;
  const category = categoryFor(id, base);
  if (!category) continue;
  const runeforgingInput = runeforgingInputs.get(id);
  const description = clean(base.properties?.description)
    || (runeforgingInput ? `${runeforgingInput.evidence} See the checked-in Runeforging recipe evidence table.` : '')
    || (id.endsWith('/OmenRecombination') ? 'Recombination omen. Source description unavailable.' : '');
  assert.ok(description, `Missing description for ${id}`);
  const ddsPath = base.visual_identity?.dds_file;
  assert.equal(typeof ddsPath, 'string', `Missing art path for ${id}`);
  assert.match(ddsPath, runeforgingInput
    ? /^Art\/2DItems\/(?:Currency|Crafting\/Verisium)\/[\w /.-]+\.dds$/i
    : /^Art\/2DItems\/Currency\/[\w /.-]+\.dds$/i);
  assert.ok(!ddsPath.includes('..'), `Unsafe art path: ${ddsPath}`);
  const archivePath = join(stagedRoot, 'data', ddsPath.replace(/\.dds$/i, '.webp'));
  let bytes;
  const supplement = supplements.get(id.split('/').at(-1));
  if (supplement && !['necrotic.webp', 'refined-necrotic.webp'].includes(supplement.filename)) {
    unresolved.push({ id, reason: 'No redistribution permission found for this GGG game asset; catalog entry retained without local art.', ddsPath,
      sourcePage: supplement.page, sourceImage: supplement.image, sourceSha256: supplement.sha256 });
    currencies.push({ id, name: base.name, description, icon: null, category,
      targetFamilies: targetFamilies(id, description), availability: 'catalogued-missing-art',
      artReason: 'No distribution license identified for the original game artwork.',
      artLead: { page: supplement.page, image: supplement.image, sha256: supplement.sha256 },
      source: { dataset: 'pinned RePoE base_items.json', recordId: id } });
    continue;
  }
  try {
    if (supplement) {
      bytes = await readFile(join(sourceDirectory, supplement.filename));
      assert.equal(sha256(bytes), supplement.sha256, `Supplement digest mismatch: ${id}`);
    } else {
      bytes = await readFile(archivePath);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
      unresolved.push({ id, reason: 'Pinned archive has no matching WebP', ddsPath });
    currencies.push({ id, name: base.name, description, icon: null, category,
      targetFamilies: targetFamilies(id, description), availability: 'quarantined-no-art', source: { dataset: 'pinned RePoE base_items.json', recordId: id } });
    continue;
  }
  const digest = sha256(bytes);
  const filename = supplement?.filename ?? `${legacy.get(id.split('/').at(-1)) ?? digest.slice(0, 24)}.webp`;
  if (!written.has(filename)) {
    for (const path of [join(sourceDirectory, filename), join(outputDirectory, filename)]) {
      if (check) assert.deepEqual(await readFile(path), bytes, `Artwork drift: ${path}`);
      else await writeFile(path, bytes);
    }
    inputFiles.push({ path: `raw/currency/${filename}`, sha256: digest });
    outputFiles.push(`renderer/public/poe2/crafting/currency/${filename}`);
    written.add(filename);
  }
  assets.push({ id, name: base.name, ddsPath, output: filename, sha256: digest,
    ...(supplement ? { sourcePage: supplement.page, sourceImage: supplement.image } : {}) });
  currencies.push({ id, name: base.name, description, icon: `/poe2/crafting/currency/${filename}`, category,
    targetFamilies: targetFamilies(id, description), availability: id.endsWith('/OmenRecombination') ? 'conflicted-reference' : 'catalogued',
    ...(id.endsWith('/OmenRecombination') ? { availabilityReason: 'Pinned description is missing; current activity and Omen behavior conflict across community references.' } : {}),
    source: { dataset: 'pinned RePoE base_items.json', recordId: id },
    ...(supplement ? { artSource: { page: supplement.page, image: supplement.image, sha256: digest } } : {}) });
}
assert.equal(new Set(currencies.map(entry => entry.id)).size, currencies.length);
const catalogText = `${JSON.stringify({ currencies }, null, 2)}\n`;
if (check) assert.equal(await readFile(join(root, catalogPath), 'utf8'), catalogText, 'Currency catalog drift.');
else await writeFile(join(root, catalogPath), catalogText);
const sourceRegister = JSON.parse(await readFile(join(root, 'data-sources/poe2/provenance.json'), 'utf8'));
const provenance = {
  game: 'poe2',
  patch: sourceRegister.patch,
  snapshotVersion: sourceRegister.snapshotVersion,
  sourceId: 'repoe-fork/poe2',
  revision,
  sourceVersion: version,
  sourceUrl: `https://github.com/repoe-fork/poe2/tree/${revision}/data`,
  retrievedOn: '2026-12-12',
  license: 'Game data and art © Grinding Gear Games. The RePoE tool license does not transfer rights to game assets.',
  generator: { path: 'scripts/poe2-crafting-art.mjs', version: 2 },
  inputs: inputFiles,
  outputs: outputFiles,
  normalization: [
    'Select released records from explicit verified PoE2 crafting families in the pinned base_items.json; do not treat the raw release flag as proof of active gameplay.',
    'Resolve visual_identity.dds_file to the matching archive WebP, copy its bytes unchanged, and deduplicate identical art.',
    'For the two Necrotic Catalyst variants absent from the archive, use hash-pinned PoE2DB images matched by metadata ID and art path; retain but do not redistribute other supplemental leads without a clear rights grant.',
    'Preserve distinct currency metadata IDs, source names, descriptions, target-family hints, and per-asset source provenance.',
    'Preserve semantic filenames for existing currency icons. Record unavailable original-art leads with their page, image URL, digest, and explicit missing-art status. Strip source markup from descriptions.',
  ],
  unresolved,
  sourceLicenseNote: sourceRegister.license,
  assets,
};
const provenanceText = `${JSON.stringify(provenance, null, 2)}\n`;
const provenancePath = join(root, 'data-sources/poe2/crafting/provenance.json');
if (check) assert.equal(await readFile(provenancePath, 'utf8'), provenanceText, 'Currency provenance drift.');
else await writeFile(provenancePath, provenanceText);
console.log(JSON.stringify({ currencies: currencies.length, artFiles: written.size, unresolved: unresolved.length,
  categories: Object.fromEntries([...new Set(currencies.map(entry => entry.category))].map(category =>
    [category, currencies.filter(entry => entry.category === category).length])) }, null, 2));
