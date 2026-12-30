import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Poe2ReferenceData } from '../theory-data.ts';
import { buildEntries, createIndex, searchIndex, plain, withDictionary, type Filter } from './library-model.ts';
import { actions, ailments, guides } from './mechanics.ts';
import { additionalKeywords, additionalStatuses } from './updates.ts';

function read(path: string) {
  return JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path + '.json', import.meta.url), 'utf8'));
}

const data: Poe2ReferenceData = {
  theory: read('theory/index'), skills: read('skills/data'), tree: read('tree/tree'),
  catalog: read('items/items'), issues: [],
};
const nodes = Object.values(data.tree?.nodes || {});
const entries = buildEntries(data, nodes);
const byId = new Map(entries.map(entry => [entry.id, entry]));
const index = createIndex(entries);
const search = (query: string, filter: Filter = 'all') => searchIndex(index, query, filter).matches;

test('the complete catalog remains addressable without placeholders in the dictionary', () => {
  const pinned = [...data.theory!.terms, ...data.skills!.gems!, ...data.catalog!.bases!,
    ...data.catalog!.uniques!, ...nodes];
  assert.equal(pinned.length, 15580);
  assert.equal(byId.size, entries.length);
  for (const { id } of pinned) assert.ok(byId.has(id), id);
  for (const entry of entries) {
    assert.ok(entry.name.trim() && entry.definition.trim(), entry.id);
    if (!entry.internal) {
      assert.doesNotMatch(entry.definition, /\bDNT\b|no description supplied|\{\d+\}|<<|<rgb|fill me in|furryious|drop testing/i, entry.id);
    }
  }
  assert.equal(search('')[0].id, 'keyword:Ignite');
  assert.equal(search('CarlsTestCheat').length, 0);
  assert.equal(search('CarlsTestCheat', 'archive')[0].id, 'status:CarlsTestCheat');
  assert.equal(search('status:CarlsTestCheat')[0].internal, true);
  assert.equal(search('Time lost jewel')[0].id, 'keyword:TimeLostJewel');
  assert.equal(search('Grace Period')[0].id, 'status:grace_period');
});

test('actions, effects, acronyms and full identifiers have predictable matches', () => {
  for (const [query, key] of Object.entries({
    'on hit': 'Hit', triggered: 'Trigger', 'self-cast': 'Cast', 'when you use': 'Use',
    'on kill': 'Kill', consume: 'Consume', es: 'EnergyShield', DoT: 'DamageOverTime',
    'frenzy charge': 'Charges', gain: 'GainResource', bleed: 'Bleeding', crit: 'Critical',
    'damage taken': 'Take', more: 'More', 'chance to hit': 'Accuracy', supported: 'SupportGem',
    'increased': 'Increased', 'interrupt': 'Interrupt', 'immunity': 'Immune', 'nearby': 'Nearby',
  })) assert.equal(search(query)[0].id, 'keyword:' + key, query);
  assert.equal(search('Fireball', 'skill')[0].name, 'Fireball');
  assert.equal(search('Quill Rain')[0].name, 'Quill Rain');
  assert.deepEqual(new Set(search('', 'ailment').map(row => row.id.slice(8))), ailments);
  assert.deepEqual(new Set(search('', 'action').map(row => row.id.slice(8))), new Set(Object.keys(actions)));
  for (const [key, guide] of Object.entries(guides)) {
    const record = byId.get('keyword:' + key);
    assert.ok(record && !record.internal, key);
    if (guide.facts) assert.equal(guide.facts.length, 3, key);
    assert.ok(record.original, key);
  }
});

test('similar status names retain their own rules and variant IDs', () => {
  const ignition = search('Ignited', 'debuff').filter(row => row.name === 'Ignited');
  assert.equal(ignition.length, 1);
  assert.ok(ignition[0].variants?.includes('status:additional_ignite'));
  assert.equal(search('status:additional_ignite')[0].id, 'status:additional_ignite');
  const flammability = search('Flammability', 'debuff').filter(row => row.name === 'Flammability');
  assert.deepEqual(flammability.map(row => row.category).sort(), ['Debuff', 'Hex']);
  assert.match(flammability.find(row => row.category === 'Hex')!.definition, /Fire Resistance/);
  assert.match(plain(byId.get('status:poison_immunity')!.definition), /prevents poison/i);
  const alphabetical = searchIndex(index, '', 'action', true).matches;
  assert.ok(alphabetical.every((entry, i) => i === 0 || alphabetical[i - 1].name.localeCompare(entry.name) <= 0));
});

test('newer descriptions cite their own revision and keep the old text available', () => {
  const changed = entries.filter(entry => entry.updated && entry.original);
  assert.equal(changed.filter(entry => entry.kind === 'keyword').length, 7);
  assert.equal(changed.filter(entry => entry.kind === 'status').length, 4);
  for (const term of [...changed, ...additionalKeywords, ...additionalStatuses]) {
    const entry = byId.get(term.id)!;
    assert.ok(entry.updated && !entry.internal, term.id);
    assert.match(entry.sourceRefs[0].url || '', /repoe-fork\/poe2\/blob\/[a-f0-9]{40}\/data\/(keywords|buffs)\.json/);
  }
  const wounds = byId.get('keyword:FesteringWounds')!;
  assert.match(wounds.original!, /4 seconds/i);
  assert.match(wounds.definition, /8 seconds/i);
  assert.equal(data.theory!.terms.find(row => row.id === wounds.id)?.definition, wounds.original);
  assert.match(byId.get('status:the_beast_boss_beam')!.definition, /Fire/);
  assert.equal(entries.filter(entry => entry.kind === 'skill' &&
    entry.sourceRefs.some(source => source.dataset === 'PoE2DB')).length, 11);
});

test('linked notes and canvas cards can read new terms without changing shared data', () => {
  const reader = withDictionary(data);
  const term = (id: string) => reader.theory?.terms.find(row => row.id === id);
  assert.match(term('keyword:Cast')!.definition, /Casting/);
  assert.match(term('keyword:FesteringWounds')!.definition, /8 seconds/);
  assert.ok(term('status:CarlsTestCheat')?.invisible);
  assert.ok(!data.theory!.terms.some(row => row.id === 'keyword:Cast'));
  assert.match(data.theory!.terms.find(row => row.id === 'keyword:FesteringWounds')!.definition, /4 seconds/);
});
