// Generate after the PoE2 tree and skills imports. Use only local artwork.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const file = path => new URL('../' + path, import.meta.url);
const source = readFileSync(file('data-sources/poe2/tree/source-1.0.0/data.json'));
assert.equal(createHash('sha256').update(source).digest('hex'),
  '765bcfa6f95d7361d8f0dbd820a38b32fe0a02ecf616bfbac75eba4b8e0f5966');
const tree = JSON.parse(source);
const { gems } = JSON.parse(readFileSync(file('renderer/public/poe2/skills/data.json')));
const previews = Object.create(null);
for (const node of [...Object.values(tree.nodes), ...Object.values(tree.skillOverrides)]) {
  const skill = node.grantedSkill;
  if (!skill) continue;
  const { typeLine: name, properties, requirements, weaponRequirements, secDescrText, gemTabs } = skill;
  const icon = gems.find(g => g.kind === 'active' && g.name === name && g.icon)?.icon;
  const entry = { properties, requirements, weaponRequirements, secDescrText, gemTabs, icon };
  if (previews[name]) assert.deepEqual(entry, previews[name]);
  previews[name] = entry;
}
for (const node of [...Object.values(tree.nodes), ...Object.values(tree.skillOverrides)]) {
  for (const effect of [node, ...(node.variantEffects ?? [])]) {
    for (const line of effect.stats ?? []) {
      const grant = line.match(/Grants Skill: <underline>\{([^}]+)\}/);
      if (grant) assert.ok(previews[grant[1]], line);
    }
  }
}
writeFileSync(file('renderer/public/poe2/tree/skill-previews.json'), JSON.stringify(previews) + '\n');
console.log(Object.keys(previews).length, 'tree skill previews');
