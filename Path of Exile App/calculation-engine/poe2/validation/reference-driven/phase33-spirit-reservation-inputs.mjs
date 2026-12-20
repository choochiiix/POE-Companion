import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const original = source.fixtures.find(row => row.id === 'real-spirit-herald-of-ash-with-three-rewards');
const gems = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', here), 'utf8')).gems;
const cases = [
  ['none', []], ['ice', ['Herald of Ice']], ['thunder', ['Herald of Thunder']],
  ['presence', ['Withering Presence']], ['archmage', ['Archmage']],
  ['two-heralds', ['Herald of Ice', 'Herald of Thunder']],
  ['over', ['Herald of Ice', 'Herald of Thunder', 'Withering Presence', 'Archmage']],
  ['disabled-fire', ['Herald of Ice']],
];const herald = original.companionBuild.poe2Skills[1];
const fixtures = cases.map(([name, names]) => {
  const row = structuredClone(original);
  row.id = 'phase33-spirit-reservation-' + name;
  row.companionBuild.poe2Skills = [row.companionBuild.poe2Skills[0]];
  const xmlGroups = [];
  names.forEach((gemName, index) => {
    const gem = gems.find(g => g.name === gemName && g.selectable && g.kind === 'active');
    if (!gem) throw Error('Missing ' + gemName);
    const enabled = name !== 'disabled-fire';
    row.companionBuild.poe2Skills.push({ ...structuredClone(herald),
      groupId: row.id + ':persistent:' + index, name: gemName, skillId: gem.id, enabled });
    xmlGroups.push('<Skill enabled="' + enabled + '" set1="true" set2="false" mainActiveSkill="1"><Gem gemId="' +
      gem.id + '" level="1" quality="0" enabled="' + enabled + '"/></Skill>');
  });
  row.referenceXml = row.referenceXml.replace(/(<\/Skill>)(<Skill[^>]*><Gem gemId="Metadata\/Items\/Gems\/SkillGemHeraldOfAsh"[^>]*\/><\/Skill>)/,
    '$1' + xmlGroups.join(''));
  if (row.referenceXml.includes(herald.skillId)) throw Error('Unreplaced Herald');
  return row;
});
writeFileSync(new URL('phase33-spirit-reservation-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-spirit-reservation-inputs', fixtures,
}, null, 2) + '\n');
