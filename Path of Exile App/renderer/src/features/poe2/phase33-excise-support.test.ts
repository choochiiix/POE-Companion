import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveExciseLine, resolveExciseLink } from './phase33-excise-support.ts';
import type { SkillGem } from './skills-types.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const gem = (name: string): SkillGem => catalog.gems.find((entry: { name: string }) => entry.name === name);

test('Excise validates its critical bonus and eight-second cooldown separately', () => {
  const support = gem('Excise');
  const [critical, cooldown] = support.skillDefinitions[0]!.statSets[0]!.staticLines ?? [];
  assert.deepEqual(resolveExciseLine(critical!, 'e'), {
    kind: 'modifier', modifiers: [{ id: 'e', stat: 'critChance', kind: 'MORE', value: 40 }],
  });
  assert.deepEqual(resolveExciseLine(cooldown!, 'e'), { kind: 'cooldown', value: 8000 });
  assert.equal(resolveExciseLine({ ...cooldown, text: 'Supported Skills have a Cooldown of 4 seconds' }, 'e'), undefined);
});

test('Excise links to a hit without a native cooldown', () => {
  const active = gem('Fireball');
  const result = resolveExciseLink(active, gem('Excise'), active.skillDefinitions[0]!.id, catalog.skillTypes);
  assert.equal(result?.cooldownMs, 8000);
  assert.ok(result?.effectiveTypes.includes('Cooldown'));
  const alreadyCooldown = { ...active, skillDefinitions: active.skillDefinitions.map(definition =>
    ({ ...definition, types: [...definition.types, 'Cooldown'] })) };
  assert.equal(resolveExciseLink(alreadyCooldown, gem('Excise'), active.skillDefinitions[0]!.id, catalog.skillTypes), undefined);
});
