import assert from 'node:assert/strict';
import test from 'node:test';
import type { Build } from './platform.ts';

const stored = new Map<string, string>();
const dispatched: Event[] = [];
const storageHandlers: Array<(event: StorageEvent) => void> = [];
let denyWrites = false;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem(key: string) {
      return stored.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (denyWrites) throw new Error('quota denied');
      stored.set(key, value);
    },
    removeItem(key: string) {
      stored.delete(key);
    },
  },
});
Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: {
    dispatchEvent(event: Event) {
      dispatched.push(event);
      return true;
    },
  },
});
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: {
    addEventListener(type: string, listener: (event: StorageEvent) => void) {
      if (type === 'storage') storageHandlers.push(listener);
    },
  },
});

const platform = await import('./platform.ts');
const validItem = {
  itemId: 'poe2/base/wand1',
  baseId: 'wand1',
  name: 'Ashen Wand',
  baseType: 'Ashen Wand',
  itemClass: 'Wand',
  rarity: 'Normal',
  requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 },
  implicit: [],
  explicit: [],
  modifiers: [],
  tags: ['wand'],
  level: 1,
  baseStats: { spellDamage: 0 },
};

test('existing PoE2 build survives a stale game preference and unrelated storage events', () => {
  const oldGame = 'poe-companion.game.v1';
  const oldBuild = 'poe-companion.poe1.build.v1';
  stored.set(oldGame, '"poe1"');
  stored.set(oldBuild, '{"level":74}');
  stored.set('poe-companion.poe2.build.v1', '{"level":42}');
  const snapshot = platform.readBuildSnapshot();
  assert.deepEqual(snapshot, { level: 42 });
  storageHandlers[0]({ key: oldGame } as StorageEvent);
  assert.equal(platform.readBuildSnapshot(), snapshot);
  platform.replaceBuild({ level: 43 });
  assert.equal(stored.get(oldGame), '"poe1"');
  assert.equal(stored.get(oldBuild), '{"level":74}');
  assert.equal(stored.get('poe-companion.poe2.build.v1'), '{"level":43}');
});

test('cache identities include the snapshot version', () => {
  assert.notEqual(platform.cacheIdentity('poe2', 'poe2-1.0.0-hotfix9', '/tree.json'), platform.cacheIdentity('poe2', 'poe2-next', '/tree.json'));
});

test('PoE2 build writes use their isolated key and reject malformed updates before replacing state', () => {
  const original = { className: 'Sorceress', level: 40, poe2Skills: [{ skillId: 'fireball', supports: ['ignite'] }] };
  assert.equal(platform.replaceBuild(original), '');
  assert.deepEqual(platform.readBuildSnapshot(), original);
  assert.ok(stored.has(platform.poe2BuildStorageKey));
  assert.throws(() => platform.replaceBuild({ level: 101 }), /integer from 1 to 100/);
  assert.deepEqual(platform.readBuildSnapshot(), original);
});

test('external storage updates invalidate the affected build snapshot only', () => {
  platform.replaceBuild({ className: 'Warrior', level: 5 });
  stored.set(platform.poe2BuildStorageKey, JSON.stringify({ className: 'Witch', level: 8 }));
  storageHandlers[0]({ key: platform.poe2BuildStorageKey } as StorageEvent);
  assert.deepEqual(platform.readBuildSnapshot(), { className: 'Witch', level: 8 });
  const event = dispatched.at(-1) as CustomEvent<{ game: string; source: string }>;
  assert.equal(event.type, 'poe-companion:build-change');
  assert.equal(event.detail.game, 'poe2');
  assert.equal(event.detail.source, 'storage');
});

test('equipment and weapon-set imports enforce known slot and item shapes', () => {
  const build = platform.validateBuild({
    equipment: { helmet: validItem, 'ring-one': null },
    weaponSets: { '1': { 'main-hand': validItem, 'off-hand': null } },
    weaponSet: 1,
  });
  assert.deepEqual(build.equipment, { helmet: validItem, 'ring-one': null });
  assert.throws(() => platform.validateBuild({ equipment: { 'main-hand': validItem } }), /unknown nonweapon slot/);
  assert.throws(() => platform.validateBuild({ weaponSets: { '4': { 'main-hand': validItem } } }), /sets 1, 2, or 3/);
  assert.throws(() => platform.validateBuild({ equipment: { helmet: { itemId: 'incomplete' } } }), /baseId/);
  assert.throws(() => platform.validateBuild({ equipment: { helmet: { ...validItem, implicit: [{ id: 'x', text: 'x', stats: [{ id: 'damage', min: 'bad', max: null }] }] } } }), /finite number or null/);
});

test('native build export preserves third-ring equipment without requiring its passive to be active', () => {
  const build = { className: 'Huntress', ascendancy: 'Ritualist', equipment: { 'ring-three': validItem },
    tree: { allocatedNodeIds: [] } };
  assert.deepEqual(platform.importBuild(platform.exportBuild(build)), build);
});

test('tree imports enforce node, weapon-set, budget and saved-state bounds', () => {
  const tree = {
    schemaVersion: 1,
    className: 'Witch',
    ascendancy: '',
    allocatedNodeIds: ['start', 'node-1'],
    nodeWeaponSets: { 'node-1': [1, 2] },
    variantSelections: { 'variant-node': 22 },
    masterySelections: {},
    attributeSelections: { 'attribute-node': 'strength' },
    allocationMode: 2,
    passivePointBudget: 180,
    ascendancyPointBudget: 8,
    weaponSetPointBudgets: { '1': 180, '2': 0, '3': 0 },
    savedStates: {
      'Witch:': {
        className: 'Witch',
        ascendancy: '',
        allocatedNodeIds: ['start'],
        nodeWeaponSets: {},
        variantSelections: {},
        passivePointBudget: 180,
        ascendancyPointBudget: 8,
        weaponSetPointBudgets: { '1': 180, '2': 0, '3': 0 },
      },
    },
  };
  assert.deepEqual(platform.validateBuild({ tree }).tree, tree);
  assert.throws(() => platform.validateBuild({ tree: { nodeWeaponSets: { node: [4] } } }), /invalid node or weapon-set list/);
  assert.throws(() => platform.validateBuild({ tree: { attributeSelections: { node: 'all' } } }), /invalid node or attribute choice/);
  assert.throws(() => platform.validateBuild({ tree: { passivePointBudget: 501 } }), /integer from 0 to 500/);
  assert.throws(() => platform.validateBuild({ tree: { savedStates: { bad: { className: 'Witch' } } } }), /missing an allocation map/);
});

test('PoE2 envelopes identify game, schema, snapshot and patch, and round-trip safely', () => {
  const source = { className: 'Witch', level: 1, optional: undefined } as unknown as Build;
  const encoded = platform.exportBuild(source, 'poe2');
  const envelope = platform.validateBuildEnvelope(encoded, 'poe2');
  assert.equal(envelope.game, 'poe2');
  assert.equal(envelope.schemaVersion, platform.buildSchemaVersion);
  assert.equal(envelope.snapshotVersion, platform.poe2SnapshotVersion);
  assert.equal(envelope.patch, platform.poe2Patch);
  assert.deepEqual(platform.importBuild(encoded, 'poe2'), { className: 'Witch', level: 1 });
  assert.ok(!encoded.includes('optional'));
});

test('imports reject cross-game, stale-snapshot, malformed and invalid known fields without writing', () => {
  const encoded = platform.exportBuild({ className: 'Warrior', level: 20 }, 'poe2');
  assert.deepEqual(platform.importBuild(encoded), { className: 'Warrior', level: 20 });
  const foreignEnvelope = JSON.parse(encoded) as Record<string, unknown>;
  foreignEnvelope.game = 'poe1';
  assert.throws(() => platform.importBuild(foreignEnvelope, 'poe2'), /Only PoE2 build files are supported/);
  const stale = JSON.parse(encoded) as Record<string, unknown>;
  stale.snapshotVersion = 'poe2-old';
  assert.throws(() => platform.importBuild(stale, 'poe2'), /active snapshot/);
  const wrongField = JSON.parse(encoded) as Record<string, unknown>;
  wrongField.build = { className: 'Warrior', level: 0 };
  assert.throws(() => platform.importBuild(wrongField, 'poe2'), /integer from 1 to 100/);
  const wrongSkill = JSON.parse(encoded) as Record<string, unknown>;
  wrongSkill.build = { poe2Skills: [{ skillId: 'fireball', selected: 'yes' }] };
  assert.throws(() => platform.importBuild(wrongSkill, 'poe2'), /invalid selected state/);
  assert.throws(() => platform.validateBuild({ poe2Skills: [{ skillId: 'fireball', supportMetadata: { support: { enabled: 'yes' } } }] }), /support enabled state/);
  const skill = { skillId: 'fireball', skillDefinitionId: 'grant', statSetId: 'part',
    supportMetadata: { support: { statSetId: 'support-part' } } };
  assert.deepEqual(platform.validateBuild({ poe2Skills: [skill] }).poe2Skills, [skill]);
  assert.throws(() => platform.validateBuild({ poe2Skills: [{ ...skill, statSetId: '' }] }), /invalid statSetId/);
  assert.throws(() => platform.validateBuild({ poe2Skills: [{ skillId: 'fireball', skillPart: 0 }] }), /invalid skill part/);
  assert.throws(() => platform.importBuild('{', 'poe2'), /not valid JSON/);
  assert.throws(() => platform.importBuild({ format: 'another-app' }, 'poe2'), /Unrecognized build file format/);
  assert.deepEqual(platform.readBuildSnapshot(), { className: 'Witch', level: 8 });
});

test('imported encounter reference inputs remain typed, bounded and inert data', () => {
  const encounter = { resistancePenalty: -60, referenceInputs: [{ name: 'enemyArmour', attributes: { number: '1200' } }] };
  assert.deepEqual(platform.validateBuild({ importedEncounter: encounter }).importedEncounter, encounter);
  assert.throws(() => platform.validateBuild({ importedEncounter: { referenceInputs: Array(1001).fill({ name: 'x', attributes: {} }) } }), /reference-only encounter inputs/);
});

test('campaign reward states are optional, validated, and preserve mutual exclusivity in saved builds', () => {
  const explicit = { calculation: { campaignRewards: {
    'act1.beira.cold-resistance': 'present',
    'act1.candlemass.life': 'absent',
    'act4.tawhoa.dexterity': 'present',
    'act4.tawhoa.lightning-resistance': 'absent',
  } } };
  assert.deepEqual(platform.validateBuild(explicit), explicit);
  assert.deepEqual(platform.validateBuild({ className: 'Ranger', level: 1 }), { className: 'Ranger', level: 1 });
  assert.throws(() => platform.validateBuild({ calculation: { campaignRewards: {
    'act1.beira.cold-resistance': 'yes',
  } } }), /Invalid PoE2 campaign reward state/);
  assert.throws(() => platform.validateBuild({ calculation: { campaignRewards: {
    'act4.tawhoa.dexterity': 'present',
    'act4.tawhoa.lightning-resistance': 'present',
  } } }), /Mutually exclusive/);
});

test('build validation rejects prototype keys, non-finite values, accessors and oversized documents', () => {
  assert.throws(() => platform.validateBuild(JSON.parse('{"__proto__":{"polluted":true}}')), /unsafe field/);
  assert.throws(() => platform.validateBuild({ value: Number.NaN }), /finite/);
  const accessor = Object.defineProperty({}, 'className', { enumerable: true, get: () => 'Witch' });
  assert.throws(() => platform.validateBuild(accessor), /accessors/);
  assert.throws(() => platform.exportBuild({
    first: 'x'.repeat(400_000),
    second: 'x'.repeat(400_000),
    third: 'x'.repeat(300_000),
  }), /1 MiB/);
});

test('storage denial keeps the latest PoE2 build available in this session', () => {
  denyWrites = true;
  try {
    assert.match(platform.replaceBuild({ className: 'Monk', level: 14 }), /last for this session/);
    assert.deepEqual(platform.readBuildSnapshot(), { className: 'Monk', level: 14 });
    const event = dispatched.at(-1) as CustomEvent<{ game: string; warning: string }>;
    assert.equal(event.type, 'poe-companion:build-change');
    assert.equal(event.detail.game, 'poe2');
    assert.match(event.detail.warning, /last for this session/);
    assert.ok(dispatched.every(entry => entry.type !== 'build:change'));
  } finally {
    denyWrites = false;
  }
});

test('Character switches restore the matching class tree and drop unavailable set 3', () => {
  const warrior = {
    className: 'Warrior', ascendancy: '', level: 20, weaponSet: 3,
    tree: { schemaVersion: 1, className: 'Warrior', ascendancy: '', allocationMode: 0,
      savedStates: {}, allocatedNodeIds: ['3936'] },
  };
  const witch = platform.mergePoe2Build(warrior, { className: 'Witch' });
  assert.equal(witch.weaponSet, 1);
  assert.deepEqual((witch.tree as Build).allocatedNodeIds, []);
  const restored = platform.mergePoe2Build(witch, { className: 'Warrior' });
  assert.deepEqual((restored.tree as Build).allocatedNodeIds, ['3936']);
  assert.deepEqual(warrior.tree.savedStates, {});
});
