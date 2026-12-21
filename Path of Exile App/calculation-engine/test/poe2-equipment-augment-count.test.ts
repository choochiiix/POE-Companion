import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countNonIdolEquipmentAugments, mapNonIdolAugmentResistance } from '../poe2/equipment-augment-count.ts';

test('Idolatry counts occupied non-Idol sockets in active equipment', () => {
  const entries = JSON.parse(readFileSync(
    new URL('../../renderer/public/poe2/augments/index.json', import.meta.url), 'utf8',
  )).entries as { id: string; name: string; type: string }[];
  const id = (type: string) => entries.find(entry => entry.type === type)!.id;
  const active = [
    { sockets: [{ id: id('Rune') }, null, { id: id('Idol') }] },
    { sockets: [{ id: id('Soul Core') }, { id: id('Rune') }] },
  ];
  assert.deepEqual(countNonIdolEquipmentAugments(active, entries), { count: 3, known: true });
  assert.deepEqual(countNonIdolEquipmentAugments([], entries), { count: 0, known: true });
  assert.deepEqual(countNonIdolEquipmentAugments([{ sockets: [{ id: 'missing' }] }], entries),
    { count: 0, known: false });
  assert.deepEqual(countNonIdolEquipmentAugments(active, undefined), { count: 0, known: false });
  assert.deepEqual(countNonIdolEquipmentAugments([
    { pobReference: { socketLayout: [{ kind: 'S', occupant: entries.find(e => e.type === 'Rune')!.name }] } },
  ], entries), { count: 1, known: true });
  assert.equal(countNonIdolEquipmentAugments([
    { pobReference: { socketLayout: [{ kind: 'S', occupant: 'Unknown rune' }] } },
  ], entries).known, false);
});

test('Idolatry resistance is a flat penalty to each elemental resistance per augment', () => {
  const line = '-4% to all Elemental [Resistances] per non-[Idol] [Augment] in your [Equipment]';
  const mods = mapNonIdolAugmentResistance(line, 'passive:56489', 3)!;
  assert.deepEqual(mods.map(mod => [mod.stat, mod.kind, mod.value]), [
    ['fireResistance', 'BASE', -12], ['coldResistance', 'BASE', -12], ['lightningResistance', 'BASE', -12],
  ]);
  assert.equal(mapNonIdolAugmentResistance(line, 'passive:56489', 0)?.[0]?.value, -0);
  assert.equal(mapNonIdolAugmentResistance(line, 'passive:56489', null), undefined);
  assert.equal(mapNonIdolAugmentResistance(line, 'passive:56489', -1), undefined);
  assert.equal(mapNonIdolAugmentResistance(line + ' while moving', 'passive:56489', 3), undefined);
});
