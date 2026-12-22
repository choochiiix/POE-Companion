import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, dir)));
const source = read('phase33-firebolt-amulet-inputs.json');
const skills = read('../../../../renderer/public/poe2/skills/data.json');
const base = read('../../../../renderer/public/poe2/items/items.json').bases.find(b =>
  b.itemClass === 'Dagger' && b.availability === 'released' && b.requirements?.level === 1);
if (!base) throw Error('Missing dagger');
const fixtures = ['Ethereal Knives','Whirling Blades'].flatMap(name => [1,3,5].map(hits => {
  const gem = skills.gems.find(g => g.name === name && g.selectable);
  const def = gem.skillDefinitions[0];
  const row = structuredClone(source.fixtures[0]);
  row.id = 'phase33-' + name.toLowerCase().replaceAll(' ', '-') + '-hits-' + hits;
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  const scenario = name === 'Ethereal Knives' ? { fromStealth: false } : { darknessSpent: 0 };
  Object.assign(group, { groupId: row.id + ':main', name, skillId: gem.id,
    skillDefinitionId: def.id, statSetId: def.statSets[0].id, skillPart: 1, projectileHits: hits, ...scenario });
  row.companionBuild.weaponSets['1']['main-hand'] = { itemId: base.id, baseId: base.id,
    baseType: base.baseType, itemClass: base.itemClass, name: base.name, rarity: 'Normal',
    requirements: base.requirements, explicit: [] };
  row.referenceXml = row.referenceXml.replaceAll(oldId, gem.id)
    .replace(/<Item id="4">[\s\S]*?<\/Item>/,
      '<Item id="4">Rarity: NORMAL\n' + base.baseType + '\nItem Level: 1\nImplicits: 0</Item>');
  row.context.selectedSkillGroup = gem.id;
  row.context.projectileHits = hits;
  Object.assign(row.context, scenario);
  row.context.equippedItems = row.context.equippedItems.map(item => item.slot === 'main-hand'
    ? { slot: 'main-hand', baseId: base.id, rolls: [] } : item);
  return row;
}));
writeFileSync(new URL('phase33-ordinary-multihit-inputs.json', dir),
  JSON.stringify({ ...source, id: 'poe2-phase33-ordinary-multihit-inputs', fixtures }, null, 2) + '\n');
