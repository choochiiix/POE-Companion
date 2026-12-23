// Equipment and unique recipes. Only the explicit --import pass reads a locally staged
// PoE2DB page and its linked tooltips. Normal generation and checks are entirely offline.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const path = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8').replaceAll('\r\n', '\n');
const json = name => JSON.parse(read(name));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const check = process.argv.includes('--check');
const emit = (name, data) => {
  if (check) assert.ok(data === read(name), 'Stale Runeforging data in ' + name);
  else writeFileSync(path(name), data);
};
const table = 'data-sources/poe2/items/runeforging-table.json';
const catalog = json('renderer/public/poe2/items/items.json');
const { currencies } = json('renderer/public/poe2/currency/catalog.json');
const materials = currencies.filter(c => c.category === 'Runeforging');
const byName = Object.groupBy(catalog.bases, b => b.name);
const lore = {
  source: 'https://poe2db.tw/us/Runeforging',
  date: '2026-12-22',
  fields: 'Result, cost components with quantities, disambiguating properties on linked base tooltips',
};
const hints = [
  [/to (Fire|Cold|Lightning) Resistance$/, m => 'Implicit' + m[1] + 'Resistance'],
  [/Has 3 Sockets$/, '3Sockets'], [/Intelligence Requirement/, 'IntelligenceRequirement'],
  [/Verisium Infusion/, 'VerisiumCharges'], [/Lightning Damage Converted to Cold/, 'LightningToCold'],
  [/Extra Lightning damage per/, 'DamageAsExtraLightning'], [/to Melee Strike Range/, 'WeaponRange'],
  [/Life Recovery from/, 'LifeFlaskToRunicWard'], [/increased Runic Ward Regeneration/, 'RunicWardRegeneration'],
  [/Overflow/, 'RunicWardCanOverflow'], [/Flasks gain/, 'FlaskChargeGeneration'],
  [/increased Lightning Damage/, 'MjolnerVerisiumImplicitLightningDamage'],
  [/Lightning Skills to Chain/, 'LightningChain'], [/additional Fissure/, 'AdditionalFissures'],
  [/Freeze Buildup/, 'FreezeBuildup'], [/base damage is cold/, 'LocalColdConvert'],
  [/Maximum Cold Resistance/, 'MaxColdRes'], [/Level of all Cold/, 'ColdSkills'],
  [/increased maximum Runic Ward/, 'RunicWardPercent'], [/additional Projectiles/, 'ChanceForTwoProjectiles'],
  [/Mana Regeneration/, 'ManaRegen'], [/\+300 to maximum Runic Ward/, 'MaximumRunicWard'],
];
function tooltipFacts(url, bytes) {
  const full = bytes.toString().replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const get = re => Number(full.match(re)?.[1]);
  const stats = Object.fromEntries(Object.entries({
    armour: get(/Armour\s*: (\d+)/), energy_shield: get(/Energy Shield\s*:\s*(\d+)/),
    evasion: get(/Evasion Rating\s*: (\d+)/), ward: get(/Runic Ward\s*: (\d+)/),
    physical_damage_min: get(/Physical Damage:\s*(\d+)-/),
    physical_damage_max: get(/Physical Damage:\s*\d+-(\d+)/),
    critical_strike_chance: get(/Critical Hit Chance:\s*([\d.]+)%/) * 100,
    attack_time: Math.round(1000 / get(/Attacks per Second:\s*([\d.]+)/)),
  }).filter(([, v]) => !!v));
  const detail = full.split(/Requires: Level \d+(?: , \d+ (?:Str|Dex|Int))*/).at(-1).trim();
  const hint = hints.find(([re]) => re.test(detail));
  return { source: url.startsWith('?') ? 'https://poe2db.tw/us/hover' + url : url, sha256: digest(bytes),
    level: get(/Requires: Level (\d+)/) || undefined, stats,
    implicitHint: hint && (typeof hint[1] === 'string' ? hint[1] : hint[1](detail.match(hint[0]))) };
}

function importTable() {
  const bytes = readFileSync(path('.validation/ws-runeforging.html'));
  const parts = bytes.toString().split('<div class="col">').filter(part => part.includes('Cost: '));
  const parse = text => [...text.matchAll(/<a class="([^"]+)"[^>]*data-hover="([^"]+)"[^>]*>(.*?)<\/a>(?: <span class="itemQuantity">(\d+)<\/span>)?/gs)]
    .map(m => ({ type: m[1].split(' ')[0], url: m[2], name: m[3].replace(/<[^>]*>/g, '').trim(),
      quantity: Number(m[4] || 1) }));
  const tooltips = [];
  const linked = new Map();
  function evidence(field) {
    if (!field || byName[field.name]?.length <= 1 || !byName[field.name]) return;
    if (linked.has(field.url)) return linked.get(field.url);
    const id = tooltips.length;
    const url = field.url;
    const file = url.startsWith('?') ? 'source-' + linkedQueries.indexOf(url)
      : url.match(/\/([a-f\d]{64})$/)?.[1];
    assert.ok(file && file !== 'source--1', 'Missing tooltip file for ' + field.name);
    const facts = tooltipFacts(url, readFileSync(path('.validation/ws-hover/' + file + '.html')));
    tooltips.push(facts);
    linked.set(field.url, id);
    return id;
  }
  const queries = new Set();
  const rows = parts.map((part, i) => {
    const [result, cost] = part.split('Cost:');
    const [out] = parse(result);
    const ingredients = parse(cost.split('</div>')[0]);
    const unique = ingredients[0].type === 'UniqueItems' ? ingredients.shift().name :
      cost.includes('[DNT]') ? cost.match(/\[DNT\] ([^<]+)</)[1].trim() : undefined;
    const base = ingredients[0].type === 'whiteitem' ? ingredients.shift() : undefined;
    for (const field of [base, out]) if (field && byName[field.name]?.length > 1 && field.url.startsWith('?'))
      queries.add(field.url);
    return { row: i + 1, base, unique, out, costs: ingredients.map(c => [c.name, c.quantity]) };
  });
  const linkedQueries = [...queries];
  assert.ok(rows.length > 0);
  const records = rows.map(({row, base, unique, out, costs}) => ({
    row, from: base?.name, unique, to: out.name, costs, fromHint: evidence(base), toHint: evidence(out),
  }));
  return { ...lore, sha256: digest(bytes), tooltips, records };
}
if (process.argv.includes('--import')) {
  const facts = importTable();
  emit(table, JSON.stringify(facts, null, 2) + '\n');
}
const { tooltips, records, sha256 } = json(table);
assert.match(sha256, /^[a-f0-9]{64}$/);
assert.ok(records.length && tooltips.length);
function resolveBase(name, hintIndex) {
  if (hintIndex == null) return byName[name]?.length === 1 ? byName[name][0] : undefined;
  const hint = tooltips[hintIndex];
  let matches = (byName[name] ?? []).filter(b => (!hint.level || !b.level || b.level === hint.level) &&
    Object.entries(hint.stats).every(([k,n]) => Math.abs(b.baseStats[k] - n) <= (k === 'attack_time' ? 4 : 0)));
  if (matches.length > 1 && hint.implicitHint)
    matches = matches.filter(b => b.implicit.some(m => m.id.includes(hint.implicitHint)));
  return matches.length === 1 ? matches[0] : undefined;
}

const reachable = new Map(catalog.uniques.filter(u => u.baseId && u.explicit.length)
  .map(u => [u.id, new Set([u.baseId])]));
const valid = [];
const links = [];
const locked = [];
for (const [index, r] of records.entries()) {
  assert.equal(r.row, index + 1);
  if (r.to === 'The Triskelion Reforged' && r.costs[0][0] === 'Shattered Triskelion') {
    links.push({ row: r.row, status: 'excluded', reason: 'Encounter access, no Workshop item consumed or created.' });
    continue;
  }
  const costs = r.costs.map(([name, amount]) => {
    const material = materials.filter(c => c.name === name);
    assert.equal(material.length, 1, 'Unknown material ' + name);
    assert.ok(Number.isSafeInteger(amount) && amount > 0 && amount <= 50000, 'Invalid quantity');
    return [material[0].id, amount];
  });
  const initial = r.from && resolveBase(r.from, r.fromHint);
  const uniques = catalog.uniques.filter(u => r.unique ? u.name === r.unique : !r.from && u.name === r.to);
  assert.ok(uniques.length <= 1);
  const unique = uniques[0];
  const result = r.from ? resolveBase(r.to, r.toHint) : catalog.bases.find(x => x.id === unique?.baseId);
  assert.ok((!r.from || initial) && result, 'Unresolved row ' + r.row);
  // Brutus' Lead Sprinkler has a Verisium record and an explicit recipe, but no runeforged tag.
  assert.ok(!initial || initial.itemClass === result.itemClass && result.id.includes('Verisium') &&
    (result.tags.includes('runeforged') || result.id.endsWith('/FourOneHandMaceVerisium9')), r.to);
  const facts = { row: r.row, from: initial?.id, to: result.id, unique: unique?.id, costs };
  if (r.unique || !r.from) {
    const reason = !unique ? 'Missing pinned unique identity.' :
      !reachable.has(unique.id) ? 'Missing pinned unique base or explicit effects.' :
      initial && !reachable.get(unique.id).has(initial.id) ? 'Pinned unique base conflicts with the recipe input.' : '';
    if (reason) {
      const blocked = { ...facts, status: 'blocked', name: r.unique ?? r.to, reason };
      locked.push(blocked);
      links.push(blocked);
      continue;
    }
    reachable.get(unique.id).add(result.id);
  }
  links.push({ ...facts, status: 'matched' });
  valid.push([r.row, initial?.id ?? '', result.id, unique?.id ?? '', costs]);
}
assert.equal(new Set(valid.map(row => JSON.stringify(row.slice(1)))).size, valid.length, 'Duplicate recipes.');
assert.equal(new Set(valid.flatMap(row => row[4].map(([id]) => id))).size, materials.length);
const facts = { ...lore, sha256, patch: catalog.patch, total: links.length, matched: valid.length,
  blocked: locked.length, excluded: links.length - valid.length - locked.length,
  tooltipCount: tooltips.length,
  materials: materials.map(({ id, name }) => ({ id, name,
    matched: valid.filter(row => row[4].some(([k]) => k === id)).length,
    blocked: locked.filter(row => row.costs.some(([k]) => k === id)).length })),
  links };
emit('docs/POE2-WORKSHOP-RUNEFORGING.json', JSON.stringify(facts, null, 2) + '\n');
emit('crafting-engine/poe2/runeforging.generated.ts',
  '// Generated by scripts/poe2-workshop-runeforging.mjs. Source row, base input/output, unique, costs.\n' +
  'export const forgeRows: readonly (readonly [number, string, string, string, readonly (readonly [string, number])[]])[] = [\n' +
  valid.map(row => '  ' + JSON.stringify(row) + ',').join('\n') + '\n];\n');
console.log('Runeforging table', facts.total, 'matched', facts.matched, 'blocked', facts.blocked, 'excluded', facts.excluded);
