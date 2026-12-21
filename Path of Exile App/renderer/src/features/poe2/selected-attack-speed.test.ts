import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { combineAttackSpeedFactors, selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';

test('selected source stat sets provide their own signed speed factor', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const charged = data.gems.find((gem: { name: string }) => gem.name === 'Charged Slash');
  const sets = charged.skillDefinitions.flatMap((definition: { statSets: unknown[] }) => definition.statSets);
  const speeds = sets.map((set: Record<string, unknown>) => selectedSupplementaryAttackSpeed(set, {}));
  assert.ok(speeds.includes(15));
  assert.ok(speeds.includes(-40));
});

test('missing, malformed and duplicate speeds are distinguished', () => {
  const id = 'supplementary_stat_container_attack_speed_+%_final';
  const line = { sourceIds: [id], valuesById: { [id]: 15 } };
  assert.equal(selectedSupplementaryAttackSpeed({}, {}), undefined);
  assert.equal(selectedSupplementaryAttackSpeed({ staticLines: [line, line] }, {}), null);
  assert.equal(selectedSupplementaryAttackSpeed({ staticLines: [{ sourceIds: [id] }] }, {}), null);
  assert.equal(selectedSupplementaryAttackSpeed({ staticLines: [line] }, {}), 15);
  assert.ok(Math.abs(combineAttackSpeedFactors(20, -40)! - -28) < 1e-9);
  assert.equal(combineAttackSpeedFactors(0, -101), undefined);
});
