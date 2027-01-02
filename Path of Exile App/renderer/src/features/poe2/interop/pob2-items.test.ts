import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { ItemCatalogData } from '../items-types.ts';
import { parsePob2Item } from './pob2-items.ts';
import { evaluateBuild } from '../evaluation.ts';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { equipmentPatch, getEquippedItem } from '../character-model.ts';
import { recoverPobRareDraft, structuredSnapshot, type ItemData } from '../item-editor/item-bridge.ts';

const data = JSON.parse(readFileSync('renderer/public/poe2/items/items.json', 'utf8')) as ItemCatalogData;

test('PoB implicit count keeps rolled ring modifiers in their own sections', () => {
  const parsed = parsePob2Item('Rarity: RARE\nAsh Loop\nRuby Ring\nItem Level: 70\nQuality: 10\nImplicits: 1\n+20% to Fire Resistance\n+50 to maximum Life', data);
  assert.equal(parsed.instance.itemLevel, 70);
  assert.equal(parsed.instance.quality, 10);
  assert.deepEqual(parsed.instance.implicit.map(line => line.text), ['+20% to Fire Resistance']);
  assert.deepEqual(parsed.instance.explicit.map(line => line.text), ['+50 to maximum Life']);
  assert.equal(parsed.instance.quality, 10);
});

test('ring roll edits reach the independent calculation once', () => {
  const make = (life: number) => parsePob2Item(`Rarity: RARE\nAsh Loop\nRuby Ring\nImplicits: 1\n+20% to Fire Resistance\n+${life} to maximum Life`, data).instance;
  const characters = JSON.parse(readFileSync('renderer/public/poe2/character/classes.json', 'utf8'));
  const before = evaluateBuild({ className: 'Warrior', level: 55, equipment: { 'ring-one': make(50) } }, { characters });
  const after = evaluateBuild({ className: 'Warrior', level: 55, equipment: { 'ring-one': make(82) } }, { characters });
  assert.equal(after.result.resources.life.value! - before.result.resources.life.value!, 32);
  assert.equal(after.result.resistances.fire.effective, 20);
});

test('PoB item parser rejects missing or inconsistent implicit boundaries', () => {
  assert.throws(() => parsePob2Item('Rarity: RARE\nAsh Loop\nRuby Ring\n+50 to maximum Life', data), /Implicits/);
  assert.throws(() => parsePob2Item('Rarity: RARE\nAsh Loop\nRuby Ring\nImplicits: 2\n+50 to maximum Life', data), /implicit count/);
});

test('socket, occupant, catalyst and local properties stay visible as inert source references', () => {
  const parsed = parsePob2Item('Rarity: RARE\nAsh Loop\nRuby Ring\nItem Level: 70\nSockets: S J S\nRune: Iron Rune\nRune: None\nCatalyst: Flesh\nCatalystQuality: 20\nArmour: 123\nImplicits: 1\n+20% to Fire Resistance\n+50 to maximum Life', data);
  const reference = parsed.instance.pobReference as { socketLayout: Array<{kind: string; occupant?: string | null}>; catalyst: string; catalystQuality: number };
  assert.deepEqual(reference.socketLayout, [
    { kind: 'S', occupant: 'Iron Rune' }, { kind: 'J' }, { kind: 'S', occupant: 'None' },
  ]);
  assert.equal(reference.catalyst, 'Flesh');
  assert.equal(reference.catalystQuality, 20);
  assert.equal((parsed.instance as Record<string, unknown>).sockets, undefined);
  assert.ok(parsed.unknown.some(line => line.includes('socket layout')));
  assert.ok(parsed.unknown.some(line => line.includes('catalyst fields')));
});

test('rare editor recovery requires unique exact affix and implicit matches', () => {
  const editorData: ItemData = { catalog: parseCatalog(data), augments: [] };
  const raw = 'Rarity: RARE\nAsh Loop\nRuby Ring\nItem Level: 70\nQuality: 0\nImplicits: 1\n+20% to Fire Resistance\n+15 to maximum Life';
  const item = parsePob2Item(raw, data).instance as unknown as Record<string, unknown>;
  const recovered = recoverPobRareDraft(editorData, item);
  assert.ok(recovered);
  assert.equal(recovered.itemLevel, 70);
  assert.equal(recovered.modifiers.length, 1);
  assert.equal(recovered.modifiers[0].id, 'IncreasedLife1');
  assert.equal(recovered.modifiers[0].values.base_maximum_life, 15);
  assert.equal(recoverPobRareDraft(editorData, { ...item, quality: 20 }), undefined);
});

test('proven imports retain native rolls and the original source', () => {
  const raw = 'Rarity: RARE\nAsh Loop\nRuby Ring\nItem Level: 70\nQuality: 0\nImplicits: 1\n+20% to Fire Resistance\n+15 to maximum Life';
  const item = parsePob2Item(raw, data).instance as unknown as Record<string, any>;
  assert.equal(item.quality, 0);
  assert.equal(item.rawExplicitRolls[0].id, 'IncreasedLife1');
  assert.equal(item.rawExplicitRolls[0].values.base_maximum_life, 15);
  assert.equal(item.pobReference.raw, raw);
  const draft = recoverPobRareDraft({ catalog: parseCatalog(data), augments: [] }, item);
  assert.equal(draft?.quality, 0);
  assert.equal(draft?.modifiers[0].values.base_maximum_life, 15);
});

test('exact imported ring recovery edits through a copy and changes only the selected build', () => {
  const editorData: ItemData = { catalog: parseCatalog(data), augments: [] };
  const raw = 'Rarity: RARE\nAsh Loop\nRuby Ring\nItem Level: 70\nQuality: 0\nImplicits: 1\n+20% to Fire Resistance\n+50 to maximum Life';
  const imported = parsePob2Item(raw, data).instance as unknown as Record<string, unknown>;
  const draft = recoverPobRareDraft(editorData, imported);
  assert.ok(draft);
  const source = structuredClone(draft);
  const life = draft.modifiers.find(modifier => modifier.values.base_maximum_life !== undefined);
  assert.ok(life);
  life.values.base_maximum_life = 49;
  const edited = structuredSnapshot(editorData, draft).item;
  const build = { className: 'Warrior', level: 55, equipment: {
    'ring-one': imported, 'ring-two': { ...imported, itemId: 'other-ring', id: 'other-ring', name: 'Other Loop' },
  } };
  const next = { ...build, ...equipmentPatch(build, 'ring-one', 1, edited) };
  assert.equal(getEquippedItem(next, 'ring-one', 1)?.name, 'Ash Loop');
  assert.equal(getEquippedItem(next, 'ring-two', 1)?.name, 'Other Loop');
  assert.deepEqual(draft, { ...source, modifiers: source.modifiers.map(modifier => modifier.id === life.id
    ? { ...modifier, values: { ...modifier.values, base_maximum_life: 49 } } : modifier) });
  const characters = JSON.parse(readFileSync('renderer/public/poe2/character/classes.json', 'utf8'));
  const before = evaluateBuild(build, { characters });
  const after = evaluateBuild(next, { characters });
  assert.equal(after.result.resources.life.value! - before.result.resources.life.value!, -1);
});

test('named hybrid prefixes reconcile out-of-order lines and one canonical rune', () => {
  const raw = readFileSync(new URL('./helmet.fixture.txt', import.meta.url), 'utf8').trim();
  const parsed = parsePob2Item(raw, data);
  assert.deepEqual(parsed.unknown, []);
  const draft = recoverPobRareDraft({ catalog: parseCatalog(data), augments: [] }, parsed.instance);
  assert.ok(draft);
  assert.deepEqual(draft.modifiers.map(m => Object.values(m.values)), [[96], [36,31], [33,35], [36], [30], [45]]);
  const characters = JSON.parse(readFileSync('renderer/public/poe2/character/classes.json', 'utf8'));
  const defence = (item: Record<string, unknown>) => evaluateBuild({
    className: 'Monk', level: 89, equipment: { helmet: item },
  }, { characters, items: data }).input.sources.find(s => s.kind === 'equipment')?.modifiers
    .filter(m => ['evasion', 'energyShield'].includes(m.stat)).map(m => m.value);
  assert.deepEqual(defence(parsed.instance), [635, 194]);
  const families = (parsed.instance.pobReference as Record<string, any>).families;
  assert.equal(families.length, 6);
  assert.ok(families.every((row: {tier:string}) => /^T\d+$/.test(row.tier)));
  assert.match(families[1].text, /Mana/);
  const reopened = structuredSnapshot({ catalog: parseCatalog(data), augments: [] }, draft).item;
  assert.deepEqual(defence(reopened), [635, 194]);
  assert.deepEqual(defence({ ...parsed.instance, sockets: [] }), [595, 181]);
  assert.equal(draft.sockets.length, 1);
  assert.ok(draft.sockets[0]);
  assert.equal(parsed.instance.pobReference.raw, raw);
  assert.ok(parsePob2Item(raw.replace('+(27-32)', '+999'), data).unknown.length);
});

test('a custom suffix occupies its slot without granting an editable natural affix', () => {
  const raw = 'Rarity: RARE\nTest Ring\nAmethyst Ring\nItem Level: 82\nPrefix: {range:0.5,1}AddedColdDamage6\nSuffix: None\nImplicits: 1\n{range:0.5}+(7-13)% to Chaos Resistance\n{prefix}Adds 12 to 21 Cold damage to Attacks\n{suffix}{desecrated}{custom}Future effect';
  const parsed = parsePob2Item(raw, data);
  assert.deepEqual(parsed.unknown, ['Future effect']);
  assert.equal(parsed.instance.explicit[0].id, 'AddedColdDamage6');
  assert.equal(recoverPobRareDraft({ catalog: parseCatalog(data), augments: [] }, parsed.instance), undefined);
});

test('special identity requires the exact transformed base and both hybrid effects', () => {
  const raw = 'Rarity: RARE\nTest Gloves\nFists of Stone\nItem Level: 82\nSuffix: {range:0.5}HandWrapsGlobalMeleeSkillGemLevel2\nImplicits: 0\n{suffix}+1 to Level of all Melee Skills\n{suffix}{range:0.5}+(10-12)% to Quality of all Skills';
  const parse = (text: string) => parsePob2Item(text, data).instance.pobReference.special;
  assert.deepEqual(parse(raw)?.[0].effects.map(effect => effect.value), [11, 1]);
  assert.equal(parse(raw.replace('Fists of Stone', 'Grinning Mask')), undefined);
  assert.equal(parse(raw.replace('+1 to Level', '+2 to Level')), undefined);
});

test('a corrupted unique belt preserves decimal recovery and capacity without granting flask uptime', () => {
  const raw = "Rarity: UNIQUE\nShavronne's Satchel\nFine Belt\nCharm Slots: 2\nItem Level: 80\nImplicits: 2\n{tags:charm}Has 2 Charm Slots\n{range:1}Flasks gain (0.25-0.33) charges per Second\n{tags:attribute}{range:0.6}+(20-30) to Intelligence\nCorrupted";
  const result = parsePob2Item(raw, data);
  assert.equal(result.instance.corrupted, true);
  assert.equal(result.instance.charmSlots, 2);
  assert.equal(result.instance.explicit[0].text, '+26 to Intelligence');
  assert.ok(result.unknown.some(line => line.includes('0.33')));
  assert.equal(parsePob2Item(raw.replace('Charm Slots: 2', 'Charm Slots: 3'), data).instance.charmSlots, undefined);
});

test('ambiguous item metadata never resolves conditional affixes as unconditional rolls', () => {
  const raw = readFileSync(new URL('./helmet.fixture.txt', import.meta.url), 'utf8').trim();
  for (const tag of ['{variant:2}', '{future}', '{range:0}']) {
    const parsed = parsePob2Item(raw.replace('{prefix}', tag + '{prefix}'), data);
    assert.ok(parsed.unknown.length);
    assert.equal(recoverPobRareDraft({ catalog: parseCatalog(data), augments: [] }, parsed.instance), undefined);
  }
  assert.throws(() => parsePob2Item(raw.replace('Sockets: S', 'Sockets: S\nSockets: S'), data), /Duplicate/);
});
