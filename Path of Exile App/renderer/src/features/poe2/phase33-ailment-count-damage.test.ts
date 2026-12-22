import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveAilmentCountDamage } from './phase33-ailment-count-damage.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);

test('elemental ailment count scales the correct attack or melee modifier once', () => {
  for (const [name, stat, value] of [
    ['Elemental Confluence', 'attackDamage', 15], ['Excoriate', 'damage', 30],
  ] as const) {
    const line = gem(name).skillDefinitions[0].statSets[0].staticLines.at(-1);
    const types = ['Attack', 'Melee', 'Hit'];
    assert.equal(resolveAilmentCountDamage(line, 'x', types, {}), undefined);
    assert.deepEqual(resolveAilmentCountDamage(line, 'x', types, { enemyElementalAilmentCount: 0 }), []);
    assert.deepEqual(resolveAilmentCountDamage(line, 'x', types, { enemyElementalAilmentCount: 3 }),
      [{ id: 'x', stat, kind: 'MORE', value }]);
    assert.equal(resolveAilmentCountDamage(line, 'x', types, { enemyElementalAilmentCount: -1 }), undefined);
    assert.equal(resolveAilmentCountDamage({ ...line, text: line.text + ' while moving' }, 'x', types,
      { enemyElementalAilmentCount: 3 }), undefined);
  }
});

test('both supports link to Armour Breaker and melee bonus excludes travel', () => {
  const active = gem('Armour Breaker');
  const links = ['Elemental Confluence', 'Excoriate'].map(name =>
    ({ instanceId: name, gem: gem(name), level: 1, quality: 0 }));
  assert.equal(resolveGroupSupports(active, active.skillDefinitions[0].id, links, catalog.skillTypes).state, 'eligible');
  const line = gem('Excoriate').skillDefinitions[0].statSets[0].staticLines.at(-1);
  assert.equal(resolveAilmentCountDamage(line, 'x', ['Attack', 'Melee', 'Travel'],
    { enemyElementalAilmentCount: 1 }), undefined);
});
