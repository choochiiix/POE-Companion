import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolvePhase33SupportDamage } from './phase33-support-damage-rules.ts';

test('pinned hit-only support clauses affect direct hit damage', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const name of ['Deadly Poison II', 'Deep Cuts II', 'Searing Flame III', 'Fortress I', 'Fortress II']) {
    const gem = gems.find((entry: { name: string }) => entry.name === name);
    const line = gem.skillDefinitions[0].statSets[0].staticLines.find(
      (entry: { text: string }) => entry.text.toLowerCase().includes('damage with hits'));
    assert.ok(line, name);
    const result = resolvePhase33SupportDamage(line, name);
    assert.equal(result?.[0]?.stat, 'damage', name);
    assert.equal(result?.[0]?.value, line.valuesById[line.sourceIds[0]], name);
    assert.equal(resolvePhase33SupportDamage({ ...line, text: line.text + ' while moving' }, name), undefined);
  }
});

test('trap damage requires an explicitly identified trap delivery', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const name of ['Calculated Traps', 'Chain Reaction']) {
    const line = gems.find((entry: { name: string }) => entry.name === name)
      .skillDefinitions[0].statSets[0].staticLines.find(
        (entry: { text: string }) => entry.text.includes('Trap Damage'));
    assert.ok(line);
    assert.equal(resolvePhase33SupportDamage(line, name, 1, ['Trap'])?.[0]?.value,
      line.valuesById[line.sourceIds[0]]);
    assert.equal(resolvePhase33SupportDamage(line, name, 1, ['Attack']), undefined);
  }
});

test('Offering damage distinguishes unconditional and consumed-skeleton clauses', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const get = (name: string) => gems.find((entry: { name: string }) => entry.name === name)
    .skillDefinitions[0].statSets[0].staticLines.find(
      (entry: { text: string }) => /Supported Offering Skills deal/.test(entry.text));
  const line = get('Sacrificial Offering');
  assert.equal(resolvePhase33SupportDamage(line, 'o', 1, ['Offering'])?.[0]?.value, 30);
  assert.deepEqual(resolvePhase33SupportDamage(line, 'o', 1, ['Spell']), []);
  assert.equal(resolvePhase33SupportDamage(get('Danse Macabre'), 'o', 1, ['Offering']), undefined);
});

test('weapon set clauses require the selected set and matching source', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines = gems.find((entry: { name: string }) => entry.name === "Rigwald's Ferocity")
    .skillDefinitions[0].statSets[0].staticLines;
  for (const set of [1, 2]) {
    const line = lines.find((entry: { sourceIds: string[] }) =>
      entry.sourceIds[0] === 'support_rigwald_damage_+%_final_in_weapon_set_' + (set === 1 ? 'one' : 'two'));
    assert.ok(line);
    assert.equal(resolvePhase33SupportDamage(line, 'r'), undefined);
    assert.equal(resolvePhase33SupportDamage(line, 'r', set)?.[0]?.value, line.valuesById[line.sourceIds[0]]);
    assert.deepEqual(resolvePhase33SupportDamage(line, 'r', 3 - set), []);
  }
});
