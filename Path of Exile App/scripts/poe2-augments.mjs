import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { emitWorkshopAsset, emitWorkshopFile } from './poe2-workshop-output.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const {augmentCategoryMatches, nativeSockets, socketTargetClass} = await import('../crafting-engine/poe2/augments.ts');
const { aldurLegacyRuneId } = await import('../crafting-engine/poe2/augment-special.ts');
const revision = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511';
const source = resolve(root, '.validation/poe2-pinned/poe2-' + revision + '/data');
const raw = resolve(root, 'data-sources/poe2/augments');
const output = resolve(root, 'renderer/public/poe2/augments');
await mkdir(raw, {recursive: true});
await mkdir(output + '/art', {recursive: true});
const bytes = await readFile(resolve(raw, '../items/raw/augments.json'));

const bases = JSON.parse(await readFile(resolve(raw, '../items/raw/base_items.json'), 'utf8'));
const augments = JSON.parse(bytes);
const clean = str => str?.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
const entries = [];
const missing = [];
const assets = [];
const excluded = [];
for (const [id, augment] of Object.entries(augments)) {
  const base = bases[id];
  if (base?.release_state !== 'released') {
    excluded.push(id);
    continue;
  }
  const art = base.visual_identity?.dds_file?.replace(/\.dds$/i, '.webp');
  let icon = null;
  if (art && /^Art\/[\w\/.-]+\.webp$/.test(art) && !art.includes('..')) {
    try {
      const image = await readFile(resolve(source, art));
      const sha256 = createHash('sha256').update(image).digest('hex');
      const filename = sha256.slice(0, 24) + '.webp';
      await emitWorkshopAsset(resolve(output, 'art', filename), image);
      icon = '/poe2/augments/art/' + filename;
      assets.push({ id, dds: base.visual_identity.dds_file, icon, sha256 });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (!icon) missing.push(id);
  entries.push({
    id, name: base.name, icon, type: clean(augment.type_name), level: augment.required_level,
    limit: clean(augment.limit),
    ...(base.tags.includes('soul_core') && { coreTier: base.tags.includes('soul_core_vaal')
      ? 0 : Number(base.tags.find(t => /^soul_core_tier\d+$/.test(t)).replace('soul_core_tier', '')) }),
    targets: Object.entries(augment.categories).map(([category, data]) => ({
      category, effects: data.stat_text?.map(clean) ?? [], bonded: data.bonded_stat_text?.map(clean) ?? [],
    })),
  });
}
const report = { revision, version: '1.0.0.2.8', total: Object.keys(augments).length,
  included: entries.length, excluded, missing };
await emitWorkshopAsset(resolve(output, 'index.json'), JSON.stringify({report, entries}));
const supplementalArtEvidence = {
  'Art/2DItems/Currency/SoulCores/RareSoulCoreTotems.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreTotems.webp',sha256:'93015fd65fccedad6985007ee98b234159670e9cba7ac0a02489065046063ddd',bytes:4988},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreCurses.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreCurses.webp',sha256:'145982b7da3cf3927012f07fa477214161487fbb43b94efa1649d6a9a2f04080',bytes:5660},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreMarks.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreMarks.webp',sha256:'2cd9748fcc65d3d60d00ce7361a262aaf23cb7650bd1cb93bf5732efc03ce91e',bytes:5002},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreWarcries.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreWarcries.webp',sha256:'714007362f0b22ff0ef1a8bf506d6dfaf7118b4b403a7d2c4f56e73703ecd899',bytes:5240},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreHeralds.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreHeralds.webp',sha256:'f33217afe22df19adc572bec04c4ab09ab2bd97254730bd1d2b49c2f73ea01da',bytes:5716},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreStrikes.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreStrikes.webp',sha256:'ec90d81d107d8793fddae8841a11afcddc3ae9d67aaece4d86b4f125deec819f',bytes:5466},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreNovas.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreNovas.webp',sha256:'c97cbc820c442efb9f4735090208e47f62636d4315aed4c4df1fc623f0a71a8b',bytes:4250},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreSlams.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreSlams.webp',sha256:'750cc1881cf6c0970e2d7e0f9d3f25b06669b4bb0f76a80fffe72e8ad9cea09d',bytes:6276},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreGrenades.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreGrenades.webp',sha256:'4f3846891c95f0499cab64aaf7f4156fbaf5bba2918e6b8bddaf79a7a53d7c62',bytes:5980},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreHazards.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreHazards.webp',sha256:'17ca93169f20ef3d246d4b43630495af061ba1d4c7be0f5516b9e168f46d0620',bytes:5090},
  'Art/2DItems/Currency/SoulCores/RareSoulCorePlants.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCorePlants.webp',sha256:'e0e5a2ebd30b4d47dfdc98b6a1fcb29e3f5afbb8e840f63d8c8fb8efa7491b87',bytes:4962},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreWind.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreWind.webp',sha256:'464828e19b1733fa111c12a5ddfc2a91adce2e9f4acb23850694634960bde735',bytes:5936},
  'Art/2DItems/Currency/SoulCores/RareSoulCoreStorms.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreStorms.webp',sha256:'37cbff5fe900f14fdbd20adeed40d1fe15c963d8f5281df0dbc9a083fcce2c39',bytes:5364},
  'Art/2DItems/Currency/SoulCores/SoulCoreSpecialHelmet.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialHelmet.webp',sha256:'befd8fb72c7938afe6e732612cf15bc72d89828eab974157758f89470b5b6ef9',bytes:6702},
  'Art/2DItems/Currency/SoulCores/SoulCoreSpecialBodyArmour.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialBodyArmour.webp',sha256:'5272a23d8565d5c833246ceb9f34c06c429f888453c5cbcd41d80f46d8a55c20',bytes:6578},
  'Art/2DItems/Currency/SoulCores/SoulCoreSpecialGloves.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialGloves.webp',sha256:'0a15b73a835e4c4b32f8e904583ba92e4247e4abaf072b294e5d48c283882e22',bytes:6592},
  'Art/2DItems/Currency/SoulCores/SoulCoreSpecialBoots.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialBoots.webp',sha256:'b907bb70749f4739ae72102153d783d8ae4074df49a1268cbb5311ed0af85f8d',bytes:6616},
  'Art/2DItems/Currency/SoulCores/GreaterSoulCoreVision.dds': {url:'https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreVision.webp',sha256:'e2a36591a853be203102fd9bc4e47739f983503b6b9194f4ac2aaa95ba6b717e',bytes:4070},
};
const provenance = {
  source: `https://github.com/repoe-fork/poe2/tree/${revision}/data`, revision,
  exportVersion: '1.0.0.2.8',
  generator: { path: 'scripts/poe2-augments.mjs', version: 2 },
  outputs: [
    { path: 'data-sources/poe2/augments/target-matrix.json' },
    { path: 'renderer/public/poe2/augments/index.json' },
    { path: 'renderer/public/poe2/augments/art/', kind: 'directory' },
  ],
  inputs: [
    {path: 'renderer/public/poe2/items/items.json', sha256: createHash('sha256').update(await readFile(resolve(root, 'renderer/public/poe2/items/items.json'))).digest('hex')},
    {path: 'data-sources/poe2/items/raw/base_items.json', sha256: createHash('sha256').update(await readFile(resolve(raw, '../items/raw/base_items.json'))).digest('hex')},
    {path: 'data-sources/poe2/items/raw/augments.json', sha256: createHash('sha256').update(bytes).digest('hex')},
  ],
  artwork: 'Only exact visual_identity DDS-to-WebP matches from the pinned archive are included. No external art is redistributed without verified permission.',
  assets,
  unresolvedArt: missing.map((id) => {
    const name = bases[id]?.name ?? id;
    const slug = name.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s-]+/g, '_');
    const dds = bases[id]?.visual_identity?.dds_file ?? null;
    const remote = dds ? supplementalArtEvidence[dds] : undefined;
    return {id, name, dds: bases[id]?.visual_identity?.dds_file ?? null,
      identityPage: `https://poe2db.tw/us/${slug}`,
      ...(remote ? {sourceImage: remote.url, sourceStatus: 200, sourceSha256: remote.sha256, verifiedBytes: remote.bytes,
        retrieval: '2026-12-22'} : {}),
      rights: 'GGG redistribution permission not found; excluded from distribution',
      rightsReference: 'https://store.steampowered.com/eula/238960_eula_1'};
  }),
};
await emitWorkshopAsset(resolve(raw, 'provenance.json'), JSON.stringify(provenance, null, 2) + '\n');
const releasedBases = Object.entries(bases).filter(([, base]) => base?.release_state === 'released');
const targetCategories = [...new Set(entries.flatMap((entry) => entry.targets.map((target) => target.category)))].sort();
const items = JSON.parse(await readFile(resolve(root, 'renderer/public/poe2/items/items.json'), 'utf8'));
const targetMatrix = {
  revision,
  native: items.bases.filter(base => nativeSockets(base)).map(base => ({
    id: base.id,
    itemClass: base.itemClass,
    nativeSockets: nativeSockets(base),
    effectClass: socketTargetClass(base),
    categories: targetCategories.filter(category =>
      augmentCategoryMatches(category, socketTargetClass(base), base.tags)),
  })),
  categories: Object.fromEntries(targetCategories.map((category) => [category, {
      witnesses: releasedBases.filter(([, base]) => augmentCategoryMatches(category, base.item_class,
      base.tags ?? [])).map(([id, base]) => ({id, itemClass: base.item_class, tags: base.tags ?? []})),
    rejectedClasses: [...new Set(releasedBases.map(([, base]) => base.item_class))]
      .filter((itemClass) => !releasedBases.some(([, base]) => base.item_class === itemClass &&
        augmentCategoryMatches(category, itemClass, base.tags ?? []))).sort(),
  }]))
};
await emitWorkshopAsset(resolve(raw, 'target-matrix.json'), JSON.stringify(targetMatrix, null, 2) + '\n');
// 1.0 disallows returning a Legacy Rune to the Unique that produced it.
const uniques = JSON.parse(await readFile(resolve(raw, '../items/raw/uniques.json'), 'utf8'));
const sourceUniques = new Map();
for (const [key, unique] of Object.entries(uniques)) {
  const runeId = aldurLegacyRuneId(unique.name);
  if (!runeId) continue;
  const list = sourceUniques.get(runeId) ?? [];
  list.push('unique:' + key);
  sourceUniques.set(runeId, list);
}
const rules = entries.map((entry) => ({
  id: entry.id,
  name: entry.name,
  type: entry.type,
  ...(sourceUniques.has(entry.id) && { excludedUniqueIds: sourceUniques.get(entry.id) }),
  ...(entry.coreTier !== undefined && { coreTier: entry.coreTier }),
  targets: entry.targets,
  ...(entry.limit ? {limit: entry.limit} : {}),
  ...(entry.level ? {level: entry.level} : {}),
  icon: entry.icon,
}));
emitWorkshopFile(resolve(root, 'crafting-engine/poe2/augment-rules.ts'),
  `// Generated by scripts/poe2-augments.mjs from pinned RePoE ${revision}.\n` +
  `import type { AugmentRule } from './augments.ts';\n` +
  `export const AUGMENT_RULES: Readonly<Record<string, AugmentRule>> = ${JSON.stringify(Object.fromEntries(rules.map((rule) => [rule.id, rule])), null, 2)};\n`);
console.log(report);
