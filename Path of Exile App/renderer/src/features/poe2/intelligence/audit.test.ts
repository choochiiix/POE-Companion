import test from 'node:test';
import assert from 'node:assert/strict';
import { sensitivity } from './audit.ts';
import { evaluateBuild } from '../evaluation.ts';

const data = {
  characters: { classes: [{ name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 15, dexterity: 7, intelligence: 7 } }] },
};

test('Build Doctor sensitivity hides unverified deltas and retains independent verified metrics', () => {
  const result = evaluateBuild({ className: 'Warrior', level: 20 }, data);
  const rows = sensitivity(result);
  const life = rows.find(row => row.label === '+100 flat life');
  const energyShield = rows.find(row => row.label === '+100 flat Energy Shield');
  const cold = rows.find(row => row.label.startsWith('+10 cold resistance'));

  assert.equal(life?.trusted, false);
  assert.equal(life?.after, null);
  assert.equal(energyShield?.trusted, true);
  assert.equal(energyShield?.after, 100);
  assert.equal(cold?.trusted, false);
  assert.equal(cold?.after, null);
});
