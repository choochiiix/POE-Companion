import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { catalog, checkPins, read, root, keyOf, checkFresh } from './poe2-phase34-evidence.mjs';

import { sourceHeader, levelLayout } from '../calculation-engine/poe2/components/layout.ts';

checkPins();
const source = read('data-sources/poe2/skills/raw/skills.json');
const skills = catalog('skills/data');
const tables = new Map();
const headers = new Map();
const counts = { links: 0, columns: 0, terms: 0, qualityTerms: 0, staticInLevel: 0, named: 0 };
const seen = new Set();

// Align every stat to its granted effect, set, level and raw column BEFORE taking
// any subset. Nulls pad the positional format. They are not zero coefficients.
// The other export layout names a stat on the level itself (e.g. Scrap Collector).
for (const gem of skills.gems) for (const def of gem.skillDefinitions) for (const set of def.statSets) {
  const grants = gem.grantIds.filter(id => source[id]?.stat_sets?.some(t => t.id === set.id));
  assert.equal(grants.length, 1, set.id);
  const [grant] = grants;
  const record = source[grant];
  assert.equal(record.active_skill?.id ?? grant, def.id);
  const variants = record.stat_sets.filter(s => s.id === set.id);
  assert.equal(variants.length, 1);
  const table = variants[0];
  const fixed = table.static.stats ?? [];
  const values = new Map();
  const needed = new Set([...set.staticLines, ...set.levels.flatMap(r => r.statLines)]
    .flatMap(line => line.sourceIds));
  const levels = set.levels.map(r => r.level);
  assert.ok(levels.length > 0 && new Set(levels).size === levels.length);
  for (const level of set.levels) {
    const key = keyOf(gem.id, def.id, set.id, level.level);
    assert.ok(!seen.has(key), key);
    seen.add(key);
    const dynamic = table.per_level?.[level.level]?.stats ?? [];
    const point = new Map();
    for (let column = 0; column < Math.max(fixed.length, dynamic.length); column++) {
      const base = fixed[column], current = dynamic[column];
      if (base?.id && current?.id) assert.equal(base.id, current.id, key);
      const id = current?.id ?? base?.id;
      const value = current?.value ?? base?.value;
      if (!id || value == null || !needed.has(id)) continue;
      assert.ok(Number.isSafeInteger(value) && !point.has(id), key + ' ' + id);
      point.set(id, value);
      if (current?.id) counts.named++;
      if (base?.value !== undefined && current?.value !== undefined) assert.equal(base.value, current.value);
      const entry = values.get(id) ?? new Map();
      entry.set(level.level, value);
      values.set(id, entry);
    }
    for (const line of [...set.staticLines, ...level.statLines]) {
      for (const id of line.sourceIds) {
        assert.ok(point.has(id), key + ' ' + id);
        if (line.valuesById?.[id] !== undefined) assert.equal(point.get(id), line.valuesById[id], key);
        if (level.statLines.includes(line) && fixed.some(c => c?.id === id && c.value !== undefined))
          counts.staticInLevel++;
        counts.terms++;
      }
    }
  }
  const quality = [];
  for (const [normalized, pinned] of [[set.qualityLines, table.static.quality_stats ?? []],
    [set.alternateQualityLines, table.static.alt_quality_stats ?? []]]) {
    assert.equal(normalized.length, pinned.length);
    const lines = [];
    for (const [n, line] of normalized.entries()) {
      assert.deepEqual(line.valuesById, pinned[n].stats);
      assert.deepEqual(line.sourceIds, Object.keys(pinned[n].stats));
      assert.ok(Object.values(line.valuesById).every(Number.isSafeInteger));
      counts.qualityTerms += line.sourceIds.length;
      lines.push(line.valuesById);
    }
    quality.push(lines);
  }
  const columns = {};
  for (const [id, map] of values) {
    const vector = levels.map(level => map.get(level) ?? null);
    columns[id] = vector.every(v => v === vector[0]) ? vector[0] : vector;
  }
  assert.equal(Object.keys(columns).length, needed.size);
  const key = grant + '/' + set.id;
  const keys = set.levels.map(levelLayout);
  const output = [def.id, levels, columns, ...quality, keys.every(x => x === keys[0]) ? keys[0] : keys];
  const layouts = headers.get(key) ?? [];
  const signature = sourceHeader(gem, def, set);
  assert.ok(!layouts.includes(signature), 'Duplicate source layout ' + key);
  layouts.push(signature);
  headers.set(key, layouts);
  if (tables.has(key)) assert.deepEqual(tables.get(key), output, key);
  else {
    tables.set(key, output);
    counts.columns += values.size;
  }
  counts.links++;
}
// Support-level and triggered-level coordinates are separate. Resolve
// the full list of granted children before selecting their timing or cost.
const children = {};
for (const gem of skills.gems.filter(g => g.kind === 'support')) {
  for (const id of gem.grantIds) {
    const raw = source[id];
    if (!raw || raw.is_support !== false || !raw.active_skill) continue;
    const definition = gem.skillDefinitions.find(d => d.id === raw.active_skill.id);
    if (!definition) continue;
    for (const set of definition.statSets) {
      if (!tables.has(id + '/' + set.id)) continue;
      const result = { grant: id, set: set.id };
      const wards = [];
      for (const level of set.levels) {
        const dynamic = raw.per_level[level.level] ?? {};
        const ward = dynamic.costs?.Ward ?? raw.static?.costs?.Ward;
        const cooldown = dynamic.cooldown ?? raw.static?.cooldown;
        const uses = dynamic.stored_uses ?? raw.static?.stored_uses;
        // The renderer omits zero resource keys. Preserve an explicit
        // zero in the table, and keep genuinely absent costs absent.
        if (ward !== 0 || level.costs?.Ward !== undefined) assert.equal(ward, level.costs?.Ward, id);
        if (cooldown !== undefined && uses !== undefined &&
          set.levels.every(row => row.cooldownMs === cooldown && row.storedUses === uses)) {
          result.cooldown = cooldown;
          result.uses = uses;
        }
        wards.push(ward ?? null);
      }
      if (wards.every(Number.isSafeInteger)) result.ward = wards;
      (children[gem.id] ??= []).push(result);
    }
  }
}

const header = `// Generated by scripts/generate-poe2-component-columns.mjs from the pinned RePoE skill rows.
// Null means no exported value at that level. Never interpolate between rows.
type Columns = Readonly<Record<string, number | readonly (number | null)[]>>;
type Quality = readonly Readonly<Record<string, number>>[];
type Table = readonly [definition: string, levels: readonly number[], stats: Columns, quality: Quality, additional: Quality, rows: string | readonly string[], headers: readonly string[]];
export const componentColumns: Readonly<Record<string, Table>> = {\n`;
const result = header + [...tables].map(([id, tuple]) => '  ' + JSON.stringify(id) + ': ' +
  JSON.stringify([...tuple, headers.get(id)]) + ',').join('\n') + '\n};\n' +
  'interface Child { grant: string; set: string; cooldown?: number; uses?: number; ward?: readonly number[] }\n' +
  'export const supportGrants: Readonly<Record<string, readonly Child[]>> = {\n' +
  Object.entries(children).map(([id, data]) => '  ' + JSON.stringify(id) + ': ' + JSON.stringify(data) + ',').join('\n') + '\n};\n';
const path = root + 'calculation-engine/poe2/components/columns.generated.ts';
if (process.argv.includes('--write') && !process.argv.includes('--check')) writeFileSync(path, result);
else checkFresh(readFileSync(path, 'utf8'), result, path);
console.log(JSON.stringify({ ...counts, tables: tables.size, levels: seen.size }));
