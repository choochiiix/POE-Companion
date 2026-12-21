import assert from 'node:assert/strict';
import test from 'node:test';
import { resistancePassiveTransform, transformResistanceModifiers } from '../poe2/resistance-passive-transforms.ts';
import type { Poe2Modifier } from '../poe2/model.ts';

test('recognizes complete pinned tree clauses', () => {
  assert.equal(resistancePassiveTransform('Modifiers to [Resistances|Fire Resistance] also grant [Resistances|Cold and Lightning Resistance] at 50% of their value'), 'fireGrantsColdLightningHalf');
  assert.equal(resistancePassiveTransform('[Chaos] Resistance is doubled'), 'chaosDoubled');
  assert.equal(resistancePassiveTransform('Modifiers to [MaximumResistances|Maximum Fire Resistance] also grant [MaximumResistances|Maximum Cold and Lightning Resistance]'), 'maximumFireGrantsColdLightning');
  assert.equal(resistancePassiveTransform('Chaos Resistance is doubled and you gain Life'), undefined);
});

test('copies only fire-specific modifiers and preserves kind, conditions and source', () => {
  const mods: Poe2Modifier[] = [
    { id: 'specific', stat: 'fireResistance', kind: 'BASE', value: 21, conditions: ['onFullLife'] },
    { id: 'increase', stat: 'fireResistance', kind: 'INC', value: -10 },
    { id: 'all', stat: 'fireResistance', kind: 'BASE', value: 12 },
    { id: 'max', stat: 'fireMaximumResistance', kind: 'BASE', value: 2 },
    { id: 'local', stat: 'fireResistance', kind: 'BASE', value: 5, scope: 'local' },
  ];
  const out = transformResistanceModifiers(mods,
    ['fireGrantsColdLightningHalf', 'maximumFireGrantsColdLightning', 'chaosDoubled', 'chaosDoubled'],
    mod => mod.id !== 'all');
  assert.equal(out.length, 12);
  assert.deepEqual(out.find(mod => mod.id === 'specific:fire-resistance-to-cold'), {
    id: 'specific:fire-resistance-to-cold', stat: 'coldResistance', kind: 'BASE',
    value: 10.5, conditions: ['onFullLife'],
  });
  assert.equal(out.find(mod => mod.id === 'increase:fire-resistance-to-lightning')?.value, -5);
  assert.equal(out.find(mod => mod.id === 'max:maximum-fire-resistance-to-cold')?.value, 2);
  assert.equal(out.filter(mod => mod.stat === 'chaosResistance').length, 1);
  assert.equal(out.some(mod => mod.id.startsWith('all:') || mod.id.startsWith('local:')), false);
  assert.equal(mods.length, 5);
});
