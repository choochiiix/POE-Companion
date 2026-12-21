import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const data = Object.fromEntries([
  ['characters', 'character/classes.json'], ['tree', 'tree/tree.json'],
  ['items', 'items/items.json'], ['skills', 'skills/data.json'],
].map(([key, path]) => [key, read('../renderer/public/poe2/' + path)]));
const inputs = read('../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json');

test('a legal attack gains each supported ring damage range', () => {
  const original = inputs.fixtures[0].companionBuild;
  const base = data.items.bases.find(b => b.id === 'Metadata/Items/Rings/FourRing6');
  assert.ok(base);
  const baseline = evaluateBuild(original, data);
  assert.equal(evaluateBuildMetricEligibility(baseline, 'offence.dps').status, 'eligible');
  for (const [type, id] of [
    ['physical', 'AddedPhysicalDamage1'], ['fire', 'AddedFireDamage1'],
    ['cold', 'AddedColdDamage1'], ['lightning', 'AddedLightningDamage1'],
  ]) {
    const mod = data.items.mods.find(m => m.id === id);
    assert.ok(base.modPool.includes(id) && mod.requiredLevel <= original.level);
    const stats = mod.stats.map(s => ({ id: s.id, value: s.min }));
    const build = structuredClone(original);
    build.equipment['ring-one'] = {
      itemId: base.id, baseId: base.id, baseType: 'Amethyst Ring', itemClass: 'Ring',
      name: 'Test ring', rarity: 'Rare', requirements: { level: 0, strength: 0, dexterity: 0, intelligence: 0 },
      explicit: [{ id, text: mod.text, stats }],
    };
    const evaluation = evaluateBuild(build, data);
    assert.equal(evaluateBuildMetricEligibility(evaluation, 'offence.dps').status, 'eligible', id);
    const before = baseline.result.offence.damage[type];
    const after = evaluation.result.offence.damage[type];
    // Armour Breaker has 50% damage effectiveness at level one. Heavy
    // Swing's 35% more modifier applies only to melee physical damage.
    const factor = 0.5 * (type === 'physical' ? 1.35 : 1);
    const min = stats.find(s => s.id.includes('minimum')).value;
    const max = stats.find(s => s.id.includes('maximum')).value;
    assert.equal(after.min - before.min, Math.round(min * factor), id);
    assert.equal(after.max - before.max, Math.round(max * factor), id);
    assert.ok(after.min >= before.min && after.max > before.max, id);
    assert.ok(evaluation.result.offence.dps > baseline.result.offence.dps, id);
  }
});
