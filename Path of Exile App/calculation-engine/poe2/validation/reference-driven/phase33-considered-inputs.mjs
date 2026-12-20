import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const gems = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', here), 'utf8')).gems;
const original = source.fixtures.find(r => r.id === 'real-spell-power-siphon-level-one-plain');
if (!original) throw Error('Missing spell fixture');
const fixtures = ['Considered Casting'].map(name => {
  const gem = gems.find(g => g.name === name && g.selectable);
  if (!gem) throw Error('Missing support ' + name);
  const row = structuredClone(original);
  row.id = 'phase33-considered-casting';
  row.context.selectedSupportIds = [gem.id];
  const group = row.companionBuild.poe2Skills[0];
  group.supports = [gem.id];
  group.supportMetadata = { [gem.id]: { level: 1, quality: 0, enabled: true } };
  row.referenceXml = row.referenceXml.replace('</Skill>', `<Gem gemId="${gem.id}" level="1" quality="0" enabled="true"/></Skill>`);
  return row;
});
writeFileSync(new URL('phase33-considered-inputs.json', here), JSON.stringify({ ...source, id: 'poe2-phase33-considered-inputs', fixtures }, null, 2) + '\n');
