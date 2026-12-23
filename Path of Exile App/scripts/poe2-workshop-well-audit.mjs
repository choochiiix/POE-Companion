import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eligibleAbyssMods } from '../crafting-engine/poe2/abyss.ts';
import { abyssRecords } from '../crafting-engine/poe2/abyss-mods.ts';
import { createEngine, createItem, eligibleMods, modifierFamily, modifierLevel,
  parseCatalog, withWorkshopTargets } from '../crafting-engine/poe2/engine.ts';
import { boneNames } from '../crafting-engine/poe2/abyss.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'docs/POE2-WORKSHOP-WELL-AUDIT.json');
const rawPath = 'data-sources/poe2/items/raw/mods.json';
const cleanText = s => s?.replace(/\[(?:[^\]|]*\|)?([^\]]+)\]/g, '$1') || null;
const normalizeRaw = ([id, mod]) => ({
  id, name: cleanText(mod.name), text: cleanText(mod.text), domain: mod.domain,
  affixType: mod.generation_type, groups: mod.groups, tags: mod.implicit_tags,
  requiredLevel: mod.required_level, spawnWeights: mod.spawn_weights, levelRange: null, tier: null,
  stats: mod.stats.map(({ id, min, max }) => ({ id, min, max })),
  sourceRecord: { id, type: mod.type, generationType: mod.generation_type, adds_tags: mod.adds_tags },
});
const targetClasses = id => id.includes('Weapon') ? new Set(['One Hand Sword','Two Hand Sword','One Hand Axe','Two Hand Axe','One Hand Mace','Two Hand Mace','Spear','Dagger','Claw','Flail','Warstaff','Bow','Crossbow','Wand','Staff','Sceptre','Talisman','TrapTool','Quiver'])
  : id.includes('Armour') ? new Set(['Body Armour','Helmet','Gloves','Boots','TowerShield','Targe','CrestShield','Buckler','Focus'])
  : id.includes('Jewellery') || id.endsWith('Breach') ? new Set(['Amulet','Ring','Belt'])
  : id.endsWith('Jewel') ? new Set(['Jewel']) : new Set(['Map']);

export function sourceMatches(mod, tags, breach = false) {
  if (!mod.text || !['prefix', 'suffix'].includes(mod.affixType)) return false;
  const weights = mod.spawnWeights;
  const first = weights.find(w => w.tag === 'default' || tags.includes(w.tag) || (breach && w.tag === 'breach_desecration'));
  return first?.weight === 1;
}

export async function generateReport() {
  const started = performance.now();
  const [catalogData, rawMods, targets] = await Promise.all([
    readFile(path.join(root, 'renderer/public/poe2/items/items.json'), 'utf8').then(JSON.parse),
    readFile(path.join(root, rawPath), 'utf8').then(JSON.parse),
    readFile(path.join(root, 'renderer/public/poe2/crafting/targets.json'), 'utf8').then(JSON.parse),
  ]);
  const catalog = withWorkshopTargets(parseCatalog(catalogData), targets);
  const expectedRecords = Object.entries(rawMods).filter(([, m]) => m.domain === 'desecrated').map(normalizeRaw);
  const errors = [];
  const rawHash = createHash('sha256').update(await readFile(path.join(root, rawPath))).digest('hex');
  if (expectedRecords.length !== 470) errors.push(`raw desecrated count ${expectedRecords.length}, expected pinned 470`);
  if (abyssRecords.length !== expectedRecords.length) errors.push('generated abyss domain count differs from raw source');
  const rawById = new Map(expectedRecords.map(m => [m.id, m]));
  for (const row of abyssRecords) {
    const expected = rawById.get(row.id);
    if (!expected || JSON.stringify(row) !== JSON.stringify(expected)) errors.push(`raw identity/metadata drift: ${row.id}`);
  }
  const bones = [...boneNames.keys()];
  if (bones.length !== 12) errors.push(`bone count ${bones.length}, expected 12`);
  const counts = [];
  const byBone = new Map();
  const byClass = new Map();
  const observedSourceIds = new Set();
  const negative = { invalidSide: 0, sourceVeto: 0, lichTagAsTarget: 0, wrongClass: 0, level: 0, groupConflict: 0 };
  for (const base of catalog.bases) {
    const relevant = bones.filter(id => [...targetClasses(id)].includes(base.itemClass));
    if (!relevant.length) continue;
    const engine = createEngine(catalog, base);
    const tags = base.tags;
    for (const boneId of relevant) {
      const low = boneId.endsWith('Low');
      const breach = boneId.endsWith('Breach');
      const transitionLevels = expectedRecords.filter(m => sourceMatches(m, tags, breach) && ['prefix','suffix'].includes(m.affixType))
        .map(m => modifierLevel(engine, m)).flatMap(level => [level - 1, level, level + 1]);
      const levels = [...new Set([Math.max(1, base.dropLevel ?? 1), 39, 40, 64, 65, 100, ...transitionLevels])]
        .filter(x => x >= (base.dropLevel ?? 1) && x <= 100).sort((a,b) => a-b);
      for (const level of levels) {
        if (low && level > 64) continue;
        const item = createItem(base, level, 'rare');
        for (const side of ['prefix', 'suffix']) {
          const source = expectedRecords.filter(m => sourceMatches(m, tags, breach) &&
            m.affixType === side && modifierLevel(engine, m) <= level);
          const allOutput = eligibleAbyssMods(engine, item, side, boneId);
          const output = allOutput.filter(m => m.domain === 'desecrated');
          output.forEach(m => observedSourceIds.add(m.id));
          const expectedIds = source.map(m => m.id).sort();
          const actualIds = output.map(m => m.id).sort();
          if (JSON.stringify(expectedIds) !== JSON.stringify(actualIds))
            errors.push(`${base.id}/${boneId}/${level}/${side}: source candidates differ (${expectedIds.length} vs ${actualIds.length})`);
          const ordinary = eligibleMods(engine, item).map(x => x.mod).filter(m => m.affixType === side);
          let independentlyExpected = [...ordinary, ...source];
          if (boneId.endsWith('High')) {
            const highest = new Map();
            for (const mod of independentlyExpected) highest.set(modifierFamily(engine, mod),
              Math.max(highest.get(modifierFamily(engine, mod)) ?? 0, modifierLevel(engine, mod)));
            independentlyExpected = independentlyExpected.filter(m => modifierLevel(engine, m) >= 40 ||
              highest.get(modifierFamily(engine, m)) === modifierLevel(engine, m));
          }
          if (JSON.stringify(independentlyExpected.map(m => m.id).sort()) !== JSON.stringify(allOutput.map(m => m.id).sort()))
            errors.push(`${base.id}/${boneId}/${level}/${side}: full reveal pool differs (ordinary plus source)`);
          negative.invalidSide += output.filter(m => !['prefix','suffix'].includes(m.affixType)).length;
          negative.sourceVeto += output.filter(m => !sourceMatches(m, tags, breach)).length;
          negative.lichTagAsTarget += output.filter(m => m.tags.some(t => /^(amanamu|kurgal|ulam(an|an))_mod$/.test(t)) &&
            !m.spawnWeights.some(w => w.weight === 1 && (w.tag === 'default' || tags.includes(w.tag) || (breach && w.tag === 'breach_desecration')))).length;
          const natural = eligibleMods(engine, item).map(x => x.mod.id);
          if (output.some(m => natural.includes(m.id))) errors.push(`${base.id}: desecrated leaked into natural pool`);
          const row = byBone.get(boneId) ?? { cases: 0, candidates: 0, desecratedCandidates: 0, ordinaryCandidates: 0,
            levels: new Set(), classes: new Set() };
          row.cases++; row.candidates += allOutput.length; row.desecratedCandidates += output.length;
          row.levels.add(level); row.classes.add(base.itemClass);
          row.ordinaryCandidates += allOutput.filter(x => x.domain !== 'desecrated').length;
          byBone.set(boneId, row);
          const cls = byClass.get(base.itemClass) ?? { cases: 0, desecratedCandidates: 0 };
          cls.cases++; cls.desecratedCandidates += output.length;
          byClass.set(base.itemClass, cls);
          counts.push(1);
        }
      }
    }
  }
  const excludedRecords = expectedRecords.filter(m => !['prefix', 'suffix'].includes(m.affixType) || !m.text)
    .map(m => ({ id: m.id, side: m.affixType, reason: !m.text ? 'No display text in pinned source.' : 'Not an affix side.' }));
  const unsupportedSourceRecords = expectedRecords.filter(m => !observedSourceIds.has(m.id)).map(m => ({
    id: m.id,
    reason: !m.text ? 'Pinned source has no display text.' : !['prefix', 'suffix'].includes(m.affixType)
      ? `Pinned source side ${m.affixType} is not revealable.`
      : !m.spawnWeights.some(w => w.weight === 1)
        ? 'All pinned spawn weights are zero.'
        : 'No supported base, bone, side and item-level combination admits this source record.',
  }));
  const report = { schemaVersion: 1, source: { patch: catalog.patch, revision: catalogData.source.revision,
    rawSha256: rawHash, rawDesecrated: expectedRecords.length, targetBoneIds: bones.length },
    summary: { baseBoneLevelSideCases: counts.length, errors: errors.length,
      revealCandidates: [...byBone.values()].reduce((n, x) => n + x.candidates, 0),
      rawDesecratedCandidates: [...byBone.values()].reduce((n, x) => n + x.desecratedCandidates, 0),
      targetSupplementBases: targets.bases.length, targetSupplementMapBases: targets.bases.filter(b => b.itemClass === 'Map').length,
      negativeControls: negative },
    byBone: Object.fromEntries([...byBone].map(([id, x]) => [id, { ...x, levels: [...x.levels].sort((a,b)=>a-b), classes: [...x.classes].sort() }])),
    byClass: Object.fromEntries(byClass),
    unsupported: [
      { rule: 'Gnawed bones (all Low bone IDs)', itemLevel: '>64',
        reason: 'Abyss boneTarget rejects Low bones above item level 64.' },
    ],
    excludedSourceRecords: excludedRecords, unsupportedSourceRecords, errors,
    timingMs: Math.round((performance.now()-started)*100)/100 };
  return report;
}
export async function verifyReport() {
  const fresh = await generateReport();
  const old = JSON.parse(await readFile(output, 'utf8'));
  const comparable = x => JSON.stringify(x, (k,v) => k === 'timingMs' ? undefined : v);
  if (comparable(fresh) !== comparable(old)) throw new Error('Well audit report is stale; regenerate it.');
  if (fresh.summary.errors) throw new Error(fresh.errors.slice(0, 20).join('\n'));
  return fresh;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const report = await generateReport();
  if (check) { try { await verifyReport(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
  else await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`${check ? 'checked' : 'wrote'} ${report.summary.baseBoneLevelSideCases} cases; ${report.summary.revealCandidates} reveal candidates (${report.summary.rawDesecratedCandidates} special); ${report.summary.errors} errors (${report.timingMs} ms)`);
}
