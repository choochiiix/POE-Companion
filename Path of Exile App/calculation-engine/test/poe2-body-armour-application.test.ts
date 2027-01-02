import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapBodyArmourApplication } from '../poe2/body-armour-application.ts';
import { mapCombinedDefenceReduction } from '../poe2/combined-defence-reduction.ts';
import { mapSlotDefenceModifiers } from '../poe2/slot-defence-multipliers.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('global Evasion rounds the combined multiplier once before scaling the rating', () => {
  const evasion = (...bonuses: number[]) => calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { evasion: 1000 }, sources: [{ id: 'scenario', kind: 'passive',
      modifiers: bonuses.map((value, i) => ({ id: 'more-' + i, stat: 'evasion', kind: 'MORE', value })) }] }).resources.evasion;
  assert.equal(evasion().value, 1000);
  assert.equal(evasion(17).value, 1170);
  assert.equal(evasion(30).value, 1300);
  assert.equal(evasion(17, 30).value, 1520);
  assert.equal(evasion(30, 17).breakdown?.more, 1.52);
  assert.equal(evasion(15, 10).value, 1270);
});

test('normal body armour applications scale typed mitigation, before resistance', () => {
  const modifiers = ['13772', '64962'].flatMap(id =>
    mapBodyArmourApplication(tree.nodes[id].stats[0], id) ?? []);
  assert.equal(modifiers.length, 2);
  assert.equal(mapBodyArmourApplication('Body Armour grants +50% of Armour also applies to Elemental Damage while moving', 'bad'), undefined);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { armour: 1000 }, incomingHit: { damage: { fire: 1000, chaos: 1000, physical: 1000 } },
    sources: [{ id: 'tree', kind: 'passive', modifiers }] });
  assert.equal(result.resources.armour.value, 1000);
  assert.equal(result.incomingHit?.byType.fire.afterDefences, 952);
  assert.equal(result.incomingHit?.byType.chaos.afterDefences, 909);
  assert.equal(result.incomingHit?.byType.physical.afterDefences, 909);
});

test('combined defence adds evasion after ArmourDefense scaling', () => {
  const modifiers = mapCombinedDefenceReduction(tree.nodes['65173'].stats[0], 'combined')!;
  const defend = mapSlotDefenceModifiers('Defend with 200% of Armour', 'defend')!;
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { armour: 1000, evasion: 1000 },
    incomingHit: { damage: { physical: 1000, fire: 1000 } },
    sources: [{ id: 'tree', kind: 'passive', modifiers: [...modifiers, ...defend,
      { id: 'less', stat: 'evasion', kind: 'MORE', value: -25 }] }] });
  assert.equal(result.resources.evasion.value, 750);
  assert.equal(result.incomingHit?.byType.physical.afterDefences, 784);
  assert.equal(result.incomingHit?.byType.fire.afterDefences, 1000);
  assert.equal(mapCombinedDefenceReduction('Physical Damage Reduction from Armour is based on your combined Armour and Evasion Rating while moving', 'bad'), undefined);
});

test('unknown armour or evasion prevents authoritative combined mitigation', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { armour: 1000 },
    incomingHit: { damage: { physical: 1000 } }, sources: [{ id: 'tree', kind: 'passive',
      modifiers: mapCombinedDefenceReduction(tree.nodes['65173'].stats[0], 'combined')! }] });
  assert.equal(result.incomingHit?.byType.physical.afterDefences, null);
});
