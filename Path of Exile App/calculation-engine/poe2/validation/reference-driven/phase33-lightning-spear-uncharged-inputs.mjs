import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, dir)));
const source = read('phase33-firebolt-amulet-inputs.json');
const gem = read('../../../../renderer/public/poe2/skills/data.json').gems.find(g => g.name === 'Lightning Spear' && g.selectable);
const base = read('../../../../renderer/public/poe2/items/items.json').bases.find(b =>
  b.itemClass === 'Spear' && b.availability === 'released' && b.requirements?.level === 1);
if (!gem || !base) throw Error('Missing source');
const def = gem.skillDefinitions[0];
const fixtures = [0, 20].map(quality => {
  const row = structuredClone(source.fixtures[0]);
  row.id = 'phase33-lightning-spear-uncharged-quality-' + quality;
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  Object.assign(group, { groupId: row.id + ':main', name: gem.name, skillId: gem.id,
    skillDefinitionId: def.id, statSetId: def.statSets[0].id, skillPart: 1, quality, frenzyCharges: 0 });
  row.companionBuild.weaponSets['1']['main-hand'] = { itemId: base.id, baseId: base.id,
    baseType: base.baseType, itemClass: base.itemClass, name: base.name, rarity: 'Normal',
    requirements: base.requirements, explicit: [] };
  row.referenceXml = row.referenceXml.replaceAll(oldId, gem.id)
    .replace('level="1" quality="0" enabled="true"/>', 'level="1" quality="' + quality + '" enabled="true"/>')
    .replace(/<Item id="4">[\s\S]*?<\/Item>/,
      '<Item id="4">Rarity: NORMAL\n' + base.baseType + '\nItem Level: 1\nImplicits: 0</Item>');
  row.context.selectedSkillGroup = gem.id;
  row.context.selectedQuality = quality;
  row.context.frenzyCharges = 0;
  row.context.equippedItems = row.context.equippedItems.map(item => item.slot === 'main-hand'
    ? { slot: 'main-hand', baseId: base.id, rolls: [] } : item);
  return row;
});
writeFileSync(new URL('phase33-lightning-spear-uncharged-inputs.json', dir),
  JSON.stringify({ ...source, id: 'poe2-phase33-lightning-spear-uncharged-inputs', fixtures }, null, 2) + '\n');

