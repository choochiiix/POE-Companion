import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolvePoe2SpiritCost, resolvePoe2ReservationCosts, resolvePoe2SpiritSupportLines } from '../poe2/spirit-reservation.ts';

const group = { sourceId: 'group:ash', skillId: 'ash', level: 1, weaponSet: 1,
  enabled: true, persistent: true, baseSpirit: 30 };

test('pinned Atziri conversion has a distinct life cost and cannot be treated as neutral', () => {
  const data = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const support = data.gems.find((g: { id: string }) => g.id === 'Metadata/Items/Gem/SupportGemAtzirisCommunion');
  const ash = data.gems.find((g: { id: string }) => g.id === 'Metadata/Items/Gems/SkillGemHeraldOfAsh');
  const lines = support.skillDefinitions[0].statSets[0].staticLines;
  const effects = resolvePoe2SpiritSupportLines(lines);
  const spirit = ash.skillDefinitions[0].statSets[0].levels[0].reservations.spirit;
  assert.equal(spirit, 30);
  assert.equal(effects.lifePercentPerSpirit, 0.66);
  assert.equal(spirit * effects.lifePercentPerSpirit!, 19.8);
  const converted = resolvePoe2ReservationCosts({ ...group, supports: [{ id: support.id, ...effects }] });
  assert.deepEqual(converted, { cost: 0, lifePercent: 19.8 });
  const second = resolvePoe2ReservationCosts({ ...group, baseSpirit: 25, supports: [
    { id: support.id, ...effects, addedSpirit: 5, multiplier: 1.2 },
  ] });
  assert.deepEqual(second, { cost: 0, lifePercent: 23.76 });
  // Reference sums percentages before rounding the reserved life pool.
  assert.equal(Math.ceil(1000 * (converted.lifePercent! + second.lifePercent!) / 100), 436);
});

test('flat additions precede reservation multipliers and integer rounding', () => {
  assert.equal(resolvePoe2SpiritCost({ ...group, supports: [
    { id: 'flat', addedSpirit: 5 }, { id: 'mult', multiplier: 1.15 },
  ] }).cost, 40);
  assert.equal(resolvePoe2SpiritCost({ ...group, baseSpirit: 25, supports: [
    { id: 'mult', multiplier: 1.2 },
  ] }).cost, 30);
  assert.equal(resolvePoe2SpiritCost({ ...group, enabled: false, unresolved: ['unknown'] }).cost, 0);
  assert.equal(resolvePoe2SpiritCost({ ...group, unresolved: ['unknown'] }).cost, null);
});
