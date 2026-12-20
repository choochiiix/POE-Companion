import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase33-offence-context-inputs.json', here), 'utf8'));
const skills = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const original = source.fixtures.find(row => row.id.includes('skewer'));
if (!original) throw new Error('Missing pinned attack input');
const sets = [['Heightened Accuracy I'], ['Pinpoint Critical'], ['Supercritical'], ['Heightened Accuracy I', 'Pinpoint Critical']];
const fixtures = sets.map(names => {
  const gems = names.map(name => {
    const gem = skills.gems.find(row => row.name === name && row.selectable);
    if (!gem) throw new Error(`Missing ${name}`);
    return gem;
  });
  const row = structuredClone(original);
  row.id = `phase33-support-${names.map(name => name.toLowerCase().replaceAll(' ', '-')).join('-and-')}`;
  row.context.selectedSupportIds = gems.map(gem => gem.id);
  const group = row.companionBuild.poe2Skills[0];
  group.supports = gems.map(gem => gem.id);
  group.supportMetadata = Object.fromEntries(gems.map(gem => [gem.id, { level: 1, quality: 0, enabled: true }]));
  const supportXml = gems.map(gem => `<Gem gemId="${gem.id}" level="1" quality="0" enabled="true"/>`).join('');
  row.referenceXml = row.referenceXml.replace('</Skill>', `${supportXml}</Skill>`);
  return row;
});
writeFileSync(new URL('phase33-support-inputs.json', here), `${JSON.stringify({ ...source,
  id: 'poe2-phase33-support-inputs', fixtures }, null, 2)}\n`);
console.log(`Wrote ${fixtures.length} explicit support inputs.`);
