import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, dir)));
const source = read('phase33-firebolt-amulet-inputs.json');
const catalog = read('../../../../renderer/public/poe2/skills/data.json');
const fixtures = ['Fireball', 'Reap'].flatMap(name => {
  const gem = catalog.gems.find(g => g.name === name && g.selectable);
  if (!gem) throw Error('Missing ' + name);
  const definition = gem.skillDefinitions[0];
  const set = definition.statSets[0];
  return [1, 5].map(level => {
    const row = structuredClone(source.fixtures[0]);
    row.id = 'phase33-' + name.toLowerCase() + '-direct-level-' + level;
    const group = row.companionBuild.poe2Skills[0];
    const oldId = group.skillId;
    Object.assign(group, { groupId: row.id + ':main', name, skillId: gem.id,
      skillDefinitionId: definition.id, statSetId: set.id, level });
    row.referenceXml = row.referenceXml.replaceAll(oldId, gem.id)
      .replace('level="1" quality="0" enabled="true"/>', 'level="' + level + '" quality="0" enabled="true"/>');
    row.context.selectedSkillGroup = gem.id;
    row.context.selectedSkillLevel = level;
    return row;
  });
});
writeFileSync(new URL('phase33-direct-spells-inputs.json', dir),
  JSON.stringify({ ...source, id: 'poe2-phase33-direct-spells-inputs', fixtures }, null, 2) + '\n');
