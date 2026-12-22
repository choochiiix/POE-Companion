import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { reviewedHexblastHit } from './phase33-hexblast-scenario.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
const hex = catalog.gems.find((gem: { name: string }) => gem.name === 'Hexblast').skillDefinitions[0];
const set = hex.statSets[0];
const context = { isolatedTarget: true, curseReappliedEachUse: true, curseExpiredFraction: 0.5, quality: 0 };

test('Hexblast requires an isolated repeatedly cursed target and known curse age', () => {
  assert.deepEqual(reviewedHexblastHit(hex, set, set.levels[0], context), { moreDamageMultiplier: 3 });
  assert.deepEqual(reviewedHexblastHit(hex, set, set.levels[0], { ...context, curseExpiredFraction: 0.49 }),
    { moreDamageMultiplier: 1 });
  for (const change of [{ isolatedTarget: false }, { curseReappliedEachUse: false },
    { curseExpiredFraction: 1 }, { curseExpiredFraction: NaN }, { quality: -1 }])
    assert.equal(reviewedHexblastHit(hex, set, set.levels[0], { ...context, ...change }), undefined);
  assert.deepEqual(reviewedHexblastHit(hex, set, set.levels[0], { ...context, quality: 20 }), { moreDamageMultiplier: 3.5 });
  assert.deepEqual(reviewedHexblastHit(hex, set, set.levels[0], { ...context, quality: 20, curseExpiredFraction: 0.49 }), { moreDamageMultiplier: 1 });
  assert.equal(reviewedHexblastHit(hex, { ...set, qualityLines: [{ ...set.qualityLines[0], text: set.qualityLines[0].text + ' while moving' }] }, set.levels[0], { ...context, quality: 20 }), undefined);
  assert.equal(reviewedHexblastHit(hex, { ...set, qualityLines: [] }, set.levels[0], { ...context, quality: 20 }), undefined);
  assert.equal(reviewedHexblastHit(hex, set, set.levels[0], { ...context, quality: 20, curseExpiredFraction: Infinity }), undefined);
  assert.equal(reviewedHexblastHit(hex, set, set.levels[0]), undefined);
});

test('pinned Hexblast damage and cast timing produce the reviewed single-target hit DPS', () => {
  assert.equal(hex.castTimeMs, 1000);
  for (const [level, min, max] of [[1, 7, 14], [10, 59, 109], [20, 256, 475]]) {
    const row = set.levels[level - 1];
    const range = row.statLines.find((line: { sourceIds?: string[] }) =>
      line.sourceIds?.includes('spell_minimum_base_chaos_damage'));
    assert.deepEqual(range.values, [min, max]);
    const multiplier = reviewedHexblastHit(hex, set, row, context)!.moreDamageMultiplier;
    const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
      sources: [{ id: 'hexblast-condition', kind: 'skill', modifiers: [
        { id: 'hexblast-more', stat: 'spellDamage', kind: 'MORE', value: (multiplier - 1) * 100 },
      ] }],
      skill: { id: 'hexblast', kind: 'spell', damage: { chaos: { min, max } },
        baseTime: hex.castTimeMs / 1000, baseCritChance: row.baseCritChance },
    });
    const expected = (min + max) / 2 * 3 * 1.07;
    assert.ok(Math.abs(result.offence!.averageHit - expected) < 1e-8);
    assert.ok(Math.abs(result.offence!.dps! - expected) < 1e-8);
  }
});
