import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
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
  if (id.startsWith('Metadata/Items/Currency/') && core.test(key)) return 'Orbs';
  if (id.startsWith('Metadata/Items/Currency/') && quality.test(key)) {
    return /Catalyst/i.test(base.name) ? 'Catalysts' : 'Quality';
  }
  if (id.startsWith('Metadata/Items/Currency/') && /^Currency(?:Lesser|Greater|Perfect|Corrupted)?Essence|^CurrencyCorruptedEssence/.test(key)
      && /Essence/i.test(base.name)) return 'Essences';
  if (id.startsWith('Metadata/Items/Currency/') && base.item_class === 'Omen'
      && /^OmenOn(?:Chaos|Alchemy|Regal|Exalt|Annul|Vaal|Divine|Chance|PerfectEssence|Abyss)|^OmenRecombination$/.test(key)) return 'Omens';
  if (id.startsWith('Metadata/Items/Currency/') && /^AbyssalBenchTicket(?:Weapon|Armour|Jewellery|Jewel|Waystone|Breach)(?:Low|High)?$/.test(key)) return 'Abyssal materials';
  return null;
}

const sourceDirectory = join(root, 'data-sources/poe2/crafting/raw/currency');
const outputDirectory = join(root, 'renderer/public/poe2/crafting/currency');
const catalogPath = 'renderer/public/poe2/currency/catalog.json';
await mkdir(sourceDirectory, { recursive: true });
await mkdir(outputDirectory, { recursive: true });
await mkdir(dirname(join(root, catalogPath)), { recursive: true });
const inputFiles = [{ path: '../items/raw/base_items.json', sha256: expectedBasesHash }];
const outputFiles = [catalogPath];
const assets = [];
const currencies = [];
const written = new Set();
const unresolved = [];

for (const [id, base] of Object.entries(bases).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
  if (base.release_state !== 'released') continue;
  const category = categoryFor(id, base);
  if (!category) continue;
  const description = clean(base.properties?.description) || (id.endsWith('/OmenRecombination') ? 'Recombination omen. Source description unavailable.' : '');
  assert.ok(description, `Missing description for ${id}`);
  const ddsPath = base.visual_identity?.dds_file;
  assert.equal(typeof ddsPath, 'string', `Missing art path for ${id}`);
  assert.match(ddsPath, /^Art\/2DItems\/Currency\/[\w /.-]+\.dds$/i);
  assert.ok(!ddsPath.includes('..'), `Unsafe art path: ${ddsPath}`);
  const archivePath = join(stagedRoot, 'data', ddsPath.replace(/\.dds$/i, '.webp'));
  let bytes;
  const supplement = supplements.get(id.split('/').at(-1));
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
    currencies.push({ id, name: base.name, description, icon: null, category });
    continue;
  }
  const digest = sha256(bytes);
  const filename = supplement?.filename ?? `${legacy.get(id.split('/').at(-1)) ?? digest.slice(0, 24)}.webp`;
  if (!written.has(filename)) {
    await writeFile(join(sourceDirectory, filename), bytes);
    await writeFile(join(outputDirectory, filename), bytes);
    inputFiles.push({ path: `raw/currency/${filename}`, sha256: digest });
    outputFiles.push(`renderer/public/poe2/crafting/currency/${filename}`);
    written.add(filename);
  }
  assets.push({ id, name: base.name, ddsPath, output: filename, sha256: digest,
    ...(supplement ? { sourcePage: supplement.page, sourceImage: supplement.image } : {}) });
  currencies.push({ id, name: base.name, description, icon: `/poe2/crafting/currency/${filename}`, category });
}
assert.equal(new Set(currencies.map(entry => entry.id)).size, currencies.length);
await writeFile(join(root, catalogPath), `${JSON.stringify({ currencies }, null, 2)}\n`);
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
    'Select released records in explicit PoE2 crafting families from the pinned base_items.json; the raw release flag also includes legacy and internal records.',
    'Resolve visual_identity.dds_file to the matching archive WebP, copy its bytes unchanged, and deduplicate identical art.',
    'For the two Necrotic Catalyst variants absent from the archive, use hash-pinned PoE2DB images matched by metadata ID and art path.',
    'Preserve semantic filenames for existing currency icons. Strip source markup from descriptions.',
  ],
  unresolved,
  sourceLicenseNote: sourceRegister.license,
  assets,
};
await writeFile(join(root, 'data-sources/poe2/crafting/provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`);
console.log(JSON.stringify({ currencies: currencies.length, artFiles: written.size, unresolved: unresolved.length,
  categories: Object.fromEntries([...new Set(currencies.map(entry => entry.category))].map(category =>
    [category, currencies.filter(entry => entry.category === category).length])) }, null, 2));
