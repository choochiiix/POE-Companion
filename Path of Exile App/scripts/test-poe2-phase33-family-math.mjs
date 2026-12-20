import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolvePoe2Item } from '../calculation-engine/poe2/equipment.ts';
import { calculatePoe2 } from '../calculation-engine/poe2/engine.ts';
import { poe2Rules } from '../calculation-engine/poe2/rules.ts';
import { mapScopedStatLine } from '../calculation-engine/poe2/scoped-stat-lines.ts';

const read = path => JSON.parse(readFileSync(new URL('../renderer/public/poe2/' + path, import.meta.url)));
const items = read('items/items.json');
const tree = read('tree/tree.json');
const skills = read('skills/data.json');

test('pinned local cold and lightning rolls produce independent weapon ranges', () => {
  for (const [type, id] of [['cold', 'LocalAddedColdDamage1'], ['lightning', 'LocalAddedLightningDamage1']]) {
    const mod = items.mods.find(m => m.id === id);
    const base = items.bases.find(b => b.modPool?.includes(id) && b.availability === 'released' &&
      !b.tags.includes('not_for_sale') && b.baseStats.physical_damage_min > 0);
    assert.ok(mod && base, id);
    const stats = mod.stats.map(s => ({ id: s.id, value: s.min }));
    assert.deepEqual(stats.map(s => s.id).sort(), [
      'local_maximum_added_' + type + '_damage', 'local_minimum_added_' + type + '_damage',
    ]);
    const item = resolvePoe2Item({ sourceId: base.id, slot: 'main-hand',
      baseStats: { physicalDamageMin: base.baseStats.physical_damage_min,
        physicalDamageMax: base.baseStats.physical_damage_max },
      explicit: [{ id, text: mod.text, stats }] });
    assert.deepEqual(item.damage[type], {
      min: stats.find(s => s.id.includes('minimum')).value,
      max: stats.find(s => s.id.includes('maximum')).value,
    });
    assert.deepEqual(item.diagnostics, []);
  }
});

test('pinned weapon physical range receives quality once', () => {
  const base = items.bases.find(b => b.availability === 'released' && !b.tags.includes('not_for_sale') &&
    b.baseStats.physical_damage_min > 0);
  const min = base.baseStats.physical_damage_min, max = base.baseStats.physical_damage_max;
  const input = { sourceId: base.id, slot: 'main-hand',
    baseStats: { physicalDamageMin: min, physicalDamageMax: max } };
  assert.deepEqual(resolvePoe2Item({ ...input, quality: 20 }).damage.physical,
    { min: Math.round(min * 1.2), max: Math.round(max * 1.2) });
  assert.deepEqual(resolvePoe2Item({ ...input, quality: 20, alreadyRolled: true }).damage.physical, { min, max });
});

test('pinned sceptre local Spirit roll scales the base only', () => {
  const mod = items.mods.find(m => m.id === 'LocalIncreasedSpiritPercent1');
  const base = items.bases.find(b => b.modPool?.includes(mod.id) && b.baseStats.spirit > 0);
  assert.ok(base);
  const stat = mod.stats[0];
  assert.equal(stat.id, 'local_spirit_+%');
  for (const value of [stat.min, stat.max]) {
    const item = resolvePoe2Item({ sourceId: base.id, slot: 'off-hand', quality: 20,
      baseStats: { spirit: base.baseStats.spirit },
      explicit: [{ id: mod.id, text: mod.text, stats: [{ id: stat.id, value }] }] });
    assert.equal(item.properties.spirit, Math.round(base.baseStats.spirit * (1 + value / 100)));
    assert.deepEqual(item.diagnostics, []);
  }
});

test('pinned bow passive applies only to the matching attack context', () => {
  const node = tree.nodes['8573'];
  const text = node.stats.find(s => /Damage with Bows$/.test(s));
  assert.ok(text);
  const context = { skillId: 'selected', kind: 'attack', weaponClass: 'Bow' };
  const mapped = mapScopedStatLine(text, '8573', context);
  assert.equal(mapped?.length, 1);
  assert.equal(mapped[0].value, Number(text.match(/^([\d]+)%/)[1]));
  assert.deepEqual(mapScopedStatLine(text, '8573', { ...context, weaponClass: 'Sword' }), []);
  assert.deepEqual(mapScopedStatLine(text, '8573', { ...context, kind: 'spell' }), []);
  assert.equal(mapScopedStatLine(text, '8573', { ...context, weaponClass: undefined }), undefined);
});

test('reservation arithmetic combines flat and multiplicative support inputs', () => {
  // Analytical engine boundary test. These values do not establish that a
  // particular support's generic cost multiplier applies to Spirit.
  const support = skills.gems.find(g => g.id === 'Metadata/Items/Gem/SupportGemAbidingHex');
  assert.equal(support?.skillDefinitions[0]?.supportRules?.costMultiplier, 100);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { spirit: 100 }, sources: [],
    reservationGroups: [{ sourceId: 'group', skillId: 'persistent', level: 1, weaponSet: 1,
      enabled: true, persistent: true, baseSpirit: 20,
      supports: [{ id: support.id, level: 1, multiplier: 1 },
        { id: 'analytical-flat', level: 1, addedSpirit: 5 },
        { id: 'analytical-more', level: 1, multiplier: 1.2 }] }] });
  assert.equal(result.reservation.groups[0].cost, 30);
});
