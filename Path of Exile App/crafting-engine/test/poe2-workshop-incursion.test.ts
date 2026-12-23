import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyIncursion, canApplyIncursion, incursionBlockReasons, incursionIds, incursionNames,
  sanctifiedValues, validateSanctificationState, type IncursionItem,
} from '../poe2/incursion.ts';
import { createEngine, SeededRng, type BaseRecord, type Catalog, type Engine, type Item, type ModRecord } from '../poe2/engine.ts';

const currencySource = JSON.parse(readFileSync(new URL('../../data-sources/poe2/items/raw/base_items.json', import.meta.url), 'utf8')) as Record<string, {
  name: string; release_state: string; properties?: { description?: string; directions?: string };
}>;

const ring: BaseRecord = {
  id: 'Metadata/Items/Rings/Test', name: 'Test Ring', baseType: 'Test Ring', itemClass: 'Ring',
  category: 'Ring', rarity: 'Normal', tags: ['ring'], level: 1, dropLevel: 1,
  requirements: {}, allowedSlots: ['ring'], baseStats: {}, implicit: [], explicit: [], modPool: ['TestLife'],
  icon: null, source: {},
};
const life: ModRecord = {
  id: 'TestLife', name: 'Test Life', text: '+(10-20) to maximum Life', domain: 'item', affixType: 'prefix',
  groups: [], tags: [], requiredLevel: 1, spawnWeights: [{ tag: 'default', weight: 1 }],
  levelRange: { min: 1, max: 1 }, tier: '1', stats: [{ id: 'maximum_life', min: 10, max: 20 }], sourceRecord: {},
};
const catalog: Catalog = { game: 'poe2', patch: '1.0.0.2.8', bases: [ring], mods: [life] };
const engine = createEngine(catalog, ring);
const rareRing: Item = {
  base: ring, itemLevel: 1, rarity: 'rare', modifiers: [{ id: life.id, values: { maximum_life: 15 } }], sockets: [],
};

test('pinned raw currency records and Omen trigger identities are exact', () => {
  for (const [id, name] of incursionNames) assert.equal(currencySource[id]?.name, name);
  assert.equal(incursionNames.get(incursionIds.omenOfSanctification), 'Omen of Sanctification');
  assert.match(currencySource[incursionIds.vaalSiphoner]?.properties?.description ?? '', /kill threshold.*Corrupted.*Rare.*Jewellery/i);
  assert.match(currencySource[incursionIds.ancientInfuser]?.properties?.description ?? '', /Tablet.*unpredictably.*Corrupts/i);
});

test('Omen of Sanctification is a Divine trigger and requires a modifiable Rare item', () => {
  assert.match(canApplyIncursion(engine, rareRing, 'Omen of Sanctification') ?? '', /meta-craft consumed/i);
  assert.equal(canApplyIncursion(engine, { ...rareRing, special: { corrupted: true } }, 'Divine Orb', {
    omens: ['Omen of Sanctification'],
  }), 'A destroyed, corrupted, mirrored, or already sanctified item cannot be sanctified.');
  assert.equal(canApplyIncursion(engine, { ...rareRing, rarity: 'magic' }, 'Divine Orb', {
    omens: ['Omen of Sanctification'],
  }), 'Omen of Sanctification requires a Rare item.');
  assert.match(canApplyIncursion(engine, rareRing, 'Divine Orb', {
    omens: ['Omen of Sanctification', 'Omen of the Blessed'],
  }) ?? '', /no verified interaction/i);
  assert.notEqual(canApplyIncursion(engine, rareRing, 'Divine Orb'), null);
});

test('Sanctification preserves original rolls and stores per-mod 78–122% multipliers', () => {
  const rng = new SeededRng(19);
  const expected = 78 + Math.floor(rng.clone().next() * 45);
  const result = applyIncursion(engine, rareRing, 'Divine Orb', rng, { omens: ['Omen of Sanctification'] });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const item = result.item as IncursionItem;
  assert.equal(item.special?.sanctified, true);
  assert.deepEqual(item.modifiers, rareRing.modifiers);
  assert.equal(item.sanctification?.rolls[0]?.multiplierPercent, expected);
  assert.equal(item.sanctification?.oddsModel, 'uniform-legal-sample');
  assert.deepEqual(sanctifiedValues(item, 'explicit', 0), {
    maximum_life: Math.round(15 * expected / 100),
  });
  assert.equal(validateSanctificationState(item, engine), null);
});

test('Sanctification state rejects forged multipliers and changed raw rolls', () => {
  const result = applyIncursion(engine, rareRing, 'Divine Orb', new SeededRng(2), {
    omens: ['Omen of Sanctification'],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const item = result.item as IncursionItem;
  const badMultiplier = { ...item, sanctification: {
    ...item.sanctification!, rolls: [{ ...item.sanctification!.rolls[0]!, multiplierPercent: 123 }],
  } } as Item;
  assert.match(validateSanctificationState(badMultiplier, engine) ?? '', /do not match/i);
  const changedRaw = { ...item, modifiers: [{ id: life.id, values: { maximum_life: 16 } }] } as Item;
  assert.match(validateSanctificationState(changedRaw, engine) ?? '', /do not match/i);
});

test('other Incursion actions enforce target restrictions and report exact unsupported effect gaps', () => {
  assert.match(canApplyIncursion(engine, rareRing, 'Core Destabiliser') ?? '', /only target a Soul Core/i);
  assert.equal(canApplyIncursion(engine, rareRing, 'Ancient Infuser'), 'Ancient Infuser can only target a Tablet.');
  assert.match(incursionBlockReasons.tablet, /exact additional-use range is undocumented/i);
  assert.doesNotMatch(incursionBlockReasons.tablet, /destroy/i);
  assert.match(canApplyIncursion(engine, rareRing, 'Vaal Siphoner') ?? '', /Corrupted Rare/);
  assert.equal(canApplyIncursion(engine, { ...rareRing, rarity: 'unique' }, 'Vaal Cultivation Orb'), incursionBlockReasons.cultivation);
});

test('pinned Tablet target identities and initial use counts remain explicit', () => {
  const targetData = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/crafting/targets.json', import.meta.url), 'utf8')) as {
    bases: Array<{ id: string; name: string; itemClass: string; implicits?: Array<{ text?: string }> }>;
  };
  const tablets = targetData.bases.filter(base => base.itemClass === 'TowerAugmentation');
  assert.deepEqual(tablets.map(tablet => tablet.name), [
    'Breach Tablet', 'Expedition Tablet', 'Delirium Tablet', 'Ritual Tablet',
    'Irradiated Tablet', 'Overseer Tablet', 'Abyss Tablet', 'Temple Tablet',
  ]);
  for (const tablet of tablets) assert.match(JSON.stringify(tablet), /10 uses remaining/);
});
