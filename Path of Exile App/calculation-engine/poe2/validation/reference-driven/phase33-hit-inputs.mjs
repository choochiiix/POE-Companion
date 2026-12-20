// Isolated exploration of one hit from a multi-strike skill, not complete DPS.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const items = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'));
const skills = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const template = source.fixtures.find(row => row.id === 'real-attack-skewer-level-one-plain-sword');
const weapon = items.bases.find(row => row.name === 'Wrapped Quarterstaff');
const gem = skills.gems.find(row => row.name === 'Whirling Assault' && row.selectable);
if (!template || !weapon || !gem) throw new Error('Missing pinned hit inputs');
const fixtures = [1, 2].map(gemLevel => {
  const row = structuredClone(template);
  row.id = `phase33-whirling-assault-level-${gemLevel}`;
  Object.assign(row.context, { className: 'Monk', level: 10, passiveStartNode: '44683',
    allocatedPassives: ['44683'], selectedSkillGroup: gem.id, selectedSkillLevel: gemLevel,
    equippedItems: [{ slot: 'main-hand', baseId: weapon.id, rolls: [] }] });
  Object.assign(row.companionBuild, { className: 'Monk', level: 10 });
  Object.assign(row.companionBuild.tree, { className: 'Monk', allocatedNodeIds: ['44683'] });
  Object.assign(row.companionBuild.poe2Skills[0], { groupId: row.id, skillId: gem.id,
    name: gem.name, level: gemLevel });
  row.companionBuild.weaponSets['1']['main-hand'] = { itemId: weapon.id, baseId: weapon.id,
    baseType: weapon.name, itemClass: weapon.itemClass, name: `Plain ${weapon.name}`,
    rarity: 'Rare', requirements: weapon.requirements, explicit: [] };
  row.referenceXml = row.referenceXml.replace('className="Warrior"', 'className="Monk"')
    .replace('<Build level="1"', '<Build level="10"').replace('classInternalId="6"', 'classInternalId="10"')
    .replace('nodes="47175"', 'nodes="44683"')
    .replace('Metadata/Items/Gems/SkillGemSkewer', gem.id)
    .replace('level="1" quality="0"', `level="${gemLevel}" quality="0"`)
    .replace('Plain Shortsword\nShortsword', `Plain ${weapon.name}\n${weapon.name}`);
  return row;
});
writeFileSync(new URL('phase33-hit-inputs.json', here), `${JSON.stringify({ ...source,
  id: 'poe2-phase33-hit-inputs', fixtures }, null, 2)}\n`);
console.log(`Wrote ${fixtures.length} explicit hit exploration inputs.`);
