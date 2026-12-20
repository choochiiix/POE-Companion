import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, dir)));
const source = read('phase33-diverse-offence-inputs.json');
const gems = read('../../../../renderer/public/poe2/skills/data.json').gems;
const cases = [
  ['ice-nova','Considered Casting'], ['ice-nova','Rapid Casting II'],
  ['firebolt','Rapid Casting II'], ['frostbolt','Considered Casting'],
];
const fixtures = cases.map(([skill, support]) => {
  const row = structuredClone(source.fixtures.find(x => x.id === 'phase33-diverse-' + skill));
  const gem = gems.find(x => x.name === support && x.selectable);
  if (!gem) throw Error(support);
  row.id = 'phase33-skill-support-' + skill + '-' + support.toLowerCase().replaceAll(' ', '-');
  row.context.selectedSupportIds = [gem.id];
  const group = row.companionBuild.poe2Skills[0];
  group.supports = [gem.id];
  group.supportMetadata = { [gem.id]: { level: 1, quality: 0, enabled: true } };
  row.referenceXml = row.referenceXml.replace('</Skill>', '<Gem gemId="' + gem.id + '" level="1" quality="0" enabled="true"/></Skill>');
  return row;
});
writeFileSync(new URL('phase33-skill-support-inputs.json', dir), JSON.stringify({ ...source,
  id: 'poe2-phase33-skill-support-inputs', fixtures }, null, 2) + '\n');
