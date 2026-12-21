import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateBuild } from './evaluation.ts';
import { normalizeSupportCombatContext } from './support-combat-context.ts';
import { validateEncounterPresets } from './intelligence/encounter-presets.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = {
  characters: read('../../../public/poe2/character/classes.json'),
  tree: read('../../../public/poe2/tree/tree.json'),
  items: read('../../../public/poe2/items/items.json'),
  skills: read('../../../public/poe2/skills/data.json'),
};
const fixture = read('../../../../calculation-engine/poe2/validation/reference-driven/phase33-direct-spells-inputs.json');

test('Profanity scales a direct spell’s chaos hit using explicit consumed corpses', () => {
  const build = structuredClone(fixture.fixtures[0].companionBuild);
  const group = build.poe2Skills.find((entry: { selected?: boolean }) => entry.selected);
  const supports = ['Extraction', 'Profanity'].map(name =>
    data.skills.gems.find((gem: { name: string }) => gem.name === name));
  group.supports = supports.map(support => support.id);
  group.supportMetadata = Object.fromEntries(supports.map(support => [support.id, { level: 1, quality: 0, enabled: true }]));
  const evaluate = (corpsesConsumedOnUse?: number) => evaluateBuild(build, data, 0, 0, undefined,
    corpsesConsumedOnUse === undefined ? {} : { supportCombat: { corpsesConsumedOnUse } });
  const off = evaluate(0), on = evaluate(1), missing = evaluate();
  assert.equal(on.legality.skill, 'verified');
  assert.deepEqual(on.result.diagnostics, []);
  assert.ok((off.result.offence?.damage.chaos.average ?? 0) > 0);
  assert.ok(on.result.offence!.damage.chaos.average > off.result.offence!.damage.chaos.average);
  assert.ok(missing.result.diagnostics.length > 0);
});

test('corpse context survives encounter preset validation and rejects invalid values', () => {
  assert.deepEqual(normalizeSupportCombatContext({ corpsesConsumedOnUse: 3 }), { corpsesConsumedOnUse: 3 });
  assert.deepEqual(normalizeSupportCombatContext({ corpsesConsumedOnUse: 11 }), {});
  const preset = { id: 'p', name: 'Corpse test', penalty: 0, enemy: 0, supportCombat: { corpsesConsumedOnUse: 3 } };
  assert.deepEqual(validateEncounterPresets([preset])[0]?.supportCombat, preset.supportCombat);
});
