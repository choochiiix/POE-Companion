import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { isNonHitSupportEffect, resolveSupportDamageEffect, resolveSupportGainEffect } from './support-damage-effects.ts';

test('gain and penetration require matching source scope and value', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const first = (name: string) => gems.find((g: { name: string }) => g.name === name)
    .skillDefinitions[0].statSets[0].staticLines[0];
  const cold = first('Cold Attunement');
  assert.deepEqual(resolveSupportGainEffect(cold, 'cold'), { kind: 'gain', from: 'all', to: 'cold', value: 25 });
  assert.equal(resolveSupportGainEffect({ ...cold, text: cold.text + ' while moving' }, 'cold'), undefined);
  assert.equal(resolveSupportGainEffect({ ...cold, valuesById: { [cold.sourceIds[0]]: 30 } }, 'cold'), undefined);
  assert.deepEqual(resolveSupportGainEffect(first('Elemental Penetration'), 'pen'), {
    kind: 'penetration', type: 'elemental', value: 30,
  });
  const source = 'non_skill_base_physical_damage_%_to_gain_as_chaos';
  assert.deepEqual(resolveSupportGainEffect({
    text: 'Supported Skills Gain 40% of Physical Damage as Extra Chaos Damage',
    sourceIds: [source], valuesById: { [source]: 40 },
  }, 'extra'), { kind: 'gain', from: 'physical', to: 'chaos', value: 40 });
});

test('Heavy Projectiles applies only to unambiguous projectile hits', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const line = gems.find((g: { name: string }) => g.name === 'Heavy Projectiles II')
    .skillDefinitions[0].statSets[0].staticLines[0];
  assert.deepEqual(resolveSupportDamageEffect(line, 'heavy', ['Attack', 'Projectile']),
    [{ id: 'heavy', stat: 'damage', kind: 'MORE', value: 15 }]);
  assert.equal(resolveSupportDamageEffect(line, 'heavy', ['Attack', 'Melee']), undefined);
  assert.equal(resolveSupportDamageEffect(line, 'heavy', ['Attack', 'Projectile', 'Area']), undefined);
});

test('secondary ailment clauses retain their independent source validation', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const name of ['Deadly Poison I', 'Deep Cuts I', 'Swift Affliction I', 'Pin']) {
    const lines = gems.find((g: { name: string }) => g.name === name)
      .skillDefinitions.find((d: { supportRules?: unknown }) => d.supportRules).statSets[0].staticLines;
    const line = lines.find((item: Parameters<typeof isNonHitSupportEffect>[0]) => isNonHitSupportEffect(item));
    assert.ok(line, name);
    assert.equal(isNonHitSupportEffect({ ...line, text: line.text + ' while moving' }), false);
  }
});

test('secondary resource, movement and delay clauses validate their own source units', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const name of ['Extraction', 'Deliberation', 'Overextend', 'Short Fuse II']) {
    const lines = gems.find((g: { name: string }) => g.name === name)
      .skillDefinitions.find((d: { supportRules?: unknown }) => d.supportRules).statSets[0].staticLines;
    const line = lines.find((item: Parameters<typeof isNonHitSupportEffect>[0]) => isNonHitSupportEffect(item));
    assert.ok(line, name);
    assert.equal(isNonHitSupportEffect({ ...line, text: line.text + ' while moving' }), false);
    assert.equal(isNonHitSupportEffect({ ...line, valuesById: { [line.sourceIds[0]]: -999 } }), false);
  }
});
import { resolveSupportEffect } from './support-effects.ts';

test('source identity, value and selected delivery determine scoped support damage', () => {
  const area = { text: 'Supported Skills deal 30% more Area Damage',
    sourceIds: ['support_area_concentrate_area_damage_+%_final'],
    valuesById: { 'support_area_concentrate_area_damage_+%_final': 30 } };
  assert.deepEqual(resolveSupportDamageEffect(area, 'a', ['Spell', 'Area']),
    [{ id: 'a', stat: 'damage', kind: 'MORE', value: 30 }]);
  assert.deepEqual(resolveSupportDamageEffect(area, 'a', ['Spell']), []);
  assert.equal(resolveSupportDamageEffect({ ...area, text: area.text.replace('30', '40') }, 'a', ['Area']), undefined);
  assert.equal(resolveSupportDamageEffect({ ...area, sourceIds: ['conditional_area'] }, 'a', ['Area']), undefined);
  const melee = { text: 'Supported Skills deal 35% more Melee Physical Damage',
    sourceIds: ['support_melee_physical_damage_+%_final'],
    valuesById: { 'support_melee_physical_damage_+%_final': 35 } };
  assert.equal(resolveSupportDamageEffect(melee, 'm', ['Melee'])?.[0]?.stat, 'physicalDamage');
  assert.deepEqual(resolveSupportDamageEffect(melee, 'm', ['Melee', 'Travel']), []);
});

test('pinned Heavy Swing applies to Armour Breaker but not the Travel hit of Skewer', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const find = (name: string) => gems.find((gem: { name: string }) => gem.name === name);
  const support = find('Heavy Swing').skillDefinitions[0].statSets[0].staticLines;
  const armourTypes = find('Armour Breaker').skillDefinitions[0].types;
  const skewerTypes = find('Skewer').skillDefinitions[0].types;
  assert.equal(resolveSupportDamageEffect(support[0], 'heavy', armourTypes)?.[0]?.value, 35);
  assert.deepEqual(resolveSupportDamageEffect(support[0], 'heavy', skewerTypes), []);
  for (const types of [armourTypes, skewerTypes]) {
    assert.equal(types.includes('Attack'), true);
    assert.equal(resolveSupportEffect(support[1], 'heavy')?.[0]?.value, -10);
  }
});

test('scoped damage uses the signed source value and rejects changed or mismatched semantics', () => {
  const source = 'support_area_concentrate_area_damage_+%_final';
  const line = { text: 'Supported Skills deal 12% less Area Damage',
    sourceIds: [source], valuesById: { [source]: -12 } };
  assert.deepEqual(resolveSupportDamageEffect(line, 'area', ['Attack', 'Area']),
    [{ id: 'area', stat: 'damage', kind: 'MORE', value: -12 }]);
  assert.deepEqual(resolveSupportDamageEffect(line, 'area', ['Attack']), []);
  assert.equal(resolveSupportDamageEffect({ ...line, valuesById: { [source]: 12 } }, 'area', ['Area']), undefined);
  assert.equal(resolveSupportDamageEffect({ ...line, text: line.text.replace('Area', 'Melee Physical') }, 'area', ['Melee']), undefined);
  assert.equal(resolveSupportDamageEffect({ ...line, sourceIds: [source, 'other'] }, 'area', ['Area']), undefined);
});

test('non-hit classification validates actual source lines independently of their siblings', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines = (name: string) => gems.find((gem: { name: string }) => gem.name === name)
    .skillDefinitions[0].statSets[0].staticLines;
  assert.equal(isNonHitSupportEffect(lines('Concentrated Area')[1]), true);
  assert.equal(isNonHitSupportEffect(lines('Concentrated Area')[0]), false);
  assert.equal(isNonHitSupportEffect(lines('Poison I')[0]), true);
  assert.equal(lines('Acrimony').some(isNonHitSupportEffect), true);
  assert.equal(lines('Pin').some(isNonHitSupportEffect), true);
  const ballistics = lines('Ballistics');
  assert.equal(isNonHitSupportEffect(ballistics[0]), true);
  assert.equal(isNonHitSupportEffect(ballistics[1]), false);
  const area = lines('Concentrated Area')[1];
  assert.equal(isNonHitSupportEffect({ ...area, text: area.text + ' while Shocking' }), false);
  assert.equal(isNonHitSupportEffect({ ...area, valuesById: { [area.sourceIds[0]]: 50 } }), false);
});

test('pinned suppression effects remove only the specified hit component', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines = (name: string) => gems.find((gem: { name: string }) => gem.name === name)
    .skillDefinitions[0].statSets[0].staticLines;
  const cannotCrit = lines('Controlled Destruction').find((line: { sourceIds: string[] }) =>
    line.sourceIds[0] === 'global_cannot_crit');
  assert.deepEqual(resolveSupportDamageEffect(cannotCrit, 'crit', ['Spell']),
    [{ id: 'crit', stat: 'critChance', kind: 'MORE', value: -100 }]);
  const brutal = lines('Pure Brutality');
  for (const [source, stat] of [['base_deal_no_chaos_damage', 'chaosDamage'],
    ['deal_no_elemental_damage', 'elementalDamage']]) {
    const line = brutal.find((item: { sourceIds: string[] }) => item.sourceIds[0] === source);
    assert.deepEqual(resolveSupportDamageEffect(line, 'suppression', ['Attack']),
      [{ id: 'suppression', stat, kind: 'MORE', value: -100 }]);
    assert.equal(resolveSupportDamageEffect({ ...line, valuesById: { [source!]: 0 } }, 'x', []), undefined);
  }
});

test('delivery suppression requires an unambiguous selected hit', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const line = gems.find((gem: { name: string }) => gem.name === 'Retreat III')
    .skillDefinitions[0].statSets[0].staticLines.find((item: { sourceIds: string[] }) =>
      item.sourceIds[0] === 'support_retreating_assault_melee_damage_+%_final');
  assert.deepEqual(resolveSupportDamageEffect(line, 'r', ['Attack', 'Melee']),
    [{ id: 'r', stat: 'damage', kind: 'MORE', value: -100 }]);
  assert.deepEqual(resolveSupportDamageEffect(line, 'r', ['Attack', 'Projectile']), []);
  assert.equal(resolveSupportDamageEffect(line, 'r', ['Attack', 'Melee', 'Projectile']), undefined);
  assert.equal(resolveSupportDamageEffect(line, 'r', ['Attack', 'Melee', 'Travel']), undefined);
});

test('Heft resolves the pinned maximum physical hit stat without scaling the minimum', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const line = gems.find((gem: { name: string }) => gem.name === 'Heft')
    .skillDefinitions[0].statSets[0].staticLines[0];
  assert.deepEqual(resolveSupportDamageEffect(line, 'heft', ['Attack']),
    [{ id: 'heft', stat: 'physicalDamage', kind: 'MORE', value: 30, damageEndpoint: 'maximum' }]);
  assert.equal(resolveSupportDamageEffect({ ...line, valuesById: { [line.sourceIds[0]]: 40 } }, 'heft', ['Attack']), undefined);
});
