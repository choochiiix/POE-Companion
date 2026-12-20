import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase32-reference-inputs.json');
const template = source.fixtures.find(x => x.id === 'real-geared-armour-evasion-energy-shield-and-hits');
const items = read('../../../../renderer/public/poe2/items/items.json');
const base = items.bases.find(x => x.id === 'Metadata/Items/Amulets/FourAmulet7');
const mod = items.mods.find(x => x.id === 'GlobalSpellGemsLevel1');
const gem = read('../../../../renderer/public/poe2/skills/data.json').gems.find(x => x.name === 'Ice Nova' && x.selectable);
if (!base || !mod || !gem || mod.stats[0].id !== 'spell_skill_gem_level_+') throw Error('Missing source');
const fixtures = [false, true].map(boost => {
  const row = structuredClone(template);
  row.id = 'phase33-ice-nova-spell-amulet-' + (boost ? 'plus-one' : 'control');
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  Object.assign(group, { groupId: row.id + ':main', skillId: gem.id, name: gem.name, statSetId: 'IceNovaPlayer' });
  row.referenceXml = row.referenceXml.replace(oldId, gem.id);
  const item = { itemId: base.id, baseId: base.id, baseType: base.baseType, itemClass: base.itemClass,
    name: 'Test Lapis', rarity: 'Rare', requirements: { ...base.requirements, level: boost ? 10 : 0 },
    implicit: ['+35 to maximum Life'], explicit: boost ? [{ id: mod.id, text: mod.text,
      stats: [{ id: mod.stats[0].id, value: 1 }] }] : [] };
  row.companionBuild.equipment.amulet = item;
  row.context.selectedSkillGroup = gem.id;
  row.context.equippedItems.push({ baseId: base.id, rolls: [...item.implicit, ...item.explicit.map(x => x.text)] });
  const xml = '<Item id="5">Rarity: RARE\nTest Lapis\n' + base.baseType +
    '\nItem Level: 10\nImplicits: ' + item.implicit.length + '\n' +
    [...item.implicit, ...item.explicit.map(x => x.text)].join('\n') + '</Item>';
  row.referenceXml = row.referenceXml.replace('<ItemSet ', xml + '<ItemSet ')
    .replace('</ItemSet>', '<Slot name="Amulet" itemId="5" active="true"/></ItemSet>');
  return row;
});
writeFileSync(new URL('phase33-ice-nova-spell-amulet-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-ice-nova-spell-amulet-inputs', fixtures
}, null, 2) + '\n');
