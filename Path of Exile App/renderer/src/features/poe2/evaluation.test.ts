import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBuild } from './evaluation.ts';

const data = {
  characters: { classes: [{ name: 'Warrior', ascendancies: [], baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 } }] },
};

test('preserved PoB2 metadata and inactive configuration notes do not taint calculations', () => {
  const build = {
    className: 'Warrior', level: 10,
    pobSource: { report: { issues: [
      { domain: 'encounter', path: '/config/1', status: 'unsupported', message: 'Configuration mystery retained in source only', affectsCalculation: true },
      { domain: 'tree', path: '/tree/budget', status: 'unsupported', message: 'Tree point budgets are unverified; displayed defaults are not evidence of legality.', affectsCalculation: true },
      { domain: 'source', path: '/metadata/1', status: 'unsupported', message: 'Unrecognized active source fields were carried forward where their source association remained clear; review them after export.', affectsCalculation: true },
    ], counts: {} } },
  };
  const result = evaluateBuild(build, data).result;
  assert.equal(result.status, 'supported-subset');
  assert.deepEqual(result.diagnostics, []);
});
test('material unresolved PoB2 effects remain calculation blockers', () => {
  const build = {
    className: 'Warrior', level: 10,
    pobSource: { report: { issues: [
      { domain: 'equipment', path: '/equipment/1', status: 'unsupported', message: 'Unknown active equipment effect', affectsCalculation: true },
    ], counts: {} } },
  };
  const result = evaluateBuild(build, data).result;
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.diagnostics.map(row => row.effect), ['Unknown active equipment effect']);
});
