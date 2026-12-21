import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapRuneforgingWard } from '../poe2/runeforging-scaling.ts';

test('Runeforging uses resolved local body armour ratings in complete groups', () => {
  const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const lines = tree.nodes['15622'].stats as string[];
  const mods = lines.flatMap((line, index) => mapRuneforgingWard(line, `runeforging:${index}`) ?? []);
  assert.equal(mods.length, 2);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { ward: 0 }, sources: [
    { id: 'body', kind: 'equipment', equipmentClass: 'Body Armour', defenceKnown: true, modifiers: [
      { id: 'armour', stat: 'armour', kind: 'BASE', value: 202, equipmentDefence: { itemId: 'body', itemClass: 'Body Armour' } },
      { id: 'evasion', stat: 'evasion', kind: 'BASE', value: 103, equipmentDefence: { itemId: 'body', itemClass: 'Body Armour' } },
      { id: 'es', stat: 'energyShield', kind: 'BASE', value: 52, equipmentDefence: { itemId: 'body', itemClass: 'Body Armour' } },
    ] },
    { id: 'tree', kind: 'passive', modifiers: [...mods, { id: 'global', stat: 'armour', kind: 'INC', value: 100 }] },
  ] });
  assert.equal(result.resources.ward.value, 81);
  assert.equal(mapRuneforgingWard(lines[1] + ' while moving', 'unknown'), undefined);
});
