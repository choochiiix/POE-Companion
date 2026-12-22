import assert from 'node:assert/strict';
import test from 'node:test';
import { validateEncounterPresets } from './encounter-presets.ts';

test('encounter presets validate bounded active values and keep imported inputs inert', () => {
  const refs = [{ name: 'mystery', attributes: { number: '12' } }];
  assert.deepEqual(validateEncounterPresets([{ id: 'a', name: '  Mapping  ', penalty: -60, enemy: 35, referenceInputs: refs }]), [
    { id: 'a', name: 'Mapping', penalty: -60, enemy: 35, referenceInputs: refs },
  ]);
  assert.throws(() => validateEncounterPresets([{ id: 'a', name: 'Bad', penalty: -201, enemy: 0 }]));
  assert.throws(() => validateEncounterPresets([{ id: 'a', name: 'Bad', penalty: 0, enemy: 0 }, { id: 'a', name: 'Duplicate', penalty: 0, enemy: 0 }]));
  assert.throws(() => validateEncounterPresets([{ id: 'a', name: 'Bad', penalty: 0, enemy: 0, referenceInputs: [{ name: 'x', attributes: { huge: 'x'.repeat(1001) } }] }]));
  assert.throws(() => validateEncounterPresets(Array.from({ length: 21 }, (_, i) => ({ id: String(i), name: 'x', penalty: 0, enemy: 0 }))));
});

test('presets preserve explicit projectile event conditions', () => {
  const preset = { id: 'event', name: 'Pierce', penalty: 0, enemy: 0,
    supportCombat: { priorChains: 0, priorPierces: 2, projectileForked: false } };
  assert.deepEqual(validateEncounterPresets([preset]), [preset]);
  assert.throws(() => validateEncounterPresets([{ ...preset, supportCombat: { priorPierces: -1 } }]));
});

test('presets preserve explicit target topology and culling state', () => {
  const preset = { id: 'target', name: 'Isolated', penalty: 0, enemy: 0,
    noOtherTargets: true, targetInCullingRange: false };
  assert.deepEqual(validateEncounterPresets([preset]), [preset]);
  assert.throws(() => validateEncounterPresets([{ ...preset, noOtherTargets: 'true' }]));
  assert.throws(() => validateEncounterPresets([{ ...preset, targetInCullingRange: 1 }]));
});
