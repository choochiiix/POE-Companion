import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../calculation-engine/poe2/validation/reference-driven/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, dir)));
const source = read('phase33-armour-breaker-inputs.json');
const gems = read('../../../../renderer/public/poe2/skills/data.json').gems;
const cases = [
  ['Heavy Swing', 1, 1], ['Heavy Swing', 1, 20],
  ['Frantic Rapid Attacks', 1, 15], ['Rapid Attacks I', 1, 25],
];
const fixtures = cases.map(([name, level, charLevel]) => {
  const row = structuredClone(source.fixtures[0]);
  const gem = gems.find(x => x.name === name && x.selectable);
  if (!gem) throw Error(name);
  row.id = 'phase33-melee-support-' + name.toLowerCase().replaceAll(' ', '-') + '-' + charLevel;
  row.context.level = charLevel;
  row.context.selectedSkillLevel = level;
  row.context.selectedSupportIds = [gem.id];
  const group = row.companionBuild.poe2Skills[0];
  row.companionBuild.level = charLevel;
  group.level = level;
  group.supports = [gem.id];
  group.supportMetadata = { [gem.id]: { level: 1, quality: 0, enabled: true } };
  row.referenceXml = row.referenceXml.replace(/(<Build level=")\d+/, '$1' + charLevel)
    .replace(/(<Gem gemId="[^"]+" level=")\d+/, '$1' + level)
    .replace('</Skill>', '<Gem gemId="' + gem.id + '" level="1" quality="0" enabled="true"/></Skill>');
  return row;
});
writeFileSync(new URL('phase33-melee-support-inputs.json', dir), JSON.stringify({ ...source,
  id: 'poe2-phase33-melee-support-inputs', fixtures }, null, 2) + '\n');
