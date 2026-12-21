import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, dir)));
const source = read('phase33-firebolt-amulet-inputs.json');
const gem = read('../../../../renderer/public/poe2/skills/data.json').gems.find(g => g.name === 'Bone Cage' && g.selectable);
const def = gem.skillDefinitions[0];
const fixtures = [0, 20].map(quality => {
  const row = structuredClone(source.fixtures[0]);
  row.id = 'phase33-bone-cage-single-spike-quality-' + quality;
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  Object.assign(group, { groupId: row.id + ':main', name: gem.name, skillId: gem.id,
    skillDefinitionId: def.id, statSetId: def.statSets[0].id, skillPart: 1, quality });
  row.referenceXml = row.referenceXml.replaceAll(oldId, gem.id)
    .replace('level="1" quality="0" enabled="true"/>', 'level="1" quality="' + quality + '" enabled="true"/>');
  row.context.selectedSkillGroup = gem.id;
  row.context.selectedQuality = quality;

  row.context.singleSpikePerCast = true;
  return row;
});
writeFileSync(new URL('phase33-bone-cage-single-spike-inputs.json', dir),
  JSON.stringify({ ...source, id: 'poe2-phase33-bone-cage-single-spike-inputs', fixtures }, null, 2) + '\n');


