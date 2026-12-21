import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, dir)));
const source = read('phase33-firebolt-amulet-inputs.json');
const catalog = read('../../../../renderer/public/poe2/skills/data.json');
const gem = catalog.gems.find(g => g.name === 'Freezing Shards' && g.selectable);
const definition = gem.skillDefinitions[0];
const set = definition.statSets.find(s => s.id === 'FreezingShardsPlayer');
const fixtures = [0, 20].flatMap(quality => [1, 3, 5].map(hits => {
  const row = structuredClone(source.fixtures[0]);
  row.id = 'phase33-freezing-shards-hits-quality-' + quality + '-hits-' + hits;
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  Object.assign(group, { groupId: row.id + ':main', name: gem.name, skillId: gem.id,
    skillDefinitionId: definition.id, statSetId: set.id, skillPart: 1, quality,
    projectileHits: hits });
  row.referenceXml = row.referenceXml.replaceAll(oldId, gem.id)
    .replace('level="1" quality="0" enabled="true"/>', 'level="1" quality="' + quality + '" enabled="true"/>');
  row.context.selectedSkillGroup = gem.id;
  row.context.selectedQuality = quality;
  row.context.projectileHits = hits;
  
  return row;
}));
writeFileSync(new URL('phase33-freezing-shards-hits-inputs.json', dir),
  JSON.stringify({ ...source, id: 'poe2-phase33-freezing-shards-hits-inputs', fixtures }, null, 2) + '\n');


