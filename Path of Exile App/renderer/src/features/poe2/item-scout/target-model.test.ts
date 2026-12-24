import test from 'node:test';
import assert from 'node:assert/strict';
import type { ItemRecord, ModRecord } from '../items-types.ts';
import { evaluateTargets, shoppingChecklist, validateTargets, type Target } from './target-model.ts';

const base = {
  name: 'Test Blade',
  modPoolLinks: [
    { id: 'life', family: 'Life', affixType: 'prefix', requiredItemLevel: 30 },
    { id: 'hybrid', family: 'Hybrid', affixType: 'prefix', requiredItemLevel: 45 },
    { id: 'resist', family: 'Resistance', affixType: 'suffix', requiredItemLevel: 20 },
  ],
} as ItemRecord;
const mod = (id: string, groups: string[]) => ({ id, name: id, text: id + ' text', groups }) as ModRecord;
const mods = new Map([['life', mod('life', ['MaxLife'])], ['hybrid', mod('hybrid', ['MaxLife'])], ['resist', mod('resist', ['FireResistance'])]]);
const life: Target = { id: 'life', family: 'Life', side: 'prefix' };
const hybrid: Target = { id: 'hybrid', family: 'Hybrid', side: 'prefix' };
const resist: Target = { id: 'resist', family: 'Resistance', side: 'suffix' };

test('checks linked tiers, actual level thresholds, prefix/suffix capacity and source group conflicts', () => {
  const plan = evaluateTargets([life, hybrid, resist], base, mods, 35, { prefix: 1, suffix: 1 });
  assert.equal(plan.minimumLevel, 45);
  assert.equal(plan.blockers, 2);
  assert.match(plan.rows[0].blockers.join(' '), /prefix limit 1 exceeded/);
  assert.match(plan.rows[0].blockers.join(' '), /Conflicts with hybrid · MaxLife/);
  assert.match(plan.rows[1].blockers.join(' '), /Requires item level 45/);
  assert.deepEqual(plan.rows[2].blockers, []);
});

test('changing bases keeps exact requested identities and exposes unlinked targets', () => {
  const plan = evaluateTargets([life, resist], { ...base, modPoolLinks: base.modPoolLinks?.slice(0, 1) }, mods, 60, { prefix: 3, suffix: 3 });
  assert.match(plan.rows[1].blockers.join(' '), /unlinked/);
  const text = shoppingChecklist(base, 60, { prefix: 3, suffix: 3 }, plan);
  assert.match(text, /\[ \] PREFIX — life text/);
  assert.match(text, /Exact modifier is unlinked/);
});

test('saved targets are deduplicated and reject unknown affix sides', () => {
  assert.deepEqual(validateTargets([life, life, resist, null, { ...hybrid, side: 'implicit' }]), [life, resist]);
});
