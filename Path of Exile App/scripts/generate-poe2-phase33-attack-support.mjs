import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, dir)));
const source = read('phase33-scoped-rolls-inputs.json');
const gems = read('../../../../renderer/public/poe2/skills/data.json').gems;
const cases = [['Elemental Armament I'], ['Elemental Armament II'], ['Rapid Attacks II'],
  ['Elemental Armament II', 'Rapid Attacks II']];
const fixtures = cases.map(names => {
  const row = structuredClone(source.fixtures.find(x => x.id === 'phase33-scoped-rolls-attack-1'));
  const supports = names.map(name => {
    const gem = gems.find(x => x.name === name && x.selectable);
    if (!gem) throw Error(name);
    return gem;
  });
  row.id = 'phase33-attack-support-' + names.map(n => n.toLowerCase().replaceAll(' ', '-')).join('-and-');
  row.context.selectedSupportIds = supports.map(x => x.id);
  const group = row.companionBuild.poe2Skills[0];
  group.supports = supports.map(x => x.id);
  group.supportMetadata = Object.fromEntries(supports.map(x => [x.id, { level: 1, quality: 0, enabled: true }]));
  const xml = supports.map(x => '<Gem gemId="' + x.id + '" level="1" quality="0" enabled="true"/>').join('');
  row.referenceXml = row.referenceXml.replace('</Skill>', xml + '</Skill>');
  return row;
});
writeFileSync(new URL('phase33-attack-support-inputs.json', dir), JSON.stringify({ ...source,
  id: 'poe2-phase33-attack-support-inputs', fixtures }, null, 2) + '\n');
