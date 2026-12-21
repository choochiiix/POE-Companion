import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { isProfanityCorpseConsumption, resolveCorpseConditionalDamage } from './phase33-corpse-conditional-damage.ts';
import { resolveGroupSupports } from './phase33-group-support-resolution.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string) => catalog.gems.find((entry: { name: string }) => entry.name === name);

test('Profanity and Pervasive Profanity use the actual consumed corpse count', () => {
  for (const [name, count, value] of [['Profanity', 1, 30], ['Pervasive Profanity', 3, 15]] as const) {
    const [consume, damage] = gem(name).skillDefinitions[0].statSets[0].staticLines;
    assert.equal(isProfanityCorpseConsumption(consume), true);
    assert.equal(isProfanityCorpseConsumption({ ...consume, text: consume.text + ' nearby' }), false);
    assert.equal(resolveCorpseConditionalDamage(damage, 'p', ['Spell'], {}), undefined);
    assert.deepEqual(resolveCorpseConditionalDamage(damage, 'p', ['Spell'], { corpsesConsumedOnUse: 0 }), []);
    assert.deepEqual(resolveCorpseConditionalDamage(damage, 'p', ['Spell'], { corpsesConsumedOnUse: count }),
      [{ id: 'p', stat: 'chaosDamage', kind: 'MORE', value }]);
  }
});

test('Profanity supports a compatible direct spell', () => {
  const active = gem('Fireball');
  for (const name of ['Profanity', 'Pervasive Profanity']) {
    assert.equal(resolveGroupSupports(active, active.skillDefinitions[0].id,
      [{ instanceId: name, gem: gem(name), level: 1, quality: 0 }], catalog.skillTypes).state, 'eligible');
  }
});
