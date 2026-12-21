import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ballisticsDamage, resolveBallisticsLine } from './phase33-support-projectile-rules.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));

test('Ballistics source lines resolve speed and conversion separately', () => {
  const gem = catalog.gems.find((entry: { name: string }) => entry.name === 'Ballistics');
  const set = gem.skillDefinitions[0].statSets[0];
  const lines = [...set.staticLines, ...set.levels[0].statLines];
  assert.deepEqual(resolveBallisticsLine(lines[0], 'support'), {
    id: 'support', stat: 'projectileSpeed', kind: 'INC', value: 40,
  });
  assert.equal(resolveBallisticsLine(lines[1], 'support'), 'conversion');
  assert.equal(resolveBallisticsLine({ ...lines[1], text: 'Speed applies to all damage' }, 'support'), undefined);
});

test('only applicable additive speed transfers to a direct projectile skill', () => {
  const speed = [{ id: 'support', stat: 'projectileSpeed', kind: 'INC', value: 40 },
    { id: 'item', stat: 'projectileSpeed', kind: 'INC', value: -10 },
    { id: 'more', stat: 'projectileSpeed', kind: 'MORE', value: 20 }] as const;
  assert.deepEqual(ballisticsDamage(speed, ['Spell','Projectile','ProjectilesFromUser'], false, 'skill')
    ?.map(mod => [mod.skillId, mod.stat, mod.value]), [['skill','damage',40],['skill','damage',-10]]);
  assert.equal(ballisticsDamage(speed, ['Spell','Projectile','ProjectilesFromUser','Area'], false, 'skill'), undefined);
  assert.equal(ballisticsDamage(speed, ['Attack','Projectile','ProjectilesFromUser'], true, 'skill'), undefined);
});

