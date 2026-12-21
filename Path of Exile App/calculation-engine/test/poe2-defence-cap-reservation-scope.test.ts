import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapDefenceCap } from '../poe2/defence-cap-mapping.ts';
import { mapReservationScope } from '../poe2/reservation-scope-mapping.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('pinned defensive caps limit evade chance and physical reduction independently', () => {
  const caps = (tree.nodes['32637'].stats as string[]).flatMap((line, i) => mapDefenceCap(line, String(i)) ?? []);
  assert.equal(caps.length, 2);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id,
    pools: { armour: 100000, evasion: 10000 }, enemy: { accuracy: 10 },
    incomingHit: { damage: { physical: 1000 } }, sources: [{ id: 'tree', kind: 'passive', modifiers: caps }] });
  assert.equal(result.defences.chanceToEvadeIncomingHit.value, 50);
  assert.equal(result.incomingHit?.byType.physical.afterDefences, 500);
  assert.equal(result.resources.armour.value, 100000);
});

test('non-Minion less efficiency multiplies the efficiency factor and requires skill types', () => {
  const lines = (tree.nodes['61942'].stats as string[]).flatMap(line => line.split('\n'));
  const modifiers = lines.flatMap(line => mapReservationScope(line, 'scope') ?? []);
  assert.equal(modifiers.length, 1);
  const group = { sourceId: 'group', skillId: 'skill', level: 1, weaponSet: 1, enabled: true,
    persistent: true, baseSpirit: 50, reservationEfficiency: 100 };
  const base = { version: 1 as const, ruleset: poe2Rules.id, pools: { spirit: 100 },
    sources: [{ id: 'tree', kind: 'passive' as const, modifiers }] };
  const cost = (skillTypes?: readonly string[]) => calculatePoe2({ ...base, reservationGroups: [
    { ...group, ...(skillTypes ? { skillTypes } : {}) },
  ] }).reservation.groups[0]?.cost;
  assert.equal(cost(['Spell']), 50);
  assert.equal(cost(['Minion']), 25);
  assert.equal(cost(), null);
});
