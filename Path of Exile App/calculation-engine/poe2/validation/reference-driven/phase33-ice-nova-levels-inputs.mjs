import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, here), 'utf8'));
const source = read('phase32-reference-inputs.json');
const gem = read('../../../../renderer/public/poe2/skills/data.json').gems.find(row => row.name === 'Ice Nova' && row.selectable);
if (!gem) throw Error('Missing Ice Nova');
const fixtures = ['real-spell-power-siphon-level-two', 'real-spell-power-siphon-level-one-at-level-three'].map(id => {
  const original = source.fixtures.find(row => row.id === id);
  if (!original) throw Error('Missing ' + id);
  const row = structuredClone(original);
  row.id = 'phase33-ice-nova-' + (id.includes('level-two') ? 'level-two' : 'level-one-at-three');
  row.context.selectedSkillGroup = gem.id;
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  group.skillId = gem.id;
  group.name = gem.name;
  group.groupId = row.id + ':main';
  group.statSetId = 'IceNovaPlayer';
  row.referenceXml = row.referenceXml.replace(oldId, gem.id);
  return row;
});
writeFileSync(new URL('phase33-ice-nova-levels-inputs.json', here), JSON.stringify({ ...source,
  id: 'poe2-phase33-ice-nova-levels-inputs', fixtures }, null, 2) + '\n');
