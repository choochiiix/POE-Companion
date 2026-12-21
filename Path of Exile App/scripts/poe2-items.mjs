import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Reproducible offline item catalog import from the archived RePoE and PoB2 inputs.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = path.join(root, 'data-sources/poe2/items/raw');
const assetRoot = path.join(root, '.validation/poe2-pinned/poe2-5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data');
const publicRoot = path.join(root, 'renderer/public/poe2/items');
const patch = '1.0.0.2.8';
const sourceRevision = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511';
const pobRevision = '3d6df1a6600976d50131baa5698e606f31e51db5';
const rawHashes = {
  'base_items.json': '8116f0177c49cf6bf657fc416bdabb3bba43ee2e34efdacf546ef2e247012475',
  'uniques.json': '145b7fc17e0c4a9615a31a9a236ed00755f635d03cd4b5d75fe37c14b2ff21c2',
  'mods.json': 'f07c3b90cecd2167eb282117fc8cff62a1745b2150fbe8bb452c120c921a0ef3',
  'mods_by_base.json': 'fdcab0eed044f0ff343cf81a01c85debe1aec417af578ee88c5c79b85945725d',
  'item_classes.json': '6c7e99d0ea3888d9bb33a13d9ace5f98d5c06873aa71989544a7d1fda260e872',
  'flavour.json': 'bc3883ac42a6bca3cd378e13539b9ba6a772327929215daf95198c0ff44d2a8b',
  'tags.json': '3760ed3c9043633190452500891bb8df926e9563e8a9df0031bee43ce901ec4c',
  'tag_details.json': '063f0d33d9a3d1ed4e21c1cb966c49db87d6edacd4312f008c6bbafb3f0c1a66',
  'stat_translations/advanced_mod_stat_descriptions.json': 'b2ec436bf41c7ea451f54a2d92531640302a1daaf946a7078ec756e229b670bc',
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const json = async name => {
  const filename = `${name}.json`;
  const bytes = await readFile(path.join(raw, filename));
  if (hash(bytes) !== rawHashes[filename]) throw new Error(`Pinned item source digest mismatch: ${filename}`);
  return JSON.parse(bytes.toString('utf8'));
};
const [baseData, uniqueData, modsData, modPools, classData, flavorData, tagData] = await Promise.all([
  json('base_items'), json('uniques'), json('mods'), json('mods_by_base'), json('item_classes'), json('flavour'), json('tag_details'),
]);
const pobProvenance = JSON.parse(await readFile(path.join(root, 'data-sources/poe2/items/pob2-provenance.json'), 'utf8'));
if (pobProvenance.revision !== pobRevision || pobProvenance.version !== 'v0.26.0') {
  throw new Error('PoB2 unique source pin mismatch.');
}
const sceptreBaseSource = pobProvenance.files.find(entry =>
  entry.sourcePath === 'src/Data/Bases/sceptre.lua');
if (!sceptreBaseSource) throw new Error('Pinned PoB2 sceptre base source is missing from provenance.');
const sceptreBaseBytes = await readFile(path.join(raw, 'pob2', sceptreBaseSource.sourcePath));
if (hash(sceptreBaseBytes) !== sceptreBaseSource.sha256) {
  throw new Error(`PoB2 item source digest mismatch: ${sceptreBaseSource.sourcePath}`);
}
const sceptreSpiritById = new Map();
for (const match of sceptreBaseBytes.toString('utf8').matchAll(
  /itemBases\["([^"]+)"\]\s*=\s*\{([\s\S]*?)\n\}/g,
)) {
  const spirit = match[2].match(/\bspirit\s*=\s*(\d+)\s*,/);
  if (spirit) sceptreSpiritById.set(match[1], Number(spirit[1]));
}
const clean = value => typeof value === 'string'
  ? value.replace(/\{(?:tags|variant):[^}]+\}/gi, '').replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').trim()
  : '';
const intOrNull = value => value === null || value === undefined || value === ''
  ? null
  : Number.isFinite(Number(value)) ? Number(value) : null;
const diagnostics = [];
const missingArt = [];
const excludedBases = [];
const excludedUniques = [];
const artMemo = new Map();

await mkdir(path.join(publicRoot, 'art'), { recursive: true });
async function iconFor(record, recordId) {
  const dds = record?.visual_identity?.dds_file;
  if (typeof dds !== 'string' || !/^Art\/[\w/.-]+\.dds$/i.test(dds) || dds.includes('..')) {
    missingArt.push(recordId);
    return null;
  }
  const sourcePath = path.join(assetRoot, dds.replace(/\.dds$/i, '.webp'));
  try {
    const bytes = await readFile(sourcePath);
    const digest = hash(bytes);
    if (artMemo.has(digest)) return artMemo.get(digest);
    const filename = `${digest.slice(0, 24)}.webp`;
    await writeFile(path.join(publicRoot, 'art', filename), bytes);
    const url = `/poe2/items/art/${filename}`;
    artMemo.set(digest, url);
    return url;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    missingArt.push(recordId);
    return null;
  }
}

function classCategory(itemClass) {
  const entry = classData[itemClass];
  return clean(entry?.category) || entry?.category_id || itemClass || 'Other';
}
function categoryLabel(value) {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
}
function slotsFor(itemClass) {
  const normalized = itemClass.toLowerCase();
  if (normalized.includes('helmet') || normalized.includes('headgear')) return ['helmet'];
  if (normalized.includes('body armour')) return ['body-armour'];
  if (normalized.includes('glove')) return ['gloves'];
  if (normalized.includes('boot')) return ['boots'];
  if (normalized === 'belt') return ['belt'];
  if (normalized === 'amulet') return ['amulet'];
  if (normalized === 'ring') return ['ring-one', 'ring-two'];
  if (/shield|focus|targe|crest|buckler/.test(normalized)) return ['off-hand'];
  if (/one hand|dagger|claw|wand|sceptre|flail/.test(normalized)) return ['main-hand', 'off-hand'];
  if (/weapon|bow|crossbow|sceptre|wand|staff|sword|axe|mace|spear|flail|talisman|claw|dagger/.test(normalized)) return ['main-hand'];
  if (/quiver/.test(normalized)) return ['off-hand'];
  if (/jewel/.test(normalized)) return ['jewel'];
  return [];
}
function propertyStats(properties = {}) {
  const keys = ['armour', 'energy_shield', 'evasion', 'ward', 'block', 'movement_speed', 'attack_time', 'critical_strike_chance', 'physical_damage_min', 'physical_damage_max'];
  const stats = {};
  for (const key of keys) {
    const value = properties[key];
    if (Number.isFinite(value)) stats[key] = value;
    else if (value && Number.isFinite(value.min) && Number.isFinite(value.max) && value.min === value.max) stats[key] = value.min;
  }
  return stats;
}
function propertyLines(properties = {}) {
  const labels = { armour: 'Armour', energy_shield: 'Energy Shield', evasion: 'Evasion', ward: 'Ward', block: 'Block', movement_speed: 'Movement Speed', attack_time: 'Attack time (ms)', critical_strike_chance: 'Critical strike chance', physical_damage_min: 'Physical damage (min)', physical_damage_max: 'Physical damage (max)' };
  const keys = ['armour', 'energy_shield', 'evasion', 'ward', 'block', 'movement_speed', 'attack_time', 'critical_strike_chance', 'physical_damage_min', 'physical_damage_max'];
  return keys.flatMap(key => {
    const value = properties[key];
    if (value === null || value === undefined) return [];
    const shown = value && typeof value === 'object' && Number.isFinite(value.min) && Number.isFinite(value.max)
      ? value.min === value.max ? value.min : `${value.min}–${value.max}`
      : value;
    const formatted = key === 'movement_speed' && Number.isFinite(shown) ? `${(shown / 100).toFixed(0)}%` : shown;
    return [`${labels[key] ?? key}: ${formatted}`];
  });
}
function requirements(record) {
  const req = record?.requirements ?? {};
  return { level: intOrNull(req.level) ?? 0, strength: intOrNull(req.strength) ?? 0, dexterity: intOrNull(req.dexterity) ?? 0, intelligence: intOrNull(req.intelligence) ?? 0 };
}
function classPoolMap() {
  const map = new Map();
  for (const [itemClass, classes] of Object.entries(modPools)) {
    for (const pool of Object.values(classes ?? {})) {
      for (const baseId of pool.bases ?? []) map.set(baseId, pool);
    }
  }
  return map;
}
const poolByBase = classPoolMap();
const modLinksByBase = new Map();
const referencedModIds = new Set();
for (const [baseId, pool] of poolByBase) {
  const links = [];
  for (const affixType of ['prefix', 'suffix']) {
    for (const [family, tiers] of Object.entries(pool.mods?.[affixType] ?? {})) {
      for (const [id, requiredItemLevel] of Object.entries(tiers ?? {})) {
        links.push({ id, requiredItemLevel: intOrNull(requiredItemLevel), family, affixType });
        referencedModIds.add(id);
      }
    }
  }
  modLinksByBase.set(baseId, { links, pool });
}

function modLine(id, text, stats = [], source = 'RePoE') {
  return { id: String(id), text: clean(text) || String(id), stats: (stats ?? []).map(stat => ({ id: String(stat.id), min: intOrNull(stat.min), max: intOrNull(stat.max) })), source };
}
const minimumLevelByMod = new Map();
for (const info of modLinksByBase.values()) for (const link of info.links) {
  if (link.requiredItemLevel === null) continue;
  const existing = minimumLevelByMod.get(link.id);
  minimumLevelByMod.set(link.id, existing === undefined ? link.requiredItemLevel : Math.min(existing, link.requiredItemLevel));
}
const mods = Object.entries(modsData).filter(([id]) => referencedModIds.has(id)).map(([id, value]) => {
  const type = value.generation_type;
  const affixType = type === 'prefix' || type === 'suffix' ? type : type === 'implicit' ? 'implicit' : type === 'unique' ? 'unique' : type ? 'other' : 'unknown';
  return {
    id, name: value.name ?? null, text: clean(value.text) || null, domain: value.domain ?? null,
    affixType, family: value.type ?? (value.groups ?? [])[0] ?? id,
    groups: Array.isArray(value.groups) ? value.groups : [],
    tags: [...new Set([...(value.implicit_tags ?? []), ...(value.adds_tags ?? [])])],
    requiredLevel: intOrNull(value.required_level), spawnWeights: (value.spawn_weights ?? []).map(weight => ({ tag: weight.tag, weight: Number(weight.weight) || 0 })),
    generationWeights: (value.generation_weights ?? []).map(weight => ({ tag: weight.tag, weight: Number(weight.weight) || 0 })),
    levelRange: minimumLevelByMod.has(id) ? { min: minimumLevelByMod.get(id), max: null } : null, tier: null,
    stats: (value.stats ?? []).map(stat => ({ id: String(stat.id), min: intOrNull(stat.min), max: intOrNull(stat.max) })),
    sourceRecord: { id, name: value.name ?? null, type: value.type ?? null, generationType: type ?? null, adds_tags: value.adds_tags ?? [] },
  };
});
const modsById = new Map(mods.map(mod => [mod.id, mod]));
for (const modId of referencedModIds) if (!modsById.has(modId)) {
  diagnostics.push({ kind: 'unresolved-mod-reference', recordId: modId, message: 'An item pool references a modifier missing from mods.json.' });
}
const itemTags = new Map(Object.entries(tagData).map(([tag, value]) => [tag, clean(value?.name) || categoryLabel(tag)]));
const bases = [];
for (const [id, source] of Object.entries(baseData)) {
  if (source.release_state !== 'released') continue;
  const itemClass = source.item_class ?? 'Other';
  const allowedSlots = slotsFor(itemClass);
  if (!allowedSlots.length) {
    excludedBases.push({ id, itemClass, reason: 'not an equippable gear base' });
    continue;
  }
  const category = categoryLabel(classCategory(itemClass));
  const poolInfo = modLinksByBase.get(id);
  const sourceProperties = source.properties ?? {};
  const sourceStats = propertyStats(sourceProperties);
  const implicit = (source.implicits ?? []).map(modId => {
    const mod = modsData[modId];
    return { ...modLine(modId, mod?.text || mod?.name || modId, mod?.stats, 'RePoE implicit'),
      tags: mod?.implicit_tags ?? [] };
  });
  const icon = await iconFor(source, id);
  const tags = (source.tags ?? []).filter(tag => tag !== 'default');
  const name = clean(source.name) || id.split('/').at(-1);
  const item = {
    id, name, baseType: name, itemClass, category, rarity: 'Normal', family: id, baseId: id,
    variants: [], tags, level: requirements(source).level, dropLevel: intOrNull(source.drop_level), requirements: requirements(source),
    baseStats: sourceStats, skillsGranted: source.skills_granted ?? [],
    implicit, explicit: [], modifiers: implicit, properties: propertyLines(sourceProperties),
    modPool: (poolInfo?.links ?? []).map(link => link.id),
    modPoolLinks: (poolInfo?.links ?? []).map(link => ({ id: link.id, requiredItemLevel: link.requiredItemLevel ?? 0, family: link.family, affixType: link.affixType })),
    modPoolGroups: poolInfo ? [{ tags: tags.slice(), prefix: [], suffix: [], conditionalMods: poolInfo.pool.conditional_mods ?? null }] : [],
    allowedSlots, icon, flavorText: '', source: { dataset: 'RePoE base_items.json', recordId: id }, availability: 'released',
  };
  if (itemClass.toLowerCase().includes('sceptre')) {
    const spirit = sceptreSpiritById.get(id);
    if (spirit === undefined) throw new Error(`Released sceptre base has no pinned Spirit value: ${id}`);
    item.baseStats.spirit = spirit;
  }
  item.search = [name, itemClass, category, ...tags.map(tag => itemTags.get(tag) ?? tag), ...implicit.map(line => line.text)].join(' ').toLowerCase();
  bases.push(item);
}

function parsePobRecord(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const name = lines[0];
  const isMetadata = line => /^(?:Variant|League|Source|Limited to):\s*/i.test(line) || /^Has Alt Variant:/i.test(line);
  const baseLineIndex = lines.findIndex((line, index) => index > 0 && !isMetadata(line));
  if (baseLineIndex < 0) return null;
  const baseType = clean(lines[baseLineIndex].replace(/^\{variant:[\d, ]+\}\s*/i, ''));
  const detailLines = lines.slice(1).filter((_, index) => index + 1 !== baseLineIndex);
  const variants = new Map();
  const declarations = [];
  for (const line of detailLines) {
    const declaration = /^Variant:\s*(.+)$/i.exec(line);
    if (declaration) declarations.push(declaration[1]);
  }
  if (declarations.length) declarations.forEach((label, index) => variants.set(index + 1, { id: `variant-${index + 1}`, label, explicit: [], implicit: [] }));
  const shared = [];
  for (const original of detailLines) {
    if (/^Variant:\s*/i.test(original) || /^League:\s*/i.test(original) || /^Source:\s*/i.test(original) || /^Limited to:\s*/i.test(original) || /^Has Alt Variant:/i.test(original)) continue;
    const marker = /^\{variant:([\d, ]+)\}\s*/.exec(original);
    const line = marker ? original.slice(marker[0].length) : original;
    const normalized = clean(line);
    if (!normalized) continue;
    const variantIndexes = marker ? marker[1].split(',').map(value => Number(value.trim())).filter(Number.isInteger) : [];
    if (variantIndexes.length && variantIndexes.some(index => variants.has(index))) {
      for (const index of variantIndexes) {
        const variant = variants.get(index);
        if (variant) variant.explicit.push(modLine(`pob:${name}:${index}:${variant.explicit.length}`, normalized, [], 'PoB2 v0.26.0'));
      }
    } else shared.push(modLine(`pob:${name}:shared:${shared.length}`, normalized, [], 'PoB2 v0.26.0'));
  }
  const detailVariants = declarations.length ? [...variants.values()].map(variant => ({ ...variant, explicit: [...shared, ...variant.explicit] })) : [];
  return { name, baseType, detailVariants, explicit: detailVariants[0]?.explicit ?? shared };
}

const pobByName = new Map();
for (const entry of pobProvenance.files) {
  if (!entry.sourcePath.startsWith('src/Data/Uniques/') || !entry.sourcePath.endsWith('.lua') || entry.sourcePath.includes('/Special/')) continue;
  const bytes = await readFile(path.join(raw, 'pob2', entry.sourcePath));
  if (hash(bytes) !== entry.sha256) throw new Error(`PoB2 item source digest mismatch: ${entry.sourcePath}`);
  const text = bytes.toString('utf8');
  const blocks = [...text.matchAll(/\[\[([\s\S]*?)\]\]/g)].map(match => match[1]);
  for (const block of blocks) {
    const parsed = parsePobRecord(block);
    if (parsed) pobByName.set(parsed.name.toLowerCase(), parsed);
  }
}

const basesByNameClass = new Map();
for (const item of bases) basesByNameClass.set(`${item.name.toLowerCase()}\u0000${item.itemClass.toLowerCase()}`, item);
const uniques = [];
const uniqueKeys = new Set();
const matchedPobNames = new Set();
for (const [sourceId, source] of Object.entries(uniqueData)) {
  if (source.release_state && source.release_state !== 'released') continue;
  const itemClass = source.item_class ?? 'Other';
  const allowedSlots = slotsFor(itemClass);
  if (!allowedSlots.length) {
    excludedUniques.push({ id: sourceId, itemClass, reason: 'not an equippable unique item' });
    continue;
  }
  const name = clean(source.name) || sourceId.split('/').at(-1);
  const detail = pobByName.get(name.toLowerCase());
  if (detail) matchedPobNames.add(name.toLowerCase());
  const baseType = detail?.baseType || source.base_version || '';
  const matchingBase = basesByNameClass.get(`${baseType.toLowerCase()}\u0000${itemClass.toLowerCase()}`)
    ?? bases.find(candidate => candidate.name.toLowerCase() === baseType.toLowerCase());
  const id = `unique:${sourceId}`;
  if (uniqueKeys.has(id)) diagnostics.push({ kind: 'duplicate-unique', recordId: id, message: 'Duplicate unique source record.' });
  uniqueKeys.add(id);
  const variants = detail?.detailVariants ?? [];
  const item = {
    id, name, baseType: baseType || 'Base type unavailable', itemClass, category: categoryLabel(classCategory(itemClass)), rarity: 'Unique', family: sourceId,
    baseId: matchingBase?.id, variant: variants.length ? 'Current' : '', variantId: variants.at(-1)?.id,
    variants, tags: matchingBase?.tags ?? [], level: matchingBase?.level ?? 0, dropLevel: null,
    requirements: matchingBase?.requirements ?? { level: 0, strength: 0, dexterity: 0, intelligence: 0 },
    baseStats: matchingBase?.baseStats ?? {}, skillsGranted: matchingBase?.skillsGranted ?? [],
    implicit: matchingBase?.implicit ?? [],
    explicit: detail?.explicit ?? [], modifiers: [...(matchingBase?.implicit ?? []), ...(detail?.explicit ?? [])],
    properties: matchingBase?.properties ?? [], modPool: matchingBase?.modPool ?? [], modPoolLinks: matchingBase?.modPoolLinks ?? [], modPoolGroups: matchingBase?.modPoolGroups ?? [],
    allowedSlots, icon: await iconFor(source, sourceId), flavorText: clean(flavorData[source.visual_identity?.id] ?? '') || '',
    detailStatus: detail ? '' : 'The pinned PoB2 item descriptions did not contain a matching entry.',
    source: { dataset: 'RePoE uniques.json', recordId: sourceId, detailDataset: 'PoB2 v0.26.0 unique text', detailRecordId: detail?.name ?? '' },
  };
  item.search = [name, baseType, itemClass, item.category, ...item.tags, item.flavorText, ...item.explicit.map(line => line.text), ...variants.flatMap(variant => variant.explicit.map(line => line.text))].join(' ').toLowerCase();
  uniques.push(item);
  if (!detail) diagnostics.push({ kind: 'missing-unique-details', recordId: sourceId, message: 'No matching PoB2 description was found.' });
  if (!matchingBase) diagnostics.push({ kind: 'unmatched-unique-base', recordId: sourceId, message: `Could not match unique base type “${baseType}” to an equipable base.` });
}

const report = {
  artwork: { matched: bases.length + uniques.length - missingArt.length, missing: missingArt.length, missingIds: missingArt },
  uniqueDetails: { matched: uniques.filter(item => !item.detailStatus).length, missing: uniques.filter(item => item.detailStatus).length, unmatchedPobRecords: [...pobByName.keys()].filter(name => !matchedPobNames.has(name)).length },
  exclusions: { bases: excludedBases.length, uniques: excludedUniques.length },
  diagnostics,
  limitations: ['Modifiers and modifier pools are source definitions; the catalog does not display crafting probabilities.', 'Unique variant stat ranges are preserved as translated text; PoB2 text records do not supply numeric stat roll bounds.', 'Only released equippable bases and uniques are shown. Currency, gems, quest items, internal records, and other non-equipment classes remain in the pinned source snapshots and are listed as exclusions.'],
};
const catalog = {
  game: 'poe2', patch, gamePatch: '1.0.0 Hotfix 9',
  source: { id: 'repoe-fork/poe2', revision: sourceRevision, version: patch, uniqueDetailsId: 'PathOfBuildingCommunity/PathOfBuilding-PoE2', uniqueDetailsRevision: '3d6df1a6600976d50131baa5698e606f31e51db5', uniqueDetailsVersion: 'v0.26.0' },
  counts: { bases: bases.length, uniques: uniques.length, sourceBases: Object.keys(baseData).length, releasedSourceBases: Object.values(baseData).filter(value => value.release_state === 'released').length, excludedBases: excludedBases.length, sourceUniques: Object.keys(uniqueData).length, excludedUniques: excludedUniques.length, sourceMods: Object.keys(modsData).length, mods: mods.length, linkedMods: referencedModIds.size, baseModPoolLinks: bases.reduce((sum, item) => sum + item.modPoolLinks.length, 0) },
  bases, uniques, mods, report,
};
const catalogBytes = Buffer.from(`${JSON.stringify(catalog)}\n`);
await writeFile(path.join(publicRoot, 'items.json'), catalogBytes);
const emittedArt = new Set([...artMemo.values()].map(url => path.basename(url)));
for (const filename of await readdir(path.join(publicRoot, 'art'))) {
  if (!emittedArt.has(filename)) await unlink(path.join(publicRoot, 'art', filename));
}
const importReport = { ...catalog.counts, artwork: report.artwork, uniqueDetails: report.uniqueDetails, diagnostics: diagnostics.length, diagnosticRecords: diagnostics, exclusions: { bases: excludedBases, uniques: excludedUniques } };
await writeFile(path.join(root, 'data-sources/poe2/items/import-report.json'), `${JSON.stringify(importReport, null, 2)}\n`);
const inputPaths = ['base_items.json', 'uniques.json', 'mods.json', 'mods_by_base.json', 'item_classes.json', 'flavour.json', 'tags.json', 'tag_details.json', 'stat_translations/advanced_mod_stat_descriptions.json'];
const inputs = [];
for (const filename of inputPaths) {
  const bytes = await readFile(path.join(raw, filename));
  if (hash(bytes) !== rawHashes[filename]) throw new Error(`Pinned item source digest mismatch: ${filename}`);
  inputs.push({ path: `raw/${filename}`, sha256: hash(bytes) });
}
inputs.push({ path: 'pob2-provenance.json', sha256: hash(await readFile(path.join(root, 'data-sources/poe2/items/pob2-provenance.json'))) });
for (const entry of pobProvenance.files) inputs.push({ path: entry.path.slice('data-sources/poe2/items/'.length), sha256: entry.sha256 });
const repoProvenance = JSON.parse(await readFile(path.join(root, 'data-sources/poe2/provenance.json'), 'utf8'));
const repoSource = repoProvenance.sources.find(source => source.id === 'repoe-poe2-data');
if (repoSource?.revision !== sourceRevision || repoSource?.gameVersion !== patch) {
  throw new Error('RePoE item source pin mismatch.');
}
const artDigest = hash([...artMemo.entries()].map(([digest, url]) => `${url}:${digest}`).sort().join('\n'));
const reportBytes = Buffer.from(`${JSON.stringify(importReport, null, 2)}\n`);
const provenance = {
  generator: { path: 'scripts/poe2-items.mjs', version: 1 },
  game: 'poe2', gamePatch: '1.0.0 Hotfix 9', dataVersion: patch,
  retrievedOn: repoSource?.retrievedOn ?? '2026-12-12',
  sources: [
    { id: 'repoe-fork/poe2', revision: sourceRevision, version: patch, archiveSha256: '978838924c7281c3f21a6f06c5241f044d55de7f0bf6e0db346ec12c7e988788', retrievedOn: repoSource?.retrievedOn ?? '2026-12-12', license: 'RePoE tooling is MIT-licensed; exported game data and artwork remain subject to GGG ownership and terms. Attribution: Grinding Gear Games and RePoE.', notes: 'The pinned export identifies its own data version as 1.0.0.2.8; it does not explicitly identify Hotfix 9. Exact Hotfix 9 data alignment is not claimed.' },
    { id: 'PathOfBuildingCommunity/PathOfBuilding-PoE2', revision: pobProvenance.revision, version: pobProvenance.version, retrievedOn: pobProvenance.retrievedOn, license: 'See the archived PoB2 LICENSE.md and third-party notices. PoB2 unique descriptions supplement item text only and do not license game artwork.' },
  ],
  inputs,
  normalization: ['Only released, equippable base and unique records are emitted; all excluded source records are retained by stable ID in import-report.json.', 'Modifier-pool tier minimums come from mods_by_base and are stored per base under modPoolLinks.requiredItemLevel; mods.json.required_level is preserved separately as a character level.', 'Implicit and unique modifier wording is cleaned from RePoE markup; PoB2 unique variants preserve variant labels and text without fabricated stat ranges.', 'Artwork paths resolve against the hash-verified staged RePoE archive; emitted WebP files are content-addressed.'],
  outputs: [
    { path: 'renderer/public/poe2/items/items.json', bytes: catalogBytes.length, sha256: hash(catalogBytes) },
    { path: 'renderer/public/poe2/items/art/', fileCount: artMemo.size, digest: artDigest },
    { path: 'data-sources/poe2/items/import-report.json', bytes: reportBytes.length, sha256: hash(reportBytes) },
  ],
};
await writeFile(path.join(root, 'data-sources/poe2/items/import-report.json'), reportBytes);
await writeFile(path.join(root, 'data-sources/poe2/items/provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`);
console.log(JSON.stringify({ ...catalog.counts, artwork: report.artwork, uniqueDetails: report.uniqueDetails, diagnostics: diagnostics.length }));
