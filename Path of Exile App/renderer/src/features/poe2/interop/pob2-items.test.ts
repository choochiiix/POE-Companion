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
  assert.ok(parsed.unknown.some(line => line.includes('Base item quality')));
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
