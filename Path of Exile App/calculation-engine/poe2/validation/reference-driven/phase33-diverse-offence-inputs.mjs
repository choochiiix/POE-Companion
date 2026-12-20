import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const gems = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', here), 'utf8')).gems;
const cases = [
  ['Cyclone', 'attack-skewer'], ['Charged Slash', 'attack-skewer'],
  ['Blade Plunge', 'attack-skewer'], ['Arc', 'spell-power-siphon'],
  ['Firebolt', 'spell-power-siphon'], ['Frostbolt', 'spell-power-siphon'],
  ['Ice Nova', 'spell-power-siphon'],
];
const fixtures = cases.map(([name, base]) => {
  const gem = gems.find(g => g.name === name && g.selectable && g.kind === 'active');
  const original = source.fixtures.find(r => r.id === 'real-' + base + '-level-one-plain' + (base === 'attack-skewer' ? '-sword' : ''));
  if (!gem || !original) throw Error('Missing source: ' + name);
  const row = structuredClone(original);
  const group = row.companionBuild.poe2Skills[0];
  const oldId = group.skillId;
  row.id = 'phase33-diverse-' + name.toLowerCase().replaceAll(' ', '-');
  row.context.selectedSkillGroup = gem.id;
  group.name = name;
  group.skillId = gem.id;
  group.groupId = row.id + ':main';
  if (!row.referenceXml.includes(oldId)) throw Error('Missing XML skill');
  row.referenceXml = row.referenceXml.replace(oldId, gem.id);
  return row;
});
writeFileSync(new URL('phase33-diverse-offence-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-diverse-offence-inputs', fixtures,
}, null, 2) + '\n');
