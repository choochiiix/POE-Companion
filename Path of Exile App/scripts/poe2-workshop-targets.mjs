import { readFile, mkdir } from 'node:fs/promises';
import { emitWorkshopAsset as emit } from './poe2-workshop-output.mjs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = path.join(root, 'data-sources/poe2/items/raw');
const stage = path.join(root, '.validation/poe2-pinned/poe2-5fd57bd592f1d08a9768e3283aa14ba7fbc71511/data');
const publicArt = path.join(root, 'renderer/public/poe2/crafting/target-art');
const read = async name => JSON.parse(await readFile(path.join(raw, name), 'utf8'));
const [bases, pools, mods, classes] = await Promise.all([
  read('base_items.json'), read('mods_by_base.json'), read('mods.json'), read('item_classes.json'),
]);
const skillCatalog = JSON.parse(await readFile(path.join(root, 'renderer/public/poe2/skills/data.json'), 'utf8'));
const poolByBase = new Map();
for (const byClass of Object.values(pools)) for (const pool of Object.values(byClass ?? {})) {
  for (const id of pool.bases ?? []) poolByBase.set(id, pool);
}
const classCategory = itemClass => classes[itemClass]?.category_id ?? itemClass;
const targets = [];
const artMemo = new Map();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const iconFor = async source => {
  const dds = source?.visual_identity?.dds_file;
  if (typeof dds !== 'string' || !/^Art\/[\w/.-]+\.dds$/i.test(dds) || dds.includes('..')) return null;
  try {
    const bytes = await readFile(path.join(stage, dds.replace(/\.dds$/i, '.webp')));
    const digest = hash(bytes);
    if (artMemo.has(digest)) return artMemo.get(digest);
    await mkdir(publicArt, { recursive: true });
    const filename = `${digest.slice(0, 24)}.webp`;
    await emit(path.join(publicArt, filename), bytes);
    const url = `/poe2/crafting/target-art/${filename}`;
    artMemo.set(digest, url);
    return url;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
};
for (const [id, source] of Object.entries(bases)) {
  const itemClass = source.item_class ?? '';
  const kind = itemClass === 'LifeFlask' || itemClass === 'ManaFlask' ? 'flask'
    : itemClass === 'UtilityFlask' ? 'charm'
      : itemClass === 'Map' ? 'waystone'
        : itemClass === 'TowerAugmentation' ? 'tablet'
          : itemClass === 'Relic' ? 'relic'
            : itemClass === 'ExpeditionLogbook' || itemClass === 'Expedition2Logbooks' ? 'logbook' : null;
  if (!kind || source.release_state !== 'released') continue;
  const pool = poolByBase.get(id);
  const modPoolLinks = [];
  // Logbook encounter modifiers have a dedicated generation domain and are not
  // ordinary item affixes. Keep these bases addressable without exposing the
  // unrelated area suffix rows found beside them in the pinned pool export.
  for (const affixType of kind === 'logbook' ? [] : ['prefix', 'suffix']) {
    for (const [family, tiers] of Object.entries(pool?.mods?.[affixType] ?? {})) {
      for (const [modId, level] of Object.entries(tiers ?? {})) {
        modPoolLinks.push({ id: modId, requiredItemLevel: Number(level) || 0, family, affixType });
      }
    }
  }
  const req = source.requirements ?? {};
  const implicit = (source.implicits ?? []).map(modId => ({
    id: modId, text: mods[modId]?.text ?? mods[modId]?.name ?? modId,
    tags: mods[modId]?.implicit_tags ?? [], stats: mods[modId]?.stats ?? [],
  }));
  targets.push({
    id, name: source.name ?? id.split('/').at(-1), baseType: source.name ?? id.split('/').at(-1),
    itemClass, category: classCategory(itemClass), rarity: 'Normal', tags: source.tags ?? [],
    level: req.level ?? 0, dropLevel: source.drop_level ?? null,
    requirements: { level: req.level ?? 0, strength: req.strength ?? 0, dexterity: req.dexterity ?? 0, intelligence: req.intelligence ?? 0 },
    allowedSlots: [], baseStats: {}, implicit, explicit: [], modPool: modPoolLinks.map(x => x.id),
    modPoolLinks, icon: await iconFor(source), source: { dataset: 'RePoE base_items.json', recordId: id, kind },
  });
}
for (const gem of skillCatalog.gems ?? []) {
  const sourceGemBase = bases[gem.id];
  const standaloneItem = gem.id.startsWith('Metadata/Items/Gems/') && !gem.id.includes('Ascendancy');
  const socketableSkillGem = standaloneItem &&
    ['Active Skill Gem', 'Meta Skill Gem'].includes(sourceGemBase?.item_class ?? '');
  if (gem.kind !== 'active' || gem.selectable !== true || gem.releaseState !== 'released' ||
      !socketableSkillGem) continue;
  if (gem.id === 'Metadata/Items/Gems/SkillGemRefutation') continue;
  targets.push({
    id: gem.id, name: gem.name, baseType: gem.name, itemClass: sourceGemBase.item_class, category: 'Skill Gem',
    rarity: 'Normal', tags: (sourceGemBase.tags ?? []).filter(tag => tag !== 'default'), level: gem.craftingLevel ?? gem.dropLevel ?? 1,
    dropLevel: gem.dropLevel ?? null,
    requirements: { level: gem.craftingLevel ?? gem.dropLevel ?? 1, strength: 0, dexterity: 0, intelligence: 0 },
    allowedSlots: [], baseStats: {}, implicit: [], explicit: [], modPool: [], modPoolLinks: [],
    icon: gem.icon ?? null, source: { dataset: 'RePoE skill_gems.json', recordId: gem.id, kind: 'gem', grantIds: gem.grantIds ?? [] },
  });
}
const referencedModIds = new Set(targets.flatMap(base => base.modPool));
const report = {
  patch: '1.0.0.2.8', sourceRevision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511',
  counts: { bases: targets.length, modReferences: referencedModIds.size, missingModReferences: [...referencedModIds].filter(id => !mods[id]).length, artwork: targets.filter(x => x.icon).length, flasks: targets.filter(x => x.source.kind === 'flask').length, charms: targets.filter(x => x.source.kind === 'charm').length, waystones: targets.filter(x => x.source.kind === 'waystone').length, tablets: targets.filter(x => x.source.kind === 'tablet').length, relics: targets.filter(x => x.source.kind === 'relic').length, logbooks: targets.filter(x => x.source.kind === 'logbook').length, gems: targets.filter(x => x.source.kind === 'gem').length },
  kalguuranFluxTargets: targets.filter(x => x.source.kind === 'gem' && x.tags.includes('runeforged')).map(x => x.id),
  missingArtwork: targets.filter(x => !x.icon).map(x => x.id),
  exclusions: [{
    id: 'Metadata/Items/Gems/SkillGemRefutation', kind: 'gem', name: 'Refutation',
    reason: 'The 1.0 notes remove this Kalguuran gem from acquisition despite its released data flag.',
    source: 'https://pathofexile2.com/community/post/683',
    corroboration: 'https://poe2k.com/db/patch-notes/1.0/skills',
  }, { kind: 'gem', reason: 'Only standalone released active/meta gem item bases under Metadata/Items/Gems/ are included; support gems, ascendancy variants, and granted/internal skill bases are excluded.' }],
};
const output = path.join(root, 'renderer/public/poe2/crafting/targets.json');
await mkdir(path.dirname(output), { recursive: true });
const serialized = `${JSON.stringify({ ...report, bases: targets }, null, 2)}\n`;
await emit(output, serialized);
const sourceHashes = {};
for (const name of ['base_items.json', 'mods_by_base.json', 'mods.json', 'item_classes.json']) {
  sourceHashes[`data-sources/poe2/items/raw/${name}`] = hash(await readFile(path.join(raw, name)));
}
const gemOutput = await readFile(path.join(root, 'renderer/public/poe2/skills/data.json'));
sourceHashes['renderer/public/poe2/skills/data.json'] = hash(gemOutput);
const artifact = Buffer.from(serialized);
await emit(path.join(path.dirname(output), 'targets.provenance.json'), `${JSON.stringify({
  ...report, artworkSha256: Object.fromEntries([...artMemo].map(([sha, url]) => [url, sha])), generatedBy: 'scripts/poe2-workshop-targets.mjs', output: 'targets.json', outputSha256: hash(artifact), sourceHashes,
  license: 'Data derived from RePoE PoE2 export; attribution and upstream license recorded in data-sources/poe2/provenance.json.',
}, null, 2)}\n`);
console.log(JSON.stringify(report.counts));
