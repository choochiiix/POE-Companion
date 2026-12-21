import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, dir)));
const source = read('phase33-firebolt-amulet-inputs.json');
const catalog = read('../../../../renderer/public/poe2/skills/data.json');
const gem = catalog.gems.find(g => g.name === 'Frostbolt' && g.selectable);
const definition = gem.skillDefinitions[0];
const set = definition.statSets.find(s => s.id === 'FrostboltPlayer');
const fixtures = [0, 20].map(quality => {
  const row = structuredClone(source.fixtures[0]);
  row.id = 'phase33-frostbolt-first-hit-quality-' + quality;
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  Object.assign(group, { groupId: row.id + ':main', name: gem.name, skillId: gem.id,
    skillDefinitionId: definition.id, statSetId: set.id, skillPart: 1, quality,
    firstEnemyHit: true, terrainExplosionHitsTarget: false });
  row.referenceXml = row.referenceXml.replaceAll(oldId, gem.id)
    .replace('level="1" quality="0" enabled="true"/>', 'level="1" quality="' + quality + '" enabled="true"/>');
  row.context.selectedSkillGroup = gem.id;
  row.context.selectedQuality = quality;
  row.context.firstEnemyHit = true;
  row.context.terrainExplosionHitsTarget = false;
  return row;
});
writeFileSync(new URL('phase33-frostbolt-first-hit-inputs.json', dir),
  JSON.stringify({ ...source, id: 'poe2-phase33-frostbolt-first-hit-inputs', fixtures }, null, 2) + '\n');
