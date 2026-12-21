import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapElementalDamageTaken } from '../poe2/elemental-damage-taken.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));

test('only the unconditional elemental reduction applies to incoming hits', () => {
  const lines: string[] = tree.nodes['58646'].stats;
  const modifiers = lines.flatMap((line, i) => mapElementalDamageTaken(line, String(i)) ?? []);
  assert.equal(modifiers.length, 1);
  assert.equal(mapElementalDamageTaken(lines[2]!, 'conditional'), undefined);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { armour: 0 },
    incomingHit: { damage: { physical: 1000, fire: 1000, cold: 1000, lightning: 1000, chaos: 1000 } },
    sources: [{ id: 'tree', kind: 'passive', modifiers: [...modifiers,
      { id: 'fire-resist', stat: 'fireResistance', kind: 'BASE', value: 50 }] }] });
  assert.equal(result.incomingHit?.byType.fire.afterDefences, 450);
  assert.equal(result.incomingHit?.byType.cold.afterDefences, 900);
  assert.equal(result.incomingHit?.byType.lightning.afterDefences, 900);
  assert.equal(result.incomingHit?.byType.physical.afterDefences, 1000);
  assert.equal(result.incomingHit?.byType.chaos.afterDefences, 1000);
});
