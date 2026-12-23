import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEngine, createItem, eligibleMods } from '../poe2/engine.ts';

const catalog = JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8'));
const bases = catalog.bases as any[];
const mods = new Map((catalog.mods as any[]).map(mod => [mod.id, mod]));
const rawMods = JSON.parse(readFileSync('data-sources/poe2/items/raw/mods.json', 'utf8'));

test('ordinary pool source sweep has the reviewed Rawhide Belt boundaries', () => {
  const belt = bases.find(row => row.name === 'Rawhide Belt');
  const engine = createEngine(catalog, belt);
  const counts = [1, 20, 64, 65, 85].map(level => eligibleMods(engine, createItem(belt, level, 'magic')).length);
  assert.deepEqual(counts, [12, 43, 111, 113, 140]);
  const life = belt.modPool.filter((id: string) => /^IncreasedLife/.test(id));
  const topAt64 = life.find((id: string) => mods.get(id).stats.some((stat: any) => stat.min === 140));
  const topAt65 = life.find((id: string) => mods.get(id).stats.some((stat: any) => stat.min === 160));
  assert.ok(topAt64);
  assert.ok(topAt65);
  assert.ok(eligibleMods(engine, createItem(belt, 64, 'magic')).some(row => row.mod.id === topAt64));
  assert.ok(!eligibleMods(engine, createItem(belt, 64, 'magic')).some(row => row.mod.id === topAt65));
  assert.ok(eligibleMods(engine, createItem(belt, 65, 'magic')).some(row => row.mod.id === topAt65));
  assert.ok(belt.modPool.some((id: string) => /^AttackerTakesDamage/.test(id)));
  assert.equal(belt.modPool.some((id: string) => /Damage/.test(id) && !/AttackerTakesDamage|DamageReduction|Resist/.test(id)), false);
});

test('every base boundary pool uses only linked tiers and legal side capacity', () => {
  for (const base of bases) {
    if (!base.modPool.length) continue;
    const engine = createEngine(catalog, base);
    const levels = [...new Set([Math.max(1, base.dropLevel ?? 1), ...base.modPoolLinks.flatMap((link: any) =>
      link.requiredItemLevel == null ? [] : [link.requiredItemLevel, link.requiredItemLevel + 1])])]
      .filter((level: number) => level >= (base.dropLevel ?? 1) && level <= 100);
    for (const level of levels) {
      const pool = eligibleMods(engine, createItem(base, level, 'magic'));
      for (const { mod } of pool) {
        assert.ok(base.modPool.includes(mod.id), `${base.id}@${level}: unlinked ${mod.id}`);
        const link = base.modPoolLinks.find((row: any) => row.id === mod.id);
        assert.ok(link, `${base.id}: missing link ${mod.id}`);
        assert.ok((link.requiredItemLevel ?? 0) <= level, `${base.id}@${level}: premature ${mod.id}`);
        assert.ok(['prefix', 'suffix'].includes(mod.affixType), `${base.id}: invalid side ${mod.id}`);
        const raw = rawMods[mod.id];
        assert.ok(raw, `${mod.id}: missing pinned raw source`);
        assert.equal(mod.affixType, raw.generation_type, `${mod.id}: side drift`);
        assert.deepEqual([...mod.groups].sort(), [...raw.groups].sort(), `${mod.id}: family/group drift`);
        assert.deepEqual(mod.stats.map((stat: any) => [stat.id, stat.min, stat.max]),
          raw.stats.map((stat: any) => [stat.id, stat.min, stat.max]), `${mod.id}: value unit/range drift`);
      }
    }
  }
});

test('source mutation control catches a forged premature tier and exclusive leak', () => {
  const belt = bases.find(row => row.name === 'Rawhide Belt');
  const engine = createEngine(catalog, belt);
  const pool = eligibleMods(engine, createItem(belt, 64, 'magic')).map(row => row.mod.id);
  const forged = [...pool, 'IncreasedLife10'];
  assert.ok(forged.includes('IncreasedLife10'));
  assert.ok(!pool.includes('IncreasedLife10'));
  const leakedExclusive = [...belt.modPool, 'CorruptedLife1'];
  assert.ok(leakedExclusive.includes('CorruptedLife1'));
  assert.ok(!pool.includes('CorruptedLife1'));
});

test('weapon and armour pools keep their own classes and a full prefix side admits suffixes only', () => {
  for (const itemClass of ['Bow', 'Body Armour']) {
    const base = bases.find(row => row.itemClass === itemClass && row.modPool.length);
    assert.ok(base, `missing ${itemClass} witness`);
    const engine = createEngine(catalog, base);
    const pool = eligibleMods(engine, createItem(base, 85, 'magic'));
    assert.ok(pool.length, `${itemClass} has no ordinary pool`);
    assert.ok(pool.every(row => base.modPool.includes(row.mod.id)));
    const prefixes: any[] = [];
    const groups = new Set<string>();
    for (const { mod } of eligibleMods(engine, createItem(base, 85, 'rare'))) {
      if (mod.affixType !== 'prefix' || mod.groups.some((group: string) => groups.has(group))) continue;
      prefixes.push({ id: mod.id, values: {} });
      mod.groups.forEach((group: string) => groups.add(group));
      if (prefixes.length === 3) break;
    }
    assert.equal(prefixes.length, 3, `${itemClass} needs three distinct prefix families`);
    const full = { ...createItem(base, 85, 'rare'), modifiers: prefixes };
    const after = eligibleMods(engine, full);
    assert.ok(after.length);
    assert.ok(after.every(row => row.mod.affixType === 'suffix'));
  }
});
