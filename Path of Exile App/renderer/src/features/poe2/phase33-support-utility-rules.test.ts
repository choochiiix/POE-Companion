import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveTypedSupportedGemLevel, resolveSupportedCostEffect } from './phase33-support-utility-rules.ts';

const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
function firstLine(name: string) {
  return gems.find((gem: { name: string }) => gem.name === name)
    .skillDefinitions[0].statSets[0].staticLines[0];
}
test('typed level support checks active tags and exact source text', () => {
  const line = firstLine('Fire Mastery');
  assert.equal(resolveTypedSupportedGemLevel(line, ['Fire']), 1);
  assert.equal(resolveTypedSupportedGemLevel(line, ['Cold']), 0);
  assert.equal(resolveTypedSupportedGemLevel({ ...line, text: line.text + ' while active' }, ['Fire']), undefined);
  assert.equal(resolveTypedSupportedGemLevel({ ...line, valuesById: {} }, ['Fire']), undefined);
});
test('cost support distinguishes less cost and mana efficiency', () => {
  assert.deepEqual(resolveSupportedCostEffect(firstLine('Efficiency I')), { kind: 'lessCost', value: 30 });
  assert.deepEqual(resolveSupportedCostEffect(firstLine('Zenith II')), { kind: 'manaEfficiency', value: 25 });
  const line = firstLine('Zenith II');
  assert.equal(resolveSupportedCostEffect({ ...line, text: line.text + ' while active' }), undefined);
});

import { resolveConditionalSupportedCostEffect } from './phase33-support-utility-rules.ts';
test('conditional costs require explicit state', () => {
  const flask = firstLine("Uhtred's Rite");
  assert.equal(resolveConditionalSupportedCostEffect(flask, {}), undefined);
  assert.deepEqual(resolveConditionalSupportedCostEffect(flask, { usedManaFlaskInPast8Seconds: true }),
    { kind: 'manaEfficiency', value: 20 });
  assert.deepEqual(resolveConditionalSupportedCostEffect(flask, { usedManaFlaskInPast8Seconds: false }),
    { kind: 'manaEfficiency', value: 0 });
  const empowered = gems.find((gem: { name: string }) => gem.name === 'Unerring Power').skillDefinitions[0].statSets[0].staticLines.find((line: { sourceIds: string[] }) => line.sourceIds[0] === 'support_discount_skill_cost_+%_final_if_empowered');
  assert.equal(resolveConditionalSupportedCostEffect(empowered, {}), undefined);
  assert.deepEqual(resolveConditionalSupportedCostEffect(empowered, { usedWhileEmpowered: true }),
    { kind: 'lessCost', value: 30 });
  assert.equal(resolveConditionalSupportedCostEffect({ ...empowered, text: empowered.text + ' always' },
    { usedWhileEmpowered: true }), undefined);
});

