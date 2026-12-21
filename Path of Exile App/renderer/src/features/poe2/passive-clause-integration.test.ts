import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { readFileSync } from 'node:fs';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';

test('Resolute Technique doubles Accuracy on a legal connected allocation', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const data = {
    characters: read('../../../public/poe2/character/classes.json'),
    tree: read('../../../public/poe2/tree/tree.json'),
    items: read('../../../public/poe2/items/items.json'),
    skills: read('../../../public/poe2/skills/data.json'),
  };
  const fixture = read('../../../../calculation-engine/poe2/validation/reference-driven/phase33-equipment-modifiers-inputs.json').fixtures[0].companionBuild;
  const path = '47175,3936,13397,1207,38323,22928,27373,16725,54811,57703,16845,52298,4527'.split(',');
  const evaluate = (keystone: boolean) => {
    const build = structuredClone(fixture);
    const allocatedNodeIds = keystone ? [...path, '44017'] : path;
    build.level = 15;
    Object.assign(build.tree, {
      allocatedNodeIds,
      attributeSelections: Object.fromEntries(allocatedNodeIds
        .filter(id => data.tree.nodes[id]?.isGenericAttribute).map(id => [id, 'strength'])),
      passivePointBudget: 14,
      weaponSetPointBudgets: { 1: 14, 2: 14, 3: 0 },
    });
    return evaluateBuild(build, data);
  };
  const before = evaluate(false);
  const after = evaluate(true);
  for (const result of [before, after]) {
    assert.equal(evaluateBuildMetricEligibility(result, 'defences.playerAccuracy').status, 'eligible');
  }
  assert.equal(before.result.defences.playerAccuracy.value, 126);
  assert.equal(after.result.defences.playerAccuracy.value, 252);
  assert.equal(after.result.offence?.criticalChance, 0);
});

test('Hulking Form scales allocated ordinary small passives only', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const adapt = (ids: string[]) => adaptPoe2Build({ baseStats: { baseAccuracy: 100 },
    tree: { allocatedNodeIds: ids } }, { tree });
  const ordinary = calculatePoe2(adapt(['15301']));
  const scaled = calculatePoe2(adapt(['15301', '30115']));
  assert.equal(ordinary.defences.playerAccuracy.value, 92);
  assert.equal(scaled.defences.playerAccuracy.value, 88);
});

test('each line in a compound passive is interpreted or retained as an issue', () => {
  const input = adaptPoe2Build({
    tree: { allocatedNodeIds: ['123'] },
  }, {
    tree: { nodes: { '123': { id: '123', stats: [
      '10% increased maximum Life\n20% increased Mana Regeneration Rate\nUnrecognized effect',
    ] } } },
  });
  const source = input.sources.find(row => row.id === 'passive:123')!;
  assert.ok(source.modifiers.some(mod => mod.stat === 'life' && mod.kind === 'INC' && mod.value === 10));
  assert.ok(source.unsupportedIssues?.some(issue => issue.domains.includes('recovery')));
  assert.ok(source.unsupported?.some(effect => effect.includes('Unrecognized effect')));
});

test('penetration on an item remains an offence issue', () => {
  const input = adaptPoe2Build({
    equipment: { amulet: { explicit: [{
      id: 'test', stats: [{ id: 'base_fire_resistance_penetration_%', value: 10 }],
      text: 'Damage Penetrates 10% Fire Resistance',
    }] } },
  });
  const source = input.sources.find(row => row.id === 'equipment:amulet')!;
  assert.ok(source.unsupportedIssues?.some(issue => issue.domains.includes('offence')));
});

test('pinned double Accuracy keystone preserves both effects through the engine', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const build = { baseStats: { baseAccuracy: 100 }, tree: { allocatedNodeIds: ['44017'] } };
  const input = adaptPoe2Build(build, { tree });
  const result = calculatePoe2({ ...input, sources: [...input.sources, {
    id: 'accuracy', kind: 'passive', modifiers: [{ id: 'inc', stat: 'accuracy', kind: 'INC', value: 20 }],
  }], skill: { id: 'strike', kind: 'attack',
    damage: { physical: { min: 10, max: 10 } }, baseCritChance: 10, baseTime: 1, accuracy: 50 } });
  assert.equal(result.defences.playerAccuracy.value, 360);
  assert.equal(result.offence?.criticalChance, 0);
});

test('pinned weapon Accuracy adds before global increases and the keystone multiplier', () => {
  const items = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const affix = items.mods.find((row: { id: string }) => row.id === 'LocalIncreasedPhysicalDamagePercentAndAccuracyRating1');
  const base = items.bases.find((row: { modPool?: string[] }) => row.modPool?.includes(affix.id));
  const stats = affix.stats.map((stat: { id: string; min: number }) => ({ id: stat.id, value: stat.min }));
  const input = adaptPoe2Build({ baseStats: { baseAccuracy: 100 },
    equipment: { 'main-hand': { baseId: base.id, explicit: [{ id: affix.id, stats }] } },
    tree: { allocatedNodeIds: ['44017'] } }, { items, tree });
  const result = calculatePoe2({ ...input, sources: [...input.sources, {
    id: 'accuracy', kind: 'passive', modifiers: [{ id: 'inc', stat: 'accuracy', kind: 'INC', value: 20 }],
  }], skill: { id: 'strike', kind: 'attack', damage: {}, baseCritChance: 10 } });
  const flat = stats.find((stat: { id: string }) => stat.id === 'local_accuracy_rating').value;
  assert.equal(result.defences.playerAccuracy.value, Math.round((100 + flat) * 1.2 * 2));
});

test('pinned shield scaling uses complete units of local armour and evasion', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['27687'] } }, { tree });
  const shield = { id: 'weapon-set-1:off-hand', kind: 'equipment' as const, equipmentClass: 'Shield' as const,
    weaponSet: 1, defenceKnown: true, modifiers: [
      { id: 'armour', stat: 'armour' as const, kind: 'BASE' as const, value: 100,
        equipmentDefence: { itemClass: 'Shield' as const, itemId: 'weapon-set-1:off-hand' } },
      { id: 'evasion', stat: 'evasion' as const, kind: 'BASE' as const, value: 60,
        equipmentDefence: { itemClass: 'Shield' as const, itemId: 'weapon-set-1:off-hand' } },
    ] };
  const skill = { id: 'strike', kind: 'attack' as const, damage: { physical: { min: 100, max: 100 } },
    baseCritChance: 0, baseTime: 1 };
  const base = calculatePoe2({ ...input, sources: [shield], skill, weaponSet: 1 });
  const scaled = calculatePoe2({ ...input, sources: [...input.sources, shield], skill, weaponSet: 1 });
  assert.equal(scaled.offence?.averageHit, (base.offence?.averageHit ?? 0) * 1.08);
  const unknown = calculatePoe2({ ...input, sources: [...input.sources, { ...shield, defenceKnown: false }], skill, weaponSet: 1 });
  assert.equal(unknown.validity['offence.averageHit']?.status, 'unsupported');
  assert.ok(unknown.validity['offence.averageHit']?.reasons.some(reason => reason.includes('unknown local defence')));
  const inactive = calculatePoe2({ ...input, sources: [...input.sources, { ...shield, weaponSet: 2 }], skill, weaponSet: 1 });
  assert.equal(inactive.offence?.averageHit, base.offence?.averageHit);
});

test('pinned attribute scaling uses resolved attributes and respects the speed cap', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['3281', '31172'] } }, { tree });
  const character = { level: 1, baseAttributes: { strength: 44, dexterity: 300, intelligence: 39 } };
  const skill = { id: 'spell', kind: 'spell' as const, damage: { fire: { min: 100, max: 100 } },
    baseCritChance: 0, baseTime: 1 };
  const base = calculatePoe2({ ...input, character, sources: [], skill });
  const scaled = calculatePoe2({ ...input, character, skill });
  assert.equal(scaled.offence?.averageHit, (base.offence?.averageHit ?? 0) * 1.08);
  const attack = { ...skill, kind: 'attack' as const };
  const capped = calculatePoe2({ ...input, character, skill: attack });
  const attackBase = calculatePoe2({ ...input, character, sources: [], skill: attack });
  assert.equal(capped.offence?.rate, (attackBase.offence?.rate ?? 0) * 1.12);
  const unknown = calculatePoe2({ ...input, character: { level: 1 }, skill });
  assert.equal(unknown.validity['offence.averageHit']?.status, 'unsupported');
});

test('pinned equipment conversions add the matching local defence to the other rating', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['31724'] } }, { tree });
  const boots = { id: 'equipment:boots', kind: 'equipment' as const, equipmentClass: 'Boots' as const,
    defenceKnown: true, modifiers: [{ id: 'es', stat: 'energyShield' as const, kind: 'BASE' as const,
      value: 31, equipmentDefence: { itemClass: 'Boots' as const, itemId: 'equipment:boots' } }] };
  const base = calculatePoe2({ ...input, sources: [boots], pools: { armour: 0 } });
  const result = calculatePoe2({ ...input, sources: [...input.sources, boots], pools: { armour: 0 } });
  assert.equal(result.resources.armour.value, (base.resources.armour.value ?? 0) + 62);
  const unknown = calculatePoe2({ ...input, sources: [...input.sources, { ...boots, defenceKnown: false }], pools: { armour: 0 } });
  assert.equal(unknown.validity['resources.armour']?.status, 'unsupported');
});

test('pinned quiver effect scales the actual quiver roll before character aggregation', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const tree = read('../../../public/poe2/tree/tree.json');
  const items = read('../../../public/poe2/items/items.json');
  const baseId = 'Metadata/Items/Quivers/FourQuiver1';
  const affix = items.mods.find((row: { id: string }) => row.id === 'Dexterity5');
  const base = items.bases.find((row: { id: string }) => row.id === baseId);
  assert.ok(base.modPool.includes(affix.id));
  const build = { baseStats: { strength: 10, dexterity: 10, intelligence: 10 },
    weaponSets: { '1': { 'off-hand': { baseId, explicitMods: [{ id: affix.id,
      stats: [{ id: 'additional_dexterity', value: 21 }], text: '+21 to Dexterity' }] } } } };
  const plain = calculatePoe2(adaptPoe2Build(build, { tree, items }));
  const scaled = calculatePoe2(adaptPoe2Build({ ...build, tree: { allocatedNodeIds: ['30132'] } }, { tree, items }));
  assert.equal(plain.attributes.dexterity.value, 31);
  assert.equal(scaled.attributes.dexterity.value, 35);
});

test('pinned mana and lowest attribute passives scale the selected spell', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['19044', '16618'] } }, { tree });
  const character = { level: 10, baseAttributes: { strength: 30, dexterity: 19, intelligence: 40 } };
  const skill = { id: 'spell', kind: 'spell' as const, baseTime: 1, baseCritChance: 0,
    damage: { physical: { min: 100, max: 100 } } };
  const result = calculatePoe2({ ...input, character, pools: { mana: 250 }, skill });
  assert.equal(result.offence?.averageHit, 112);
  const unknown = calculatePoe2({ ...input, character: { level: 10 }, pools: { mana: 250 }, skill });
  assert.equal(unknown.validity['offence.averageHit']?.status, 'unsupported');
});

test('body armour grants life only when the equipped item is normal', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const build = { tree: { allocatedNodeIds: ['60913'] } };
  const source = (rarity?: string) => adaptPoe2Build({ ...build,
    ...(rarity ? { equipment: { 'body-armour': { rarity } } } : {}) }, { tree })
    .sources.find(row => row.id === 'passive:60913')!;
  assert.equal(source('Normal').modifiers[0]?.value, 15);
  assert.equal(source('Rare').modifiers.length, 0);
  assert.equal(source().modifiers.length, 0);
  const unknown = adaptPoe2Build({ ...build, equipment: { 'body-armour': {} } }, { tree })
    .sources.find(row => row.id === 'passive:60913')!;
  assert.deepEqual(unknown.unsupportedIssues?.[0]?.domains, ['life']);
});

test('pinned wrapped conditions and keystone clauses retain their separate effects', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['4544', '56349'] } }, { tree });
  const wrapped = input.sources.find(row => row.id === 'passive:4544')!;
  assert.ok(wrapped.unsupportedIssues?.some(issue => issue.domains.includes('cost')));
  assert.ok(wrapped.modifiers.some(mod => mod.stat === 'intelligence' && mod.value === 10));
  const keystone = input.sources.find(row => row.id === 'passive:56349')!;
  assert.ok(keystone.modifiers.some(mod => mod.stat === 'maximumLifeOverride'));
  assert.ok(keystone.modifiers.some(mod => mod.stat === 'chaosDamageImmunity'));
});

test('pinned weapon Accuracy scaling uses the local flat roll', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const tree = read('../../../public/poe2/tree/tree.json');
  const items = read('../../../public/poe2/items/items.json');
  const skills = read('../../../public/poe2/skills/data.json');
  const affix = items.mods.find((row: { id: string }) => row.id === 'LocalIncreasedPhysicalDamagePercentAndAccuracyRating1');
  const base = items.bases.find((row: { modPool?: string[]; itemClass: string }) =>
    row.itemClass === 'One Hand Mace' && row.modPool?.includes(affix.id));
  const gem = skills.gems.find((row: { name: string }) => row.name === 'Armour Breaker');
  assert.ok(base && gem);
  const stats = affix.stats.map((stat: { id: string; min: number }) => ({ id: stat.id, value: stat.min }));
  const accuracy = stats.find((stat: { id: string }) => stat.id === 'local_accuracy_rating').value;
  const build = { weaponSets: { '1': { 'main-hand': { baseId: base.id, explicitMods: [{ id: affix.id, stats }] } } },
    poe2Skills: [{ skillId: gem.id, level: 1, selected: true }] };
  const plain = adaptPoe2Build(build, { tree, items, skills });
  const scaled = adaptPoe2Build({ ...build, tree: { allocatedNodeIds: ['41008'] } }, { tree, items, skills });
  assert.equal(scaled.skill?.weaponBaseAccuracy, accuracy);
  const baseline = calculatePoe2(plain);
  const result = calculatePoe2(scaled);
  assert.ok(result.offence!.damage.physical.min > baseline.offence!.damage.physical.min);
});

test('quarterstaff defence applies to the active equipment even without a selected skill', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const tree = read('../../../public/poe2/tree/tree.json');
  const items = read('../../../public/poe2/items/items.json');
  const staff = items.bases.find((base: { itemClass: string }) => base.itemClass === 'Warstaff');
  const mace = items.bases.find((base: { itemClass: string }) => base.itemClass === 'One Hand Mace');
  const build = { tree: { allocatedNodeIds: ['34316'] },
    weaponSets: { '1': { 'main-hand': { baseId: staff.id } }, '2': { 'main-hand': { baseId: mace.id } } } };
  const source = (weaponSet: number) => adaptPoe2Build({ ...build, weaponSet }, { tree, items })
    .sources.find(row => row.id === 'passive:34316')!;
  assert.deepEqual(source(1).modifiers.map(mod => [mod.stat, mod.value]),
    [['armour', 30], ['evasion', 30], ['energyShield', 30]]);
  assert.equal(source(2).modifiers.length, 0);
  const unknown = adaptPoe2Build({ tree: build.tree, equipment: { 'main-hand': {} } }, { tree, items })
    .sources.find(row => row.id === 'passive:34316')!;
  assert.ok(unknown.unsupportedIssues?.some(issue => issue.domains.includes('armour')));
});

test('pinned maximum resistances count socketed supports in the active set', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const tree = read('../../../public/poe2/tree/tree.json');
  const skills = read('../../../public/poe2/skills/data.json');
  const gems = skills.gems as { id: string; gemType: string; color: string }[];
  const supports = ['r', 'g', 'b'].flatMap(color =>
    gems.filter(gem => gem.gemType === 'support' && gem.color === color).slice(0, 3).map(gem => gem.id));
  const build = { tree: { allocatedNodeIds: ['36728', '32151'] }, poe2Skills: [
    { skillId: 'group', weaponSet: 1, supports },
    { skillId: 'other', weaponSet: 2, supports },
  ] };
  const input = adaptPoe2Build(build, { tree, skills });
  const source = input.sources.find(row => row.id === 'passive:36728')!;
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.value]), [
    ['coldMaximumResistance', 1], ['fireMaximumResistance', 1], ['lightningMaximumResistance', 1],
  ]);
  assert.equal(input.sources.find(row => row.id === 'passive:32151')!.modifiers.length, 0);
  const allSupports = ['r', 'g', 'b'].flatMap(color =>
    gems.filter(gem => gem.gemType === 'support' && gem.color === color).slice(0, 5).map(gem => gem.id));
  const positive = adaptPoe2Build({ ...build, poe2Skills: [{ weaponSet: 1, supports: allSupports }] }, { tree, skills });
  assert.equal(positive.sources.find(row => row.id === 'passive:32151')!.modifiers.length, 3);
  const unknown = adaptPoe2Build({ ...build, poe2Skills: [{ weaponSet: 1, supports: ['missing'] }] }, { tree, skills });
  assert.ok(unknown.sources.find(row => row.id === 'passive:36728')?.unsupportedIssues?.length);
});

test('normal-only body armour restriction rejects incompatible equipment', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const source = (rarity?: string) => adaptPoe2Build({ tree: { allocatedNodeIds: ['9988'] },
    ...(rarity ? { equipment: { 'body-armour': { rarity } } } : {}) }, { tree })
    .sources.find(row => row.id === 'passive:9988')!;
  assert.ok(!source('Normal').unsupportedIssues?.some(issue => issue.domains.length === 0));
  assert.ok(source('Rare').unsupportedIssues?.some(issue => issue.domains.length === 0));
});

test('pinned passive gem levels change the selected matching gem only', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const tree = read('../../../public/poe2/tree/tree.json');
  const skills = read('../../../public/poe2/skills/data.json');
  const frost = skills.gems.find((gem: { name: string }) => gem.name === 'Frostbolt');
  const fire = skills.gems.find((gem: { name: string }) => gem.name === 'Firebolt');
  const build = { tree: { allocatedNodeIds: ['19955'] }, poe2Skills: [
    { skillId: frost.id, statSetId: 'FrostboltPlayer', level: 1, selected: true, quality: 0 },
  ] };
  const plain = adaptPoe2Build({ ...build, tree: { allocatedNodeIds: [] } }, { tree, skills });
  const scaled = adaptPoe2Build(build, { tree, skills });
  assert.notDeepEqual(scaled.skill?.damage, plain.skill?.damage);
  const fireBuild = { ...build, poe2Skills: [{ skillId: fire.id, statSetId: 'FireboltPlayer', level: 1, selected: true, quality: 0 }] };
  const firePlain = adaptPoe2Build({ ...fireBuild, tree: { allocatedNodeIds: [] } }, { tree, skills });
  const fireScaled = adaptPoe2Build(fireBuild, { tree, skills });
  assert.deepEqual(fireScaled.skill?.damage, firePlain.skill?.damage);
});

test('pinned Idolatry counts active non-Idol augments and gates unknown types', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const tree = read('../../../public/poe2/tree/tree.json');
  const augments = read('../../../public/poe2/augments/index.json');
  const rune = augments.entries.find((entry: { type: string }) => entry.type === 'Rune');
  assert.ok(rune);
  const build = { tree: { allocatedNodeIds: ['56489'] }, equipment: { helmet: { sockets: [{ id: rune.id }] } } };
  const source = adaptPoe2Build(build, { tree, augments }).sources.find(row => row.id === 'passive:56489')!;
  assert.deepEqual(source.modifiers.map(mod => mod.value), [-4, -4, -4]);
  const missing = adaptPoe2Build(build, { tree }).sources.find(row => row.id === 'passive:56489')!;
  assert.ok(missing.unsupportedIssues?.some(issue => issue.domains.includes('fireResistance')));
});
