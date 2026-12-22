import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { supportCompatibility } from './skills-model.ts';
import { selectedSupportCompatibility } from './phase33-support-compatibility.ts';
import type { SkillsSnapshot } from './skills-types.ts';

const catalog: SkillsSnapshot = JSON.parse(
  readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'),
);

test('skills without sockets reject links in both picker and selected calculation contexts', () => {
  const support = catalog.gems.find(
    (g) => g.kind === 'support' && g.skillDefinitions.some((d) => d.supportRules),
  )!;
  for (const id of ['detonate', 'smash_to_smithereens']) {
    const gem = catalog.gems.find((g) => g.skillDefinitions.some((d) => d.id === id))!;
    for (const compatibility of [supportCompatibility, selectedSupportCompatibility]) {
      const result = compatibility(gem, support, catalog.skillTypes, id);
      assert.equal(result.state, 'ineligible');
      assert.ok(result.evidence.includes('display_no_sockets'));
      const altered = structuredClone(gem);
      altered.skillDefinitions[0]!.statSets[0]!.staticLines = [];
      assert.equal(compatibility(altered, support, catalog.skillTypes, id).state, 'unverified');
    }
  }
});
