import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createEngine, createItem, eligibleMods, parseCatalog, validateItem, validRoll, withWorkshopTargets,
} from '../crafting-engine/poe2/engine.ts';
import { emitWorkshopFile } from './poe2-workshop-output.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(root, 'docs/POE2-WORKSHOP-POOLS.json');
const read = async file => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const domain = {
  Jewel: 'misc', Map: 'area', TowerAugmentation: 'tablet', Relic: 'sanctum_relic',
  LifeFlask: 'flask', ManaFlask: 'flask', UtilityFlask: 'flask',
};
const magicOnly = new Set(['LifeFlask', 'ManaFlask', 'UtilityFlask', 'Relic', 'TowerAugmentation']);
const noAffixes = new Set(['Active Skill Gem', 'Meta Skill Gem', 'ExpeditionLogbook', 'Expedition2Logbooks']);

// Independent oracle. Only pinned raw records, exact metadata IDs and the advertised
// target rules enter expected pools. An engine result never seeds the next expectation.
export function assertPool(expected, actual, label) {
  const seen = new Set();
  for (const { mod } of actual) {
    if (!expected.has(mod.id)) throw Error(label + ': leaked modifier ' + mod.id);
    if (seen.has(mod.id)) throw Error(label + ': duplicate modifier ' + mod.id);
    seen.add(mod.id);
  }
  if (seen.size !== expected.size) {
    throw Error(label + ': missing modifier ' + [...expected].find(id => !seen.has(id)));
  }
}

function rawLinks(pool, mods) {
  const result = new Map();
  for (const side of ['prefix', 'suffix']) {
    for (const [family, tiers] of Object.entries(pool?.mods?.[side] ?? {})) {
      for (const [id, level] of Object.entries(tiers)) {
        assert.ok(!result.has(id) && Number.isInteger(level) && level > 0, id);
        const source = mods[id];
        assert.equal(source.generation_type, side, id);
        result.set(id, { id, level, side, family, source, conflicts: [...source.groups, family] });
      }
    }
  }
  return result;
}
function matching(candidates, tags, chosen, capacity) {
  const full = {};
  const conflicts = new Set();
  const currentTags = new Set(tags);
  for (const record of chosen) {
    full[record.side] = (full[record.side] ?? 0) + 1;
    for (const group of record.conflicts) conflicts.add(group);
    for (const tag of record.source.adds_tags) currentTags.add(tag);
  }
  return candidates.filter(candidate => {
    if (full[candidate.side] >= capacity || candidate.conflicts.some(g => conflicts.has(g))) return false;
    for (const { tag, weight } of candidate.source.spawn_weights) {
      if (tag === 'default' || currentTags.has(tag)) return weight > 0;
    }
    return false;
  });
}
const roll = (record, bound) => ({
  id: record.id,
  values: Object.fromEntries(record.source.stats.map(stat => [stat.id, bound(stat.min, stat.max)])),
});
function assertDefinition(raw, normalized) {
  const { source, id, side } = raw;
  assert.equal(normalized.id, id);
  assert.equal(normalized.affixType, side, id);
  assert.equal(normalized.domain, source.domain, id);
  assert.deepEqual(normalized.groups, source.groups, id);
  assert.deepEqual(normalized.spawnWeights, source.spawn_weights, id);
  assert.deepEqual(normalized.stats, source.stats.map(({ id, min, max }) => ({ id, min, max })), id);
  assert.ok(validRoll(normalized, roll(raw, Math.min)) && validRoll(normalized, roll(raw, Math.max)), id);
  for (const stat of source.stats) {
    for (const value of [Math.min(stat.min, stat.max) - 1, Math.max(stat.min, stat.max) + 1]) {
      const changed = roll(raw, Math.min);
      changed.values[stat.id] = value;
      assert.ok(!validRoll(normalized, changed), id + ': illegal ' + stat.id);
    }
  }
}

function filledStates(engine, candidates, tags, rarity, capacity) {
  const chosen = [];
  let checks = 0;
  while (true) {
    const expected = matching(candidates, tags, chosen, capacity);
    const item = {
      ...createItem(engine.base, 100, rarity),
      modifiers: chosen.map((link, i) => roll(link, i % 2 ? Math.max : Math.min)),
      ...(chosen.length && rarity === 'rare' ? { fracturedId: chosen[0].id } : {}),
    };
    const label = engine.base.id + ' ' + rarity + ' x' + chosen.length;
    assert.equal(validateItem(engine, item), null, label);
    assertPool(new Set(expected.map(record => record.id)), eligibleMods(engine, item), label);
    checks++;
    if (!expected.length) {
      const locked = { ...item, special: { corrupted: true } };
      assertPool(new Set(), eligibleMods(engine, locked), label + ' corrupted');
      return checks + 1;
    }
    // Fill a side before crossing to the other, testing group, side and count exclusions.
    chosen.push(expected.find(row => row.side === 'prefix') ?? expected[0]);
    assert.ok(chosen.length <= 2 * capacity, label);
  }
}

export async function generateReport() {
  const [items, targets, bases, mods, buckets] = await Promise.all([
    read('renderer/public/poe2/items/items.json'), read('renderer/public/poe2/crafting/targets.json'),
    read('data-sources/poe2/items/raw/base_items.json'), read('data-sources/poe2/items/raw/mods.json'),
    read('data-sources/poe2/items/raw/mods_by_base.json'),
  ]);
  const catalog = withWorkshopTargets(parseCatalog(items), targets);
  const pools = new Map();
  for (const bucket of Object.values(buckets)) for (const pool of Object.values(bucket)) {
    for (const id of pool.bases) {
      assert.ok(!pools.has(id), 'Ambiguous raw pool ' + id);
      pools.set(id, pool);
    }
  }
  const checked = new Set();
  const rows = [];
  for (const base of catalog.bases) {
    const id = base.id;
    const source = bases[id];
    const engine = createEngine(catalog, base);
    const raw = rawLinks(pools.get(id), mods);
    const itemClass = base.itemClass;
    if (noAffixes.has(itemClass)) {
      assert.equal(base.modPool.length, 0, id);
      assertPool(new Set(), eligibleMods(engine, createItem(base, 100)), id);
      for (const state of ['magic', 'rare']) assert.throws(() => createItem(base, 100, state), /crafting state/);
      rows.push({ id, itemClass, linked: 0, sourceLinks: raw.size, levels: 0, intervals: 0, stateChecks: 3 });
      continue;
    }

    assert.equal(source.item_class, itemClass, id);
    assert.equal(source.release_state, 'released', id);
    const tags = list => [...new Set(list.filter(tag => tag !== 'default'))].sort();
    assert.deepEqual(tags(base.tags), tags(source.tags), id);
    assert.equal(raw.size, base.modPool.length, id);
    for (const link of base.modPoolLinks) {
      const record = raw.get(link.id);
      assert.ok(record && record.level === link.requiredItemLevel && link.family === record.family &&
        link.affixType === record.side, id + ': source link mismatch ' + link.id);
      if (!checked.has(link.id)) {
        assertDefinition(record, engine.byId.get(link.id));
        checked.add(link.id);
      }
    }
    const candidates = [...raw.values()].filter(r => !r.source.is_essence_only &&
      r.source.domain === (domain[itemClass] ?? 'item'));
    const start = Math.max(1, base.dropLevel ?? 1);
    if (start > 1) assert.throws(() => createItem(base, start - 1), /drop level/);
    const states = magicOnly.has(itemClass) ? ['magic'] : ['magic', 'rare'];
    if (states.length === 1) assert.throws(() => createItem(base, 100, 'rare'), /crafting state/);
    const ordered = matching(candidates, source.tags, [], 1).sort((a, b) => a.level - b.level);
    const expected = new Set();
    let stateChecks = 0;
    let intervals = 0;
    for (let level = start; level <= 100; level++) {
      const before = expected.size;
      while (ordered[expected.size]?.level <= level) expected.add(ordered[expected.size].id);
      if (level === start || before !== expected.size) intervals++;
      for (const rarity of states) {
        assertPool(expected, eligibleMods(engine, createItem(base, level, rarity)),
          id + ' ' + rarity + '@' + level);
        stateChecks++;
      }
    }
    for (const rarity of states) {
      const capacity = rarity === 'magic' ? 1 : itemClass === 'Jewel' ? 2 : 3;
      stateChecks += filledStates(engine, candidates, source.tags, rarity, capacity);
    }
    rows.push({ id, itemClass, linked: base.modPool.length, sourceLinks: raw.size, start,
      levels: 101 - start, intervals, stateChecks, naturalAt100: expected.size });
  }

  const belt = catalog.bases.find(base => base.name === 'Rawhide Belt');
  const beltEngine = createEngine(catalog, belt);
  const beltCounts = [1, 20, 64, 65, 85].map(level => {
    const records = eligibleMods(beltEngine, createItem(belt, level, 'magic'));
    return { level, count: records.length };
  });
  assert.deepEqual(beltCounts.map(x => x.count), [12, 43, 111, 113, 140]);
  const forbiddenDamageCandidates = belt.modPool.filter(id => /Damage/.test(id) &&
    !/AttackerTakesDamage|DamageReduction|Resist/.test(id));
  assert.deepEqual(forbiddenDamageCandidates, []);
  const thorns = belt.modPool.filter(id => /^AttackerTakesDamage/.test(id));
  assert.ok(thorns.length);
  const lifeTiers = belt.modPoolLinks.filter(link => /^IncreasedLife/.test(link.id))
    .map(({ id, requiredItemLevel: level }) => ({ id, level, stats: mods[id].stats }));
  const sum = key => rows.reduce((total, row) => total + row[key], 0);
  return {
    schemaVersion: 2,
    source: { patch: catalog.patch, revision: items.source.revision,
      rawBaseCount: Object.keys(bases).length, rawModCount: Object.keys(mods).length },
    summary: { bases: rows.length, equipmentBases: items.bases.length, linkedMods: sum('linked'),
      distinctDefinitions: checked.size, intervals: sum('intervals'), levels: sum('levels'),
      stateChecks: sum('stateChecks'), errors: 0 },
    belt: { id: belt.id, counts: beltCounts, lifeTiers, thorns, forbiddenDamageCandidates },
    bases: rows, errors: [],
  };
}

export async function verifyReport() {
  const fresh = await generateReport();
  assert.deepEqual(await read('docs/POE2-WORKSHOP-POOLS.json'), fresh, 'Stale Workshop pools');
  return fresh;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await generateReport();
  emitWorkshopFile(outPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report.summary));
}
