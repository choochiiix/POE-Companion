import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const rawDir = resolve(root, 'data-sources/poe2/items/raw');
const out = resolve(root, 'crafting-engine/poe2/augment-influence-rules.ts');
const witnessesOut = resolve(root, 'crafting-engine/poe2/augment-influence-witnesses.generated.json');
const check = process.argv.includes('--check');
const families = [
  { id: 'Metadata/Items/SoulCores/RuneWarpingTimeInfluence', tag: 'chronomancy', classes: ['Boots'], name: "Uhtred's Sidereus", category: 'Boots', sourceTarget: ['Boots'], target: 'Boots' },
  { id: 'Metadata/Items/SoulCores/RuneWarpingSoulInfluence', tag: 'soul', classes: ['Body Armour'], name: "Medved's Tending", category: 'Body Armour', sourceTarget: ['Body Armours'], target: 'Body Armour' },
  { id: 'Metadata/Items/SoulCores/RuneWarpingBerserkerInfluence', tag: 'berserking', classes: ['Helmet'], name: "Vorana's Carnage", category: 'Helmet', sourceTarget: ['Helmets'], target: 'Helmet' },
  { id: 'Metadata/Items/SoulCores/RuneWarpingMarksmanInfluence', tag: 'marksman', classes: ['Gloves'], name: "Kolr's Hunt", category: 'Gloves', sourceTarget: ['Gloves'], target: 'Gloves' },
  { id: 'Metadata/Items/SoulCores/RuneWarpingDecayInfluence', tag: 'decay', classes: ['Gloves'], name: "Katla's Gloom", category: 'Gloves', sourceTarget: ['Gloves'], target: 'Gloves' },
  { id: 'Metadata/Items/SoulCores/RuneWarpingDestructionInfluence', tag: 'destruction', classes: ['TrapTool','Bow','Claw','Crossbow','Dagger','Flail','One Hand Axe','One Hand Mace','One Hand Sword','Spear','Talisman','Two Hand Axe','Two Hand Mace','Two Hand Sword','Warstaff','Wand','Staff','Sceptre'], name: "Thrud's Might", category: 'Martial Or Caster Weapon', sourceTarget: 'Weapon', target: 'Weapon' },
];
const read = async name => JSON.parse(await readFile(resolve(rawDir, name), 'utf8'));
const [mods, bases, augments, tags, byBase] = await Promise.all(['mods.json','base_items.json','augments.json','tags.json','mods_by_base.json'].map(read));
const errors = [];
const records = [];
const stats = [];
const baseRows = Object.entries(bases).filter(([, b]) => b.domain === 'item' && b.release_state === 'released');
for (const family of families) {
  const a = augments[family.id];
  const base = bases[family.id];
  const targetKeys = Object.keys(a?.categories ?? {});
  const actualTargets = a?.categories?.[family.category]?.target;
  const stat = a?.categories && Object.values(a.categories).flatMap(c => c.stats ?? []).find(s => s.id.startsWith('warping_rune_add_item_tag_'));
  const statText = a?.categories && Object.values(a.categories).flatMap(c => c.stat_text ?? []).join(' ');
  if (!a || base?.name !== family.name || stat?.id !== `warping_rune_add_item_tag_${families.indexOf(family) + 1}` || !statText?.includes(`Can roll ${family.tag[0].toUpperCase() + family.tag.slice(1)} modifiers`)) errors.push(`Augment identity/tag evidence mismatch: ${family.id}`);
  if (targetKeys.length !== 1 || targetKeys[0] !== family.category || JSON.stringify(actualTargets) !== JSON.stringify(family.sourceTarget)) errors.push(`Augment target evidence mismatch: ${family.id}`);
  if (!tags.includes(family.tag)) errors.push(`Raw tag missing: ${family.tag}`);
  const candidates = Object.entries(mods).flatMap(([id, m]) => {
    const sw = m.spawn_weights?.find(w => w.tag === family.tag);
    if (!sw) return [];
    if (m.domain !== 'item' || !['prefix','suffix'].includes(m.generation_type)) errors.push(`${id}: unsupported domain/generation`);
    if (m.spawn_weights.at(-1)?.tag !== 'default' || m.spawn_weights.at(-1)?.weight !== 0) errors.push(`${id}: expected terminal default=0`);
    return [{ id, name: m.name, type: m.type, domain: m.domain, generationType: m.generation_type,
      implicitTags: m.implicit_tags ?? [], addsTags: m.adds_tags ?? [], group: m.groups?.[0] ?? '', groups: m.groups ?? [],
      side: m.generation_type, requiredLevel: m.required_level ?? 0, weight: sw.weight, spawnWeights: m.spawn_weights,
      text: m.text ?? '', stats: m.stats ?? [] }];
  });
  const positive = candidates.filter(x => x.weight > 0);
  const legalBases = baseRows.filter(([, b]) => family.classes.includes(b.item_class));
  const applicability = {};
  for (const [baseId, b] of legalBases) {
    const set = new Set([...(b.tags ?? []), family.tag]);
    applicability[baseId] = positive.filter(m => {
      const first = m.spawnWeights.find(w => set.has(w.tag));
      return (first?.weight ?? 0) > 0;
    }).map(m => m.id);
  }
  const baselineEnabled = legalBases.reduce((n, [, b]) => n + positive.filter(m => {
    const set = new Set(b.tags ?? []); const first = m.spawnWeights.find(w => set.has(w.tag)); return (first?.weight ?? 0) > 0;
  }).length, 0);
  records.push({ ...family, candidates, positiveCount: positive.length, zeroCount: candidates.length - positive.length,
    legalBaseCount: legalBases.length, pairs: Object.values(applicability).reduce((n, ids) => n + ids.length, 0), baselineEnabled,
    applicability });
  stats.push({ tag: family.tag, candidates: candidates.length, positive: positive.length, zero: candidates.length-positive.length,
    legalBases: legalBases.length, pairs: Object.values(applicability).reduce((n, ids) => n + ids.length, 0), baselineEnabled });
}
let links = 0, unique = new Set(), diffs = 0, missing = 0;
function walkLinks(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'number') {
      links++; unique.add(key);
      if (!mods[key]) missing++; else if (mods[key].required_level !== child) diffs++;
    } else walkLinks(child);
  }
}
walkLinks(byBase);
if (missing || diffs) errors.push(`Pinned mod level audit: missing ${missing}, differences ${diffs}`);
if (errors.length) throw new Error(errors.join('\n'));
const generated = `// Generated by scripts/poe2-workshop-influence.mjs from pinned RePoE raw data.\n`+
`export const AUGMENT_INFLUENCE_RULES = ${JSON.stringify(records.map(({ applicability, ...r }) => r))} as const;\n`+
`export const AUGMENT_INFLUENCE_AUDIT = ${JSON.stringify({ stats, modByBaseLevelAudit: { links, uniqueMods: unique.size, missing, differences: diffs } })} as const;\n`;
const witnessGenerated = JSON.stringify({ source: { revision: '5fd57bd592f1d08a9768e3283aa14ba7fbc71511', version: '1.0.0.2.8' },
  stats, baseModWitnesses: Object.fromEntries(records.map(r => [r.tag, r.applicability])),
  modByBaseLevelAudit: { links, uniqueMods: unique.size, missing, differences: diffs } }) + '\n';
if (check) {
  const existing = await readFile(out, 'utf8').catch(() => '');
  if (existing !== generated) throw new Error('Influence registry drift; run node scripts/poe2-workshop-influence.mjs');
  const existingWitness = await readFile(witnessesOut, 'utf8').catch(() => '');
  if (existingWitness !== witnessGenerated) throw new Error('Influence witness drift; run node scripts/poe2-workshop-influence.mjs');
} else { await writeFile(out, generated); await writeFile(witnessesOut, witnessGenerated); }
console.log(JSON.stringify({ check, families: stats, modByBaseLevelAudit: { links, uniqueMods: unique.size, missing, differences: diffs } }, null, 2));
