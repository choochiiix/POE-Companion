import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase33-dual-wield-inputs.json');
const sword = read('phase33-support-inputs.json').fixtures[1].companionBuild.weaponSets['1']['main-hand'];
const fixtures = source.fixtures.map(original => {
  const row = structuredClone(original);
  row.id = original.id.replace('dual-wield-', 'dual-wield-separate-engage-');
  row.context.selectedSkillGroup = 'Metadata/Items/Gems/SkillGemEngage';
  const skill = row.companionBuild.poe2Skills[0];
  skill.skillId = 'Metadata/Items/Gems/SkillGemEngage';
  skill.name = 'Engage';
  skill.groupId = 'phase33-engage-' + row.id;
  row.referenceXml = row.referenceXml.replaceAll('Metadata/Items/Gems/SkillGemArmourBreaker',
    'Metadata/Items/Gems/SkillGemEngage').replaceAll('Wooden Club', sword.baseType);
  const weapons = row.companionBuild.weaponSets['1'];
  for (const slot of ['main-hand', 'off-hand']) {
    const previous = weapons[slot];
    weapons[slot] = { ...structuredClone(sword), name: slot === 'main-hand' ? 'Plain Shortsword' : 'Offhand Shortsword',
      explicit: previous.explicit };
  }
  row.context.equippedItems = row.context.equippedItems.map(item => ({ ...item, baseId: sword.baseId }));
  return row;
});
writeFileSync(new URL('phase33-dual-wield-separate-inputs.json', here),
  JSON.stringify({ ...source, id: 'poe2-phase33-dual-wield-separate-inputs', fixtures }, null, 2) + '\n');
