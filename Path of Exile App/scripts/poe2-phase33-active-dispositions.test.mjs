import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { activeMeleeDisposition } from './poe2-phase33-active-dispositions.mjs';

const catalog = JSON.parse(readFileSync(new URL('../renderer/public/poe2/skills/data.json', import.meta.url)));
function source(id) {
  const gem = catalog.gems.find(g => g.skillDefinitions?.some(d => d.id === id));
  const definition = gem.skillDefinitions.find(d => d.id === id);
  const set = definition.statSets[0], level = set.levels[19];
  return { gem, definition, set, level };
}
test('classifies exact reviewed melee source lines without resolving DPS', () => {
  const { gem, definition, set, level } = source('boneshatter');
  const dual = set.staticLines.find(l => l.sourceIds.includes('active_skill_damage_+%_final_while_dual_wielding'));
  assert.equal(activeMeleeDisposition(gem, definition, set, level, dual), 'supported-dual-wield-hit-context');
  const stun = set.staticLines.find(l => l.sourceIds.includes('cannot_heavy_stun'));
  assert.equal(activeMeleeDisposition(gem, definition, set, level, stun), 'supported-hit-context-dps-unresolved');
  assert.equal(activeMeleeDisposition(gem, definition, set, level, { sourceIds: ['unknown_damage'] }), undefined);
});
test('does not classify another source set or a changed skill', () => {
  const { gem, definition, set, level } = source('boneshatter');
  const line = set.staticLines[0];
  assert.equal(activeMeleeDisposition(gem, definition, definition.statSets[1], level, line), undefined);
  assert.equal(activeMeleeDisposition(gem, { ...definition, id: 'unknown' }, set, { ...level }, line), undefined);
});
test('minimum use time retains unresolved timing scope', () => {
  const { gem, definition, set, level } = source('thunderous_leap');
  const line = set.staticLines.find(l => l.sourceIds.includes('skill_minimum_use_time_ms'));
  assert.equal(activeMeleeDisposition(gem, definition, set, level, line), 'supported-hit-context-dps-unresolved');
});
