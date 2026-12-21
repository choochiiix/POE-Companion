import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedArcFirstHit } from './phase33-arc-scenario.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const arc = catalog.gems.find((gem: { name: string }) => gem.name === 'Arc').skillDefinitions[0];

test('Arc isolated first hit applies only the explicitly consumed infusion bonus', () => {
  const set = arc.statSets[0];
  for (const level of [1, 10, 20, 40]) {
    const row = set.levels[level - 1];
    assert.deepEqual(reviewedArcFirstHit(arc, set, row,
      { isolatedTarget: true, lightningInfusion: false }), { moreDamageMultiplier: 1 });
    assert.deepEqual(reviewedArcFirstHit(arc, set, row,
      { isolatedTarget: true, lightningInfusion: true }), { moreDamageMultiplier: 2 });
    assert.equal(reviewedArcFirstHit(arc, set, row, { isolatedTarget: true }), undefined);
    assert.equal(reviewedArcFirstHit(arc, set, row,
      { isolatedTarget: false, lightningInfusion: false }), undefined);
  }
  assert.ok(set.alternateQualityLines.some((line: { sourceIds?: string[] }) =>
    line.sourceIds?.includes('active_skill_projectile_damage_+%_final_for_each_remaining_chain')));
});
