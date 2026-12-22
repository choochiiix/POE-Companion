import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const source = JSON.parse(readFileSync(new URL('phase32-reference-inputs.json', here), 'utf8'));
const original = source.fixtures.find(row => row.id === 'ranger-level-1');
const gems = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', here), 'utf8')).gems;
const gem = name => {
  const found = gems.find(g => g.name === name && g.selectable);
  if (!found) throw Error('Missing gem ' + name);
  return found;
};
const cases = [
  ['arc', []], ['efficiency', ['Efficiency I']], ['zenith', ['Zenith II']],
  ['combined', ['Efficiency I', 'Zenith II']],
  ['multipliers', ['Considered Casting', 'Brutality I']],
  ['boundary-base', [], 'Fireball', 13],
  ['boundary-multipliers', ['Considered Casting', 'Brutality I'], 'Fireball', 13],
  ['boundary-combined', ['Efficiency I', 'Zenith II', 'Considered Casting', 'Brutality I'], 'Fireball', 13],
  ['combined-multipliers', ['Efficiency I', 'Zenith II', 'Considered Casting', 'Brutality I']],
];
const fixtures = cases.map(([name, supports, skill = 'Arc', level = 1]) => {
  const fixture = structuredClone(original);
  fixture.id = 'phase33-mana-cost-' + name;
  const ids = [gem(skill), ...supports.map(gem)].map(g => g.id);
  const xml = '<Skill enabled="true" set1="true" set2="false" mainActiveSkill="1">' +
    ids.map((id, index) => '<Gem gemId="' + id + '" level="' + (index === 0 ? level : 1) + '" quality="0" enabled="true"/>').join('') + '</Skill>';
  fixture.referenceXml = fixture.referenceXml.replace('<SkillSet id="1"></SkillSet>', '<SkillSet id="1">' + xml + '</SkillSet>');
  fixture.companionBuild.poe2Skills = [{ groupId: fixture.id, skillId: ids[0], name: skill,
    level, quality: 0, selected: true, enabled: true, weaponSet: 1,
    supports: ids.slice(1), supportMetadata: Object.fromEntries(ids.slice(1).map(id => [id, { level: 1, quality: 0, enabled: true }])) }];
  fixture.context = { ...fixture.context, selectedSkillGroup: 1,
    manaCostCase: { skill, level, supports } };
  return fixture;
});
writeFileSync(new URL('phase33-mana-cost-inputs.json', here), JSON.stringify({
  ...source, id: 'poe2-phase33-mana-cost-inputs', fixtures,
  evidenceBoundary: 'Controlled flat upfront Mana cost probes. Only the isolated pinned PoB2 capture runner executes PoB2.',
}, null, 2));






