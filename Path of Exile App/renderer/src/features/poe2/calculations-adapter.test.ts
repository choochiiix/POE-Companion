import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPoe2Build, candidatePoe2Requirement, parsePoe2StatLine, reviewedSupportLine } from './calculations-adapter.ts';
import { readFileSync } from 'node:fs';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';

test('reviewed support effects require matching source identity, text and signed value', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const gem = data.gems.find((row: { name: string }) => row.name === 'Considered Casting');
  const lines = gem.skillDefinitions[0].statSets[0].staticLines;
  assert.ok(lines.every(reviewedSupportLine));
  assert.equal(reviewedSupportLine({ ...lines[0], text: 'Supported Spell Skills have 15% less Cast Speed while moving' }), false);
  assert.equal(reviewedSupportLine({ ...lines[0], valuesById: { [lines[0].sourceIds[0]]: 15 } }), false);
});

test('unconditional typed support damage is recognized by source meaning', () => {
  const id = 'support_example_fire_damage_+%_final';
  const line = { sourceIds: [id], valuesById: { [id]: 20 }, text: 'Supported Skills deal 20% more Fire Damage' };
  assert.equal(reviewedSupportLine(line), true);
  assert.equal(reviewedSupportLine({ ...line, text: line.text + ' while moving' }), false);
  assert.equal(reviewedSupportLine({ ...line, text: 'Supported Skills deal 20% more Cold Damage' }), false);
});

const characterData = {
  game: 'poe2',
  classes: [{
    name: 'Warrior',
    ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 12, dexterity: 7, intelligence: 7 },
  }],
};

test('static support resource conversion leaves Spirit reservation unresolved', () => {
  const skills = { gems: [
    { id: 'aura', name: 'Aura', gemType: 'spirit', skillDefinitions: [
      { id: 'aura-def', primary: true, types: ['Spell'], statSets: [
        { id: 'aura-set', levels: [{ level: 1, reservations: { spirit: 30 } }] },
      ] },
    ] },
    { id: 'support', name: 'Atziri’s Communion', gemType: 'support', skillDefinitions: [
      { supportRules: { allowedTypes: ['Spell'], excludedTypes: [], costMultiplier: 100 }, statSets: [
        { id: 'support-set', staticLines: [{ text: 'Supported Skills Reserve a percentage of your maximum\\nLife equal to 66% of base Spirit Reservation' }],
          levels: [{ level: 1, statLines: [] }] },
      ] },
    ] },
  ], skillTypes: ['Spell'] };
  const input = adaptPoe2Build({ className: 'Warrior', level: 1, poe2Skills: [
    { groupId: 'group', skillId: 'aura', level: 1, quality: 0, supports: ['support'],
      supportMetadata: { support: { level: 1, quality: 0 } } },
  ] }, { characters: characterData, skills });
  const group = input.reservationGroups?.[0];
  assert.equal(group?.statSetId, 'aura-set');
  assert.equal(group?.supports?.[0]?.level, 1);
  assert.ok(group?.supports?.[0]?.unresolved?.some(reason => reason.includes('resource reservation')));
  assert.equal(evaluatePoe2(input).result.reservation.used.value, null);
});

test('PoE2 character resources use the pinned level gains and class attributes', () => {
  const input = adaptPoe2Build({ className: 'Warrior', level: 10 }, { characters: characterData });
  const result = evaluatePoe2(input).result;
  assert.equal(result.attributes.strength.value, 12);
  assert.equal(result.resources.life.value, 160);
  assert.equal(result.resources.mana.value, 84);
});

test('third-ring stats and requirements depend on allocated Unfurled Finger and report inactive gear', () => {
  const item = { itemId: 'ring-c', baseId: 'ring-base', itemClass: 'Ring', rarity: 'Rare',
    allowedSlots: ['ring-one', 'ring-two'], requirements: { level: 1 }, implicit: [], explicit: [],
    modifiers: [], tags: [], baseStats: {} };
  const base = { className: 'Huntress', ascendancy: 'Ritualist', level: 50,
    equipment: { 'ring-three': item }, tree: { allocatedNodeIds: [] } };
  const inactive = adaptPoe2Build(base, { characters: { classes: [{ name: 'Huntress', ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 7, dexterity: 15, intelligence: 7 } }] } });
  assert.equal(inactive.sources.some(source => source.id === 'equipment:ring-three'), false);
  assert.equal(inactive.equipment?.some(row => row.slot === 'ring-three'), false);
  assert.ok(inactive.sources.some(source => source.id === 'calculation:adapter' &&
    source.unsupported?.some(issue => issue.includes('Unfurled Finger (34785)'))));

  const active = adaptPoe2Build({ ...base, tree: { allocatedNodeIds: ['34785'] } }, {
    characters: { classes: [{ name: 'Huntress', ascendancies: [],
      baseStats: { life: 16, mana: 30, strength: 7, dexterity: 15, intelligence: 7 } }] },
  });
  assert.equal(active.sources.some(source => source.id === 'equipment:ring-three'), true);
  assert.ok(active.equipment?.some(row => row.slot === 'ring-three' && row.sourceId === 'equipment:ring-three'));
});

test('explicit resource totals override character progression estimates', () => {
  const input = adaptPoe2Build({
    className: 'Warrior', level: 10, baseStats: { life: 777, mana: 555 },
  }, { characters: characterData });
  assert.equal(input.pools.life, 777);
  assert.equal(input.pools.mana, 555);
});

test('computed stats and imported attributes remain inert while explicit baseStats overrides are honored', () => {
  const data = { characters: { game: 'poe2', classes: [{ name: 'Ranger', ascendancies: [],
    baseStats: { life: 16, mana: 30, strength: 7, dexterity: 15, intelligence: 7 } }] } };
  const importedTotals = adaptPoe2Build({ className: 'Ranger', level: 1,
    stats: { life: 9999, mana: 8888, strength: 500 },
    attributes: { strength: 400, dexterity: 300, intelligence: 200 },
  }, data);
  assert.deepEqual(importedTotals.pools, {});
  assert.equal(importedTotals.character?.baseAttributes?.strength, 7);
  assert.equal(evaluatePoe2(importedTotals).result.resources.life.value, 42);

  const manualOverride = adaptPoe2Build({ className: 'Ranger', level: 1, baseStats: { life: 123, strength: 10 } }, data);
  assert.equal(manualOverride.pools.life, 123);
  assert.equal(manualOverride.character?.baseAttributes?.strength, 10);
});

test('explicit campaign reward states normalize through the calculation adapter', () => {
  const build = { className: 'Warrior', level: 1, calculation: { campaignRewards: {
    'act1.king-in-mists.spirit': 'present',
    'act1.candlemass.life': 'absent',
  } } };
  const input = adaptPoe2Build(build, { characters: characterData });
  assert.deepEqual(input.campaignRewards, build.calculation.campaignRewards);
  assert.equal(evaluatePoe2(input).result.resources.life.value, 52);
  assert.equal(evaluatePoe2(input).result.resources.spirit.value, 30);
  assert.equal(evaluatePoe2(input).result.validity['resources.life']?.status, 'conditional');
});

test('PoE2 stat lines respect resource, elemental and conditional scopes', () => {
  const stats = (line: string) => parsePoe2StatLine(line, 'fixture').map(row => row.stat);
  assert.deepEqual(stats('+20 to maximum Energy Shield'), ['energyShield']);
  assert.deepEqual(stats('+12% to all Elemental Resistances'),
    ['fireResistance', 'coldResistance', 'lightningResistance']);
  assert.deepEqual(stats('10% increased Attack and Cast Speed'), ['attackSpeed', 'castSpeed']);
  assert.deepEqual(stats('15% increased Critical Hit Chance'), ['critChance']);
  assert.deepEqual(parsePoe2StatLine('35% more Melee Physical Damage', 'fixture')
    .map(row => [row.stat, row.kind, row.value]), [['physicalDamage', 'MORE', 35]]);
  assert.deepEqual(parsePoe2StatLine('10% less Attack Speed', 'fixture')
    .map(row => [row.stat, row.kind, row.value]), [['attackSpeed', 'MORE', -10]]);
  for (const line of ['20% increased Life Recovery Rate', '10% increased Mana Cost',
    '45% more Spell Damage while moving', '10% increased Fire Damage taken']) {
    assert.deepEqual(stats(line), []);
  }
});

test('generic attribute allocation requires an explicit choice', () => {
  const data = { tree: { nodes: { '1': { id: '1', isGenericAttribute: true, stats: ['+5 to any [Attributes|Attribute]'] } } } };
  const build = { tree: { allocatedNodeIds: ['1'], attributeSelections: { '1': 'dexterity' } } };
  const selected = adaptPoe2Build(build, data).sources.find(source => source.id === 'passive:1')!;
  assert.deepEqual(selected.modifiers.map(mod => [mod.stat, mod.value]), [['dexterity', 5]]);
  const unknown = adaptPoe2Build({ tree: { allocatedNodeIds: ['1'] } }, data).sources.find(source => source.id === 'passive:1')!;
  assert.equal(unknown.modifiers.length, 0);
  assert.ok(unknown.unsupportedIssues?.some(issue => issue.effect.includes('attribute selection') &&
    ['strength', 'dexterity', 'intelligence'].every(domain => issue.domains.some(value => value === domain))));
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, sources: [unknown],
    pools: { life: 100, armour: 100 }, character: { level: 10, baseAttributes: { strength: 10, dexterity: 10, intelligence: 10 } } });
  assert.equal(result.validity['attributes.dexterity']?.status, 'unsupported');
  assert.equal(result.validity['resources.armour']?.status, 'verified');
});

test('source-linked combined and percentage attributes normalize without conditional clauses', () => {
  const values = (line: string) => parsePoe2StatLine(line, 'node')
    .map(row => [row.stat, row.kind, row.value]);
  assert.deepEqual(values('+10 to [Strength|Strength] and [Dexterity|Dexterity]'),
    [['strength', 'BASE', 10], ['dexterity', 'BASE', 10]]);
  assert.deepEqual(values('+3 to all [Attributes|Attributes]'),
    [['strength', 'BASE', 3], ['dexterity', 'BASE', 3], ['intelligence', 'BASE', 3]]);
  assert.deepEqual(values('20% less [Attributes]'),
    [['strength', 'MORE', -20], ['dexterity', 'MORE', -20], ['intelligence', 'MORE', -20]]);
  assert.deepEqual(values('2% increased Spell Damage per 10 [Strength]'), []);
});

test('source-linked hybrid ratings and maximum pools retain each component', () => {
  const values = (line: string) => parsePoe2StatLine(line, 'node')
    .map(row => [row.stat, row.kind, row.value]);
  assert.deepEqual(values('20% increased [Armour], [Evasion] and [EnergyShield|Energy Shield]'), [
    ['armour', 'INC', 20], ['evasion', 'INC', 20], ['energyShield', 'INC', 20],
  ]);
  assert.deepEqual(values('3% increased maximum Life, Mana and [EnergyShield|Energy Shield]'), [
    ['life', 'INC', 3], ['mana', 'INC', 3], ['energyShield', 'INC', 3],
  ]);
  assert.deepEqual(values('-5% to all Resistances'), [
    ['fireResistance', 'BASE', -5], ['coldResistance', 'BASE', -5],
    ['lightningResistance', 'BASE', -5], ['chaosResistance', 'BASE', -5],
  ]);
  assert.deepEqual(values('20% increased [Armour], [Evasion] and [EnergyShield|Energy Shield] while Leeching'), []);
});

test('unresolved passive melee damage does not become global physical damage', () => {
  const data = { tree: { nodes: { '1': { id: '1', stats: ['20% increased [Melee] [Physical] Damage'] } } } };
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['1'] } }, data);
  const passive = input.sources.find(source => source.id === 'passive:1')!;
  assert.deepEqual(passive.modifiers, []);
  assert.ok(passive.unsupported?.some(text => text.includes('[Melee] [Physical] Damage')));
});

test('passive variants store and calculate the source effect ID, not its option index', () => {
  const data = { tree: { nodes: { '1': { id: '1', type: 'variant', variantEffects: [
    { effectId: 19007, stats: ['+5 to Strength'] },
    { effectId: 19993, stats: ['+9 to Strength'] },
  ] } } } };
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['1'], variantSelections: { '1': 19993 } } }, data);
  const passive = input.sources.find(source => source.id === 'passive:1')!;
  assert.deepEqual(passive.modifiers.map(mod => [mod.stat, mod.value]), [['strength', 9]]);
});

test('missing passive choices remain unresolved and duplicate allocations apply once', () => {
  const data = { tree: { nodes: {
    '1': { id: '1', isMultipleChoiceVariant: true, isMastery: true, stats: ['+5 to Strength'] },
  } } };
  const input = adaptPoe2Build({ tree: { allocatedNodeIds: ['1', '1'] } }, data);
  const sources = input.sources.filter(source => source.id === 'passive:1');
  assert.equal(sources.length, 1);
  assert.equal(sources[0]!.modifiers.length, 1);
  assert.ok(sources[0]!.unsupported?.some(text => text.includes('variant effect')));
  assert.ok(sources[0]!.unsupported?.some(text => text.includes('mastery effect')));
});

test('paired flat maximum resources retain both values without accepting conditional clauses', () => {
  assert.deepEqual(parsePoe2StatLine('+12 to maximum Life and Mana', 'item')
    .map(mod => [mod.stat, mod.kind, mod.value]), [['life', 'BASE', 12], ['mana', 'BASE', 12]]);
  assert.deepEqual(parsePoe2StatLine('+12 to maximum Life and Mana while moving', 'item'), []);
});

test('exact structured global item rolls resolve without display text', () => {
  const input = adaptPoe2Build({ equipment: { ring: { explicitMods: [
    { stats: [{ id: 'additional_all_attributes', value: 8 }] },
    { stats: [{ id: 'base_resist_all_elements_%', value: 12 }] },
    { stats: [{ id: 'base_maximum_fire_damage_resistance_%', value: 1 }] },
    { stats: [{ id: 'spell_damage_+%', value: 20 }] },
    { stats: [{ id: 'local_physical_damage_+%', value: 50 }] },
  ] } } });
  const source = input.sources.find(row => row.id === 'equipment:ring')!;
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.kind, mod.value]), [
    ['strength', 'BASE', 8], ['dexterity', 'BASE', 8], ['intelligence', 'BASE', 8],
    ['fireResistance', 'BASE', 12], ['coldResistance', 'BASE', 12], ['lightningResistance', 'BASE', 12],
    ['fireMaximumResistance', 'BASE', 1], ['spellDamage', 'INC', 20],
  ]);
  assert.ok(source.unsupported?.some(text => text.includes('Unresolved structured item effect')));
});

test('textless local defence rolls resolve once and unknown local IDs remain unresolved', () => {
  const input = adaptPoe2Build({ equipment: { chest: {
    baseStats: { armour: 100 },
    explicitMods: [
      { stats: [{ id: 'local_armour_+%', value: 20 }] },
      { stats: [{ id: 'local_unknown_armour', value: 50 }] },
    ],
  } } });
  const source = input.sources.find(row => row.id === 'equipment:chest')!;
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.kind, mod.value]), [['armour', 'BASE', 120]]);
  assert.ok(source.unsupported?.some(text => text.includes('Unresolved structured item effect')));
  assert.ok(!source.unsupported?.some(text => text.includes('explicitMods:0')));
});

test('structured flat and percent local defence rolls scale together', () => {
  const input = adaptPoe2Build({ equipment: { chest: {
    baseStats: { armour: 100, evasion: 80, energyShield: 40 },
    explicitMods: [
      { text: '+20 to Armour', stats: [{ id: 'local_base_physical_damage_reduction_rating', value: 20 }] },
      { text: '+10 to Evasion Rating', stats: [{ id: 'local_base_evasion_rating', value: 10 }] },
      { stats: [{ id: 'local_energy_shield', value: 5 }] },
      { stats: [{ id: 'local_armour_and_evasion_and_energy_shield_+%', value: 20 }] },
    ],
  } } });
  const source = input.sources.find(row => row.id === 'equipment:chest')!;
  assert.deepEqual(Object.fromEntries(source.modifiers.map(mod => [mod.stat, mod.value])),
    { armour: 144, evasion: 108, energyShield: 54 });
  assert.equal(source.unsupported, undefined);
});

test('RePoE local armour percentage uses the physical reduction rating identity', () => {
  const input = adaptPoe2Build({ equipment: { chest: {
    baseStats: { armour: 100 },
    explicitMods: [{ text: '20% increased Armour', stats: [{ id: 'local_physical_damage_reduction_rating_+%', value: 20 }] }],
  } } });
  const source = input.sources.find(row => row.id === 'equipment:chest')!;
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.value]), [['armour', 120]]);
  assert.equal(source.unsupported, undefined);
});

test('structured hybrid defence translations do not produce unresolved diagnostics', () => {
  for (const [label, id, expected] of [
    ['Armour and Evasion', 'local_armour_and_evasion_+%', { armour: 120, evasion: 120, energyShield: 100 }],
    ['Armour and Energy Shield', 'local_armour_and_energy_shield_+%', { armour: 120, evasion: 100, energyShield: 120 }],
    ['Evasion and Energy Shield', 'local_evasion_and_energy_shield_+%', { armour: 100, evasion: 120, energyShield: 120 }],
  ] as const) {
    const input = adaptPoe2Build({ equipment: { chest: {
      baseStats: { armour: 100, evasion: 100, energyShield: 100 },
      explicitMods: [{ text: `20% increased ${label}`, stats: [{ id, value: 20 }] }],
    } } });
    const source = input.sources.find(row => row.id === 'equipment:chest')!;
    assert.equal(source.unsupported, undefined);
    assert.deepEqual(Object.fromEntries(source.modifiers.map(mod => [mod.stat, mod.value])), expected);
  }
});

test('attack-only ranges and spell-only critical and elemental attack rolls retain scope', () => {
  const input = adaptPoe2Build({ equipment: { ring: { explicitMods: [
    { stats: [{ id: 'attack_minimum_added_fire_damage', value: 2 }, { id: 'attack_maximum_added_fire_damage', value: 5 }] },
    { stats: [{ id: 'spell_critical_strike_chance_+%', value: 30 }] },
    { stats: [{ id: 'base_spell_critical_strike_multiplier_+', value: 12 }] },
    { stats: [{ id: 'elemental_damage_with_attack_skills_+%', value: 20 }] },
  ] } } });
  const source = input.sources.find(row => row.id === 'equipment:ring')!;
  assert.equal(source.unsupported, undefined);
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.skillKind, mod.damageRange]), [
    ['fireDamage', 'attack', { min: 2, max: 5 }], ['critChance', 'spell', undefined],
    ['critMultiplier', 'spell', undefined], ['elementalDamage', 'attack', undefined],
  ]);
  assert.deepEqual(parsePoe2StatLine('Adds 2 to 5 Fire Damage to Attacks', 'ring')[0]?.damageRange, { min: 2, max: 5 });
  assert.equal(parsePoe2StatLine('20% increased Elemental Damage with Attacks', 'ring')[0]?.skillKind, 'attack');
  assert.equal(parsePoe2StatLine('30% increased Critical Hit Chance for Spells', 'ring')[0]?.skillKind, 'spell');
  assert.deepEqual(parsePoe2StatLine('20% increased Elemental Damage with Attacks while moving', 'ring'), []);
});

test('weapon spell multipliers and attack critical rolls retain their source scope', () => {
  const input = adaptPoe2Build({ equipment: { ring: { explicitMods: [
    { stats: [{ id: 'wand_mod_all_spell_damage_+%_final', value: 20 }] },
    { stats: [{ id: 'staff_mod_all_spell_damage_+%_final', value: 30 }] },
    { stats: [{ id: 'foci_mod_all_spell_damage_+%_final', value: 10 }] },
    { stats: [{ id: 'attack_critical_strike_chance_+%', value: 15 }] },
    { stats: [{ id: 'attack_critical_strike_multiplier_+', value: 12 }] },
  ] } } });
  const source = input.sources.find(row => row.id === 'equipment:ring')!;
  assert.equal(source.unsupported, undefined);
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.kind, mod.skillKind]), [
    ['spellDamage', 'MORE', 'spell'], ['spellDamage', 'MORE', 'spell'], ['spellDamage', 'MORE', 'spell'],
    ['critChance', 'INC', 'attack'], ['critMultiplier', 'INC', 'attack'],
  ]);
  assert.equal(parsePoe2StatLine('12% increased Critical Damage Bonus for Attack Damage', 'ring')[0]?.skillKind, 'attack');
  assert.equal(parsePoe2StatLine('15% increased Critical Hit Chance for Attacks', 'ring')[0]?.skillKind, 'attack');
});

test('pinned critical bonus translations distinguish increased from flat bonus', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
  for (const [id, label, skillKind] of [
    ['base_spell_critical_strike_multiplier_+', 'Critical Spell Damage Bonus', 'spell'],
    ['attack_critical_strike_multiplier_+', 'Critical Damage Bonus for Attack Damage', 'attack'],
  ]) {
    const mod = catalog.mods.find((row: { stats: { id: string }[] }) => row.stats.some(stat => stat.id === id));
    assert.match(mod.text, new RegExp(`% increased ${label}$`));
    const parsed = parsePoe2StatLine(`12% increased ${label}`, id)[0]!;
    assert.deepEqual([parsed.stat, parsed.kind, parsed.skillKind, parsed.value], ['critMultiplier', 'INC', skillKind, 12]);
  }
});

test('local weapon critical bonus is flat and applies only to the selected main-hand attack', () => {
  const weapon = { explicitMods: [{
    text: '+12% to Critical Damage Bonus',
    stats: [{ id: 'local_critical_strike_multiplier_+', value: 12 }],
  }] };
  const input = adaptPoe2Build({ weaponSets: { '1': { 'main-hand': weapon }, '2': { 'main-hand': weapon } } });
  const source = input.sources.find(row => row.id === 'weapon-set-1:main-hand')!;
  assert.equal(source.unsupported, undefined);
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.kind, mod.value, mod.skillKind, mod.weaponSet]),
    [['critMultiplier', 'BASE', 12, 'attack', 1]]);
  assert.equal(input.sources.some(row => row.id === 'weapon-set-2:main-hand'), false);
});

test('conditional or mismatched local critical translations remain unresolved', () => {
  for (const text of ['+12% to Critical Damage Bonus while moving', '+20% to Critical Damage Bonus']) {
    const input = adaptPoe2Build({ weaponSets: { '1': { 'main-hand': { explicitMods: [{
      text, stats: [{ id: 'local_critical_strike_multiplier_+', value: 12 }],
    }] } } } });
    const source = input.sources.find(row => row.id === 'weapon-set-1:main-hand')!;
    assert.equal(source.modifiers.some(mod => mod.stat === 'critMultiplier'), false);
    assert.ok(source.unsupported?.length);
  }
});

test('bow skill damage uses the selected definition and excludes non-bow skills', () => {
  const data = { skills: { gems: [
    { id: 'bow', skillDefinitions: [{ id: 'bow-def', types: ['Attack', 'Bow'] }] },
    { id: 'spell', skillDefinitions: [{ id: 'spell-def', types: ['Spell'] }] },
  ] } };
  const equipment = { ring: { explicitMods: [{
    text: '20% increased Damage with Bow Skills', stats: [{ id: 'damage_+%_with_bow_skills', value: 20 }],
  }] } };
  const bow = adaptPoe2Build({ equipment, poe2Skills: [{ id: 'bow', selected: true }] }, data);
  const source = bow.sources.find(row => row.id === 'equipment:ring')!;
  assert.equal(source.unsupported, undefined);
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.kind, mod.value, mod.skillId]), [['damage', 'INC', 20, 'bow']]);
  const spell = adaptPoe2Build({ equipment, poe2Skills: [{ id: 'spell', selected: true }] }, data);
  assert.deepEqual(spell.sources.find(row => row.id === 'equipment:ring')?.modifiers, []);
  const unknown = adaptPoe2Build({ equipment }, data);
  assert.ok(unknown.sources.find(row => row.id === 'equipment:ring')?.unsupported?.length);
});

test('passive melee and projectile damage requires an unambiguous selected delivery', () => {
  const data = {
    skills: { gems: [
      { id: 'strike', skillDefinitions: [{ id: 'strike-def', types: ['Attack', 'Melee', 'Hit'] }] },
      { id: 'shot', skillDefinitions: [{ id: 'shot-def', types: ['Attack', 'Projectile', 'Hit'] }] },
      { id: 'mixed', skillDefinitions: [{ id: 'mixed-def', types: ['Attack', 'Projectile', 'Area', 'Hit'] }] },
    ] },
    tree: { nodes: { '1': { id: '1', stats: ['10% increased [Melee] Damage', '12% increased [Projectile] Damage'] } } },
  };
  const build = { tree: { allocatedNodeIds: ['1'] } };
  const source = (id: string) => adaptPoe2Build({ ...build, poe2Skills: [{ id, selected: true }] }, data)
    .sources.find(row => row.id === 'passive:1')!;
  assert.deepEqual(source('strike').modifiers.map(mod => [mod.stat, mod.value, mod.skillId]), [['damage', 10, 'strike']]);
  assert.deepEqual(source('shot').modifiers.map(mod => [mod.stat, mod.value, mod.skillId]), [['damage', 12, 'shot']]);
  assert.ok(source('mixed').unsupported?.some(text => text.includes('Projectile')));
});

test('source-linked skill speed applies to attack and cast rate only', () => {
  assert.deepEqual(parsePoe2StatLine('4% increased [SkillSpeed|Skill Speed]', 'passive')
    .map(mod => [mod.stat, mod.kind, mod.value]), [['attackSpeed', 'INC', 4], ['castSpeed', 'INC', 4]]);
  assert.deepEqual(parsePoe2StatLine('10% less Skill Speed while moving', 'passive'), []);
});

test('Skewer travel delivery does not assume generic melee damage applies', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const skewer = skills.gems.find((row: { name: string }) => row.name === 'Skewer');
  assert.ok(skewer.skillDefinitions.some((row: { types: string[] }) => row.types.includes('Travel')));
  const input = adaptPoe2Build({
    poe2Skills: [{ skillId: skewer.id, selected: true }],
    tree: { allocatedNodeIds: ['1'] },
  }, { skills, tree: { nodes: { '1': { id: '1', stats: ['10% increased [Melee] Damage'] } } } });
  const passive = input.sources.find(row => row.id === 'passive:1')!;
  assert.equal(passive.modifiers.length, 0);
  assert.ok(passive.unsupported?.some(text => text.includes('Melee')));
});

test('real passive choice instructions require a selected linked option', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const selected = adaptPoe2Build({ tree: { allocatedNodeIds: ['34566', '37'] } }, { tree });
  const parent = selected.sources.find(row => row.id === 'passive:34566')!;
  const option = selected.sources.find(row => row.id === 'passive:37')!;
  assert.equal(parent.unsupported, undefined);
  assert.ok(option.modifiers.some(mod => mod.stat === 'strength' && mod.kind === 'INC' && mod.value === 15));
  const missing = adaptPoe2Build({ tree: { allocatedNodeIds: ['34566'] } }, { tree });
  assert.ok(missing.sources.find(row => row.id === 'passive:34566')?.unsupported?.some(text => text.includes('choice option')));
});

test('equipped spell levels affect pinned skill rows without changing saved gem requirements', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const gem = skills.gems.find((row: { name: string }) => row.name === 'Firebolt');
  const group = { skillId: gem.id, statSetId: 'FireboltPlayer', level: 1, quality: 0, selected: true };
  const build = { poe2Skills: [group], equipment: { ring: { explicitMods: [{
    text: '+1 to Level of all Spell Skills', stats: [{ id: 'spell_skill_gem_level_+', value: 1 }],
  }] } } };
  const before = JSON.stringify(build);
  const boosted = adaptPoe2Build(build, { skills });
  const levelTwo = adaptPoe2Build({ poe2Skills: [{ ...group, level: 2 }] }, { skills });
  assert.deepEqual(boosted.skill?.damage, levelTwo.skill?.damage);
  assert.equal(boosted.skill?.mechanicProfile?.level, 2);
  assert.equal(boosted.equipment?.find(row => row.kind === 'active-gem')?.requiredLevel, 0);
  assert.equal(levelTwo.equipment?.find(row => row.kind === 'active-gem')?.requiredLevel, 3);
  assert.equal(JSON.stringify(build), before);
  assert.equal(boosted.sources.find(row => row.id === 'equipment:ring')?.unsupported, undefined);
});

test('spell levels do not raise attack levels and missing boosted rows stay unresolved', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const skewer = skills.gems.find((row: { name: string }) => row.name === 'Skewer');
  const equipment = { 'main-hand': { weapon: { physicalDamageMin: 10, physicalDamageMax: 20,
    attackTimeMs: 1000, baseCritChance: 5, accuracy: 50 } }, ring: { explicitMods: [{ text: '+1 to Level of all Spell Skills',
    stats: [{ id: 'spell_skill_gem_level_+', value: 1 }] }] } };
  const group = { skillId: skewer.id, level: 1, quality: 0, selected: true };
  const input = adaptPoe2Build({ equipment, poe2Skills: [group] }, { skills });
  assert.equal(input.skill?.mechanicProfile?.level, 1);
  const firebolt = skills.gems.find((row: { name: string }) => row.name === 'Firebolt');
  const outOfRange = adaptPoe2Build({ equipment, poe2Skills: [{ ...group, skillId: firebolt.id, statSetId: 'FireboltPlayer', level: 40 }] }, { skills });
  assert.equal(outOfRange.skill, undefined);
  assert.ok(outOfRange.sources.some(row => row.unsupported?.some(text => text.includes('level 41'))));
});

test('gem levels retain distinct rolls and ignore duplicate item representations', () => {
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const gem = skills.gems.find((row: { name: string }) => row.name === 'Firebolt');
  const roll = { text: '+1 to Level of all Spell Skills', stats: [{ id: 'spell_skill_gem_level_+', value: 1 }] };
  const group = { skillId: gem.id, statSetId: 'FireboltPlayer', level: 1, quality: 0, selected: true };
  const input = adaptPoe2Build({ poe2Skills: [group], equipment: {
    ring: { explicit: [roll, roll], explicitMods: [roll, roll], modLines: [roll, roll] },
  } }, { skills });
  assert.equal(input.skill?.mechanicProfile?.level, 3);
  const unresolved = adaptPoe2Build({ poe2Skills: [group], equipment: {
    ring: { explicit: [{ text: '-1 to Level of all Spell Skills', stats: [{ id: 'spell_skill_gem_level_+', value: -1 }] }] },
  } }, { skills });
  assert.ok(unresolved.sources.some(source => source.unsupported?.some(reason => reason.includes('skill applicability are unresolved'))));
});

test('structured gem-level families use exact damage, delivery, and attribute-requirement scopes', () => {
  const cases = [
    ['spell_skill_gem_level_+', '+1 to Level of all Spell Skills', ['Spell', 'Fire', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, true],
    ['fire_spell_skill_gem_level_+', '+1 to Level of all Fire Spell Skills', ['Spell', 'Fire', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, true],
    ['cold_spell_skill_gem_level_+', '+1 to Level of all Cold Spell Skills', ['Spell', 'Cold', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, true],
    ['cold_spell_skill_gem_level_+', '+1 to Level of all Cold Spell Skills', ['Spell', 'Fire', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, false],
    ['lightning_spell_skill_gem_level_+', '+1 to Level of all Lightning Spell Skills', ['Spell', 'Lightning', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, true],
    ['chaos_spell_skill_gem_level_+', '+1 to Level of all Chaos Spell Skills', ['Spell', 'Chaos', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, true],
    ['physical_spell_skill_gem_level_+', '+1 to Level of all Physical Spell Skills', ['Spell', 'Physical', 'Hit'],
      { strength: 0, dexterity: 0, intelligence: 100 }, true],
    ['melee_skill_gem_level_+', '+1 to Level of all Melee Skills', ['Attack', 'Melee', 'Hit'],
      { strength: 100, dexterity: 0, intelligence: 0 }, true],
    ['projectile_skill_gem_level_+', '+1 to Level of all Projectile Skills', ['Attack', 'Projectile', 'Hit'],
      { strength: 0, dexterity: 100, intelligence: 0 }, true],
    ['strength_skill_gem_level_+', '+1 to Level of all Skills with a Strength requirement',
      ['Attack', 'Melee', 'Hit'], { strength: 100, dexterity: 0, intelligence: 0 }, true],
    ['dexterity_skill_gem_level_+', '+1 to Level of all Skills with a Dexterity requirement',
      ['Attack', 'Melee', 'Hit'], { strength: 100, dexterity: 0, intelligence: 0 }, false],
    ['dexterity_skill_gem_level_+', '+1 to Level of all Skills with a Dexterity requirement',
      ['Attack', 'Melee', 'Hit'], { strength: 0, dexterity: 100, intelligence: 0 }, true],
    ['intelligence_skill_gem_level_+', '+1 to Level of all Skills with an Intelligence requirement',
      ['Spell', 'Fire', 'Hit'], { strength: 0, dexterity: 0, intelligence: 100 }, true],
  ] as const;
  for (const [statId, text, types, requirementWeights, applies] of cases) {
    const data = { skills: { gems: [{ id: 'scoped-gem', name: 'Scoped Gem', kind: 'active', gemType: 'active',
      requirementWeights, skillDefinitions: [{ id: 'scoped-definition', primary: true, types, castTimeMs: 1000,
        statSets: [{ id: 'scoped-set', levels: [1, 2].map(level => ({ level,
          damage: { fire: { min: level, max: level + 1 } }, damageEffectiveness: level / 10,
        })) }] }] }] } };
    const input = adaptPoe2Build({ className: 'Warrior', level: 10,
      weaponSets: { '1': { 'main-hand': { weapon: {
        physicalDamageMin: 1, physicalDamageMax: 2, attackTimeMs: 1000, baseCritChance: 5,
      } } } },
      equipment: { amulet: { explicitMods: [{ text, stats: [{ id: statId, value: 1 }] }] } },
      poe2Skills: [{ skillId: 'scoped-gem', level: 1, quality: 0, selected: true }],
    }, data);
    assert.ok(input.skill, statId);
    assert.equal(input.skill.mechanicProfile?.level, applies ? 2 : 1, statId);
    assert.equal(input.sources.find(source => source.id === 'equipment:amulet')?.unsupported, undefined, statId);
  }
});

test('unverified imported supports remain inert and produce a diagnostic', () => {
  const build = { poe2Skills: [{ skillId: 'hit', selected: true, supports: ['support'], supportMetadata: { support: { verified: false } } }] };
  const data = { skills: { gems: [{ id: 'hit' }, { id: 'support', modifiers: [{ stat: 'damage', kind: 'MORE', value: 50 }] }] } };
  const input = adaptPoe2Build(build, data);
  assert.equal(input.sources.some(source => source.id === 'support:support'), false);
  assert.ok(input.sources.some(source => source.unsupported?.some(text => text.includes('compatibility is unverified'))));
});

test('active skill quality is explicit and unsupported nonzero quality remains diagnostic', () => {
  const data = { skills: { gems: [{ id: 'hit', kind: 'active', skillDefinitions: [{ id: 'hit', primary: true,
    types: ['Spell'], castTimeMs: 1000, statSets: [{ id: 'hit', levels: [{ level: 1,
      damage: { fire: { min: 1, max: 2 } } }] }] }] }] } };
  const evaluate = (quality?: number) => adaptPoe2Build({ poe2Skills: [{ skillId: 'hit', level: 1,
    selected: true, ...(quality === undefined ? {} : { quality }) }] }, data);
  assert.ok(evaluate().sources.some(source => source.unsupported?.some(text => text.includes('quality is missing'))));
  assert.ok(evaluate(10).sources.some(source => source.unsupported?.some(text => text.includes('quality effects'))));
  assert.ok(!evaluate(0).sources.some(source => source.unsupported?.some(text => text.includes('quality'))));
});

test('normal quality only bypasses diagnostics for source-proven hit-independent effects', () => {
  const set = { id: 'hit', qualityLines: [{ sourceIds: ['active_skill_base_area_of_effect_radius'] }],
    levels: [{ level: 1, damage: { fire: { min: 1, max: 2 } } }] };
  const data = { skills: { gems: [{ id: 'hit', kind: 'active', skillDefinitions: [{ id: 'hit-grant', primary: true,
    types: ['Spell'], castTimeMs: 1000, statSets: [set] }] }] } };
  const hasQualityIssue = () => adaptPoe2Build({ poe2Skills: [{ skillId: 'hit', level: 1,
    selected: true, quality: 10 }] }, data).sources.some(source =>
      source.unsupported?.some(text => text.includes('quality effects')));
  assert.equal(hasQualityIssue(), false);
  set.qualityLines[0]!.sourceIds = ['active_skill_cast_speed_+%_final'];
  assert.equal(hasQualityIssue(), true);
});

test('normal quality speed uses source thousandths and truncates before applying', () => {
  const id = 'active_skill_cast_speed_+%_final';
  const data = { skills: { gems: [{ id: 'spell', skillDefinitions: [{ id: 'spell-def', primary: true,
    types: ['Spell', 'Hit'], castTimeMs: 1000, statSets: [{ id: 'set',
      qualityLines: [{ text: `{${id}}% more Cast Speed`, sourceIds: [id], valuesById: { [id]: 500 } }],
      levels: [{ level: 1, damage: { fire: { min: 1, max: 2 } } }] }] }] }] } };
  const qualityMod = (quality: number) => adaptPoe2Build({ poe2Skills: [
    { skillId: 'spell', level: 1, quality, selected: true },
  ] }, data).sources.find(source => source.id === 'quality:spell')?.modifiers[0];
  assert.equal(qualityMod(3)?.value, 1);
  assert.equal(qualityMod(20)?.value, 10);
  assert.equal(qualityMod(20)?.kind, 'MORE');
  assert.equal(qualityMod(20)?.stat, 'castSpeed');
  assert.equal(qualityMod(20)?.skillId, 'spell');
});

test('enabled persistent offensive effects block offence even when another group is selected', () => {
  const skills = { gems: [
    { id: 'attack', gemType: 'active', skillDefinitions: [{ id: 'attack-def', primary: true,
      types: ['Spell', 'Hit'], castTimeMs: 1000, statSets: [{ id: 'hit-set',
        levels: [{ level: 1, damage: { fire: { min: 1, max: 2 } } }] }] }] },
    { id: 'buff', gemType: 'spirit', skillDefinitions: [{ id: 'buff-def', primary: true,
      types: ['Persistent', 'HasReservation'], statSets: [{ id: 'buff-set',
        staticLines: [{ text: 'Spells gain 4% of Damage as extra Lightning Damage',
          sourceIds: ['gain_damage_as_extra_lightning'] }], levels: [{ level: 1 }] }] }] },
  ] };
  const evaluate = (enabled: boolean, weaponSet = 1) => adaptPoe2Build({ poe2Skills: [
    { skillId: 'attack', level: 1, quality: 0, selected: true },
    { skillId: 'buff', level: 1, quality: 0, enabled, weaponSet },
  ] }, { skills }).sources.some(source => source.unsupportedIssues?.some(issue =>
    issue.domains.includes('offence') && issue.effect.includes('Persistent skill')));
  assert.equal(evaluate(true), true);
  assert.equal(evaluate(false), false);
  assert.equal(evaluate(true, 2), false);
});

test('persistent defensive effects retain their affected domains', () => {
  const skills = { gems: [
    { id: 'buff', gemType: 'spirit', skillDefinitions: [{ id: 'buff-def', primary: true,
      types: ['Persistent'], statSets: [{ id: 'buff-set',
        staticLines: [{ text: 'You have 20% increased Armour', sourceIds: ['base_armour_+%'] }],
        levels: [{ level: 1 }] }] }] },
  ] };
  const input = adaptPoe2Build({ poe2Skills: [
    { skillId: 'buff', level: 1, quality: 0, enabled: true },
  ] }, { skills });
  assert.ok(input.sources.some(source => source.unsupportedIssues?.some(issue =>
    issue.domains.includes('armour') && !issue.domains.includes('offence'))));
});

test('a source-described series of strikes does not appear as complete offence', () => {
  const data = { skills: { gems: [{ id: 'multi', kind: 'active', skillDefinitions: [{ id: 'multi-grant', primary: true,
    description: 'Advance while hitting enemies around you with a series of spinning Strikes.',
    types: ['Attack', 'Hit', 'Strike', 'Melee'], statSets: [{ id: 'hit', levels: [{ level: 1,
      damageMultiplier: 40, additionalAttackTime: 0 }] }] }] }] } };
  const input = adaptPoe2Build({ weaponSets: { '1': { 'main-hand': { weapon: {
    physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5,
  } } } }, poe2Skills: [{ skillId: 'multi', level: 1, quality: 0, selected: true, skillPart: 1 }] }, data);
  assert.ok(input.skill);
  assert.ok(input.sources.some(source => source.unsupported?.some(text => text.includes('multiple strikes'))));
  assert.equal(evaluatePoe2(input).result.validity['offence.dps']?.status, 'unsupported');
});

test('weapon-local damage rolls affect only the weapon profile and are not global player damage', () => {
  const input = adaptPoe2Build({
    weaponSets: { '1': { 'main-hand': {
      weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5 },
      explicit: ['Adds 5 to 10 Physical Damage', '20% increased Physical Damage'],
    } } },
    poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', baseTime: 1,
      calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } }],
  });
  const weapon = input.sources.find(source => source.id === 'weapon-set-1:main-hand');
  assert.ok(weapon);
  assert.equal(weapon.modifiers.some(modifier => modifier.stat === 'physicalDamage'), false);
  assert.deepEqual(input.skill?.weaponDamage?.physical, { min: 18, max: 36 });
  assert.equal(input.sources.flatMap(source => source.modifiers)
    .some(modifier => modifier.stat === 'damage' || modifier.stat === 'physicalDamage' && modifier.kind === 'INC'), false);
});

test('ordinary item quality reaches the selected weapon and rolled properties only once', () => {
  const build = {
    weaponSets: { '1': { 'main-hand': {
      quality: 20,
      weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000 },
      explicit: ['20% increased Physical Damage'],
    } } },
    poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', baseTime: 1,
      calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } }],
  };
  assert.deepEqual(adaptPoe2Build(build).skill?.weaponDamage?.physical, { min: 14, max: 29 });
  const rolled = { ...build, weaponSets: { '1': { 'main-hand': {
    quality: 20, weapon: { physicalDamageMin: 14, physicalDamageMax: 29, attackTimeMs: 1000, alreadyRolled: true },
    explicit: ['20% increased Physical Damage'],
  } } } };
  assert.deepEqual(adaptPoe2Build(rolled).skill?.weaponDamage?.physical, { min: 14, max: 29 });
});

test('weapon sets, structured local rolls and explicitly rolled properties remain isolated', () => {
  const build = {
    weaponSets: { '1': { 'main-hand': {
      baseStats: { physical_damage_min: 10, physical_damage_max: 20 },
      modifiers: [{ stat: 'physicalDamage', kind: 'BASE', value: 5 }, { stat: 'physicalDamage', kind: 'INC', value: 20 }],
      explicit: ['20% increased Physical Damage'],
      weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000 },
    } }, '2': { 'main-hand': {
      weapon: { physicalDamageMin: 24, physicalDamageMax: 40, attackTimeMs: 1000, alreadyRolled: true },
      explicit: ['20% increased Physical Damage'],
    } } },
    poe2Skills: [1, 2].map(weaponSet => ({ id: 'strike', selected: true, weaponSet, kind: 'attack', baseTime: 1,
      calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } })),
  };
  assert.deepEqual(adaptPoe2Build({ ...build, weaponSet: 1 }).skill?.weaponDamage?.physical, { min: 18, max: 30 });
  assert.deepEqual(adaptPoe2Build({ ...build, weaponSet: 2 }).skill?.weaponDamage?.physical, { min: 24, max: 40 });
});

test('RePoE exact local roll stats preserve ranges and explicitly global damage stays global',()=>{
 const input=adaptPoe2Build({weaponSets:{'1':{'main-hand':{weapon:{physicalDamageMin:10,physicalDamageMax:20,attackTimeMs:1000},explicit:[
  {text:'Adds 5 to 10 Physical Damage',stats:[{id:'local_minimum_added_physical_damage',min:5,max:5},{id:'local_maximum_added_physical_damage',min:10,max:10}]},
  {text:'20% increased Physical Damage',stats:[{id:'local_physical_damage_+%',min:20,max:20}]},
  '15% increased Global Physical Damage',
 ]}}},poe2Skills:[{id:'strike',selected:true,kind:'attack',baseTime:1,calculation:{damageEffectiveness:1,damage:{},kind:'attack'}}]});
 assert.deepEqual(input.skill?.weaponDamage?.physical,{min:18,max:36});
 assert.deepEqual(input.sources.flatMap(source=>source.modifiers).filter(mod=>mod.stat==='physicalDamage').map(mod=>mod.value),[15]);
});

test('identical local and global item text keeps each source record independently', () => {
  const input = adaptPoe2Build({ weaponSets: { '1': { 'main-hand': {
    weapon: { physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000 },
    explicit: [
      { text: '20% increased Physical Damage', stats: [{ id: 'local_physical_damage_+%', value: 20 }] },
      { text: '20% increased Physical Damage', stats: [{ id: 'physical_damage_+%', value: 20 }] },
    ],
  } } }, poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', baseTime: 1,
    calculation: { damageEffectiveness: 1, damage: {}, kind: 'attack' } }] });
  const weapon = input.sources.find(source => source.id === 'weapon-set-1:main-hand');
  assert.deepEqual(input.skill?.weaponDamage?.physical, { min: 12, max: 24 });
  assert.deepEqual(weapon?.modifiers.filter(modifier => modifier.stat === 'physicalDamage')
    .map(modifier => [modifier.kind, modifier.value]), [['INC', 20]]);
});

test('active gem level and selected stat set use exact pinned level rows without fallback', () => {
  const data = { skills: { gems: [{ id: 'fireball', name: 'Fireball', kind: 'active', gemType: 'active',
    skillDefinitions: [{ id: 'fireball-skill', primary: true, types: ['Spell', 'Hit'], castTimeMs: 1000,
      statSets: [
        { id: 'Fireball', levels: [
          { level: 1, statLines: [{ text: 'Deals 1 to 2 Fire Damage', values: [1, 2] }] },
          { level: 2, statLines: [{ text: 'Deals 3 to 4 Fire Damage', values: [3, 4] }] },
        ] },
        { id: 'FireballExplosion', levels: [
          { level: 1, statLines: [{ text: 'Deals 5 to 6 Fire Damage', values: [5, 6] }] },
          { level: 2, statLines: [{ text: 'Deals 7 to 8 Fire Damage', values: [7, 8] }] },
        ] },
      ] }],
  }] } };
  const build = { poe2Skills: [{ skillId: 'fireball', name: 'Fireball', level: 2, selected: true, skillPart: 2 }] };
  const selected = adaptPoe2Build(build, data);
  assert.deepEqual(selected.skill?.damage.fire, { min: 7, max: 8 });
  assert.equal(selected.skill?.baseTime, 1);
  const selectedById = adaptPoe2Build({ poe2Skills: [{ skillId: 'fireball', level: 2, selected: true,
    statSetId: 'FireballExplosion' }] }, data);
  assert.equal(selectedById.skill?.skillPart, 2);
  assert.deepEqual(selectedById.skill?.damage.fire, { min: 7, max: 8 });
  const absent = adaptPoe2Build({ poe2Skills: [{ skillId: 'fireball', level: 3, skillPart: 1, selected: true }] }, data);
  assert.equal(absent.skill, undefined);
  assert.ok(absent.sources.some(source => source.unsupported?.some(reason => reason.includes('level 3'))));
  const ambiguous = adaptPoe2Build({ poe2Skills: [{ skillId: 'fireball', level: 1, selected: true }] }, data);
  assert.equal(ambiguous.skill, undefined);
  assert.ok(ambiguous.sources.some(source => source.unsupported?.some(reason => reason.includes('part is ambiguous'))));
  const mismatch = adaptPoe2Build({ poe2Skills: [{ skillId: 'fireball', level: 1, selected: true,
    statSetId: 'Fireball', skillPart: 2 }] }, data);
  assert.equal(mismatch.skill, undefined);
  assert.ok(mismatch.sources.some(source => source.unsupported?.some(reason => reason.includes('do not identify'))));
});

test('weapon-local speed and critical chance resolve locally while Accuracy joins the player stack', () => {
  const input = adaptPoe2Build({
    baseStats: { baseAccuracy: 0 },
    weaponSets: { '1': { 'main-hand': { weapon: {
      physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5, accuracy: 50,
    }, explicit: [{ text: 'local rolls', stats: [
      { id: 'local_attack_speed_+%', min: 20, max: 20 },
      { id: 'local_critical_strike_chance_+%', min: 20, max: 20 },
      { id: 'local_accuracy_rating_+%', min: 20, max: 20 },
    ] }] } } },
    poe2Skills: [{ id: 'strike', selected: true, kind: 'attack', level: 1,
      calculation: { kind: 'attack', damage: { physical: { min: 1, max: 1 } }, damageEffectiveness: 1 } }],
  });
  assert.ok(Math.abs((input.skill?.baseTime ?? 0) - 1 / 1.2) < 1e-12);
  assert.equal(input.skill?.baseCritChance, 6);
  assert.equal(input.skill?.accuracy, 50);
  const source = input.sources.find(source => source.id === 'weapon-set-1:main-hand');
  assert.deepEqual(source?.modifiers.map(mod => [mod.stat, mod.kind, mod.value, mod.skillKind]),
    [['accuracy', 'INC', 20, 'attack']]);
  assert.equal(calculatePoe2(input).defences.playerAccuracy.value, 60);
});

test('pinned Armour Breaker and Skewer timing rows drive selected-level attack time', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const weaponSets = { '1': { 'main-hand': { weapon: {
    physicalDamageMin: 10, physicalDamageMax: 20, attackTimeMs: 1000, baseCritChance: 5,
  } } } };
  const adapt = (name: string, level: number) => {
    const gem = data.gems.find((row: { name: string }) => row.name === name);
    assert.ok(gem, `${name} is present in the pinned generated skill catalog`);
    const result = adaptPoe2Build({ weaponSets, poe2Skills: [{ skillId: gem.id, level, selected: true }] },
      { characters: characterData, skills: data });
    assert.ok(result.skill, `${name} level ${level} resolves through the production adapter`);
    return result.skill;
  };
  for (const level of [1, 10, 20]) {
    const skill = adapt('Armour Breaker', level);
    assert.equal(skill.baseTime, 1.15);
    assert.equal(skill.baseSpeedModifier, undefined);
  }
  for (const level of [1, 10, 20]) {
    const skill = adapt('Skewer', level);
    assert.equal(skill.baseTime, 1);
    assert.equal(skill.baseSpeedModifier, -30);
  }

  const fasterData = structuredClone(data);
  const fasterGem = fasterData.gems.find((row: { name: string }) => row.name === 'Armour Breaker');
  const fasterRow = fasterGem.skillDefinitions[0].statSets[0].levels.find((row: { level: number }) => row.level === 1);
  fasterRow.attackSpeedModifier = 50;
  const fasterInput = adaptPoe2Build({ weaponSets, poe2Skills: [
    { skillId: fasterGem.id, level: 1, selected: true },
  ] }, { skills: fasterData });
  assert.equal(fasterInput.skill?.baseTime, 1.15);
  assert.equal(fasterInput.skill?.baseSpeedModifier, 50);
  const fasterRate = evaluatePoe2(fasterInput).result.offence?.rate;
  assert.ok(fasterRate !== null && fasterRate !== undefined);
  assert.ok(Math.abs(fasterRate - (1.5 / 1.15)) < 1e-12);

  const missingTimingData = structuredClone(data);
  const missingTimingGem = missingTimingData.gems.find((row: { name: string }) => row.name === 'Armour Breaker');
  const missingTimingRow = missingTimingGem.skillDefinitions[0].statSets[0].levels.find((row: { level: number }) => row.level === 1);
  delete missingTimingRow.additionalAttackTime;
  const missingTiming = adaptPoe2Build({ weaponSets, poe2Skills: [
    { skillId: missingTimingGem.id, level: 1, selected: true },
  ] }, { skills: missingTimingData });
  assert.ok(missingTiming.skill?.mechanicProfile?.dpsReasons?.some(reason => reason.includes('additional attack timing')));
  const untimed = evaluatePoe2(missingTiming).result;
  assert.ok(untimed.offence?.averageHit);
  assert.equal(untimed.offence?.rate, null);
  assert.equal(untimed.offence?.dps, null);
});

test('text-only real weapon rolls resolve locally and supported static hit modifiers apply to the selected skill', () => {
  const data = {
    characters: characterData,
    items: { bases: [{ id: 'shortsword', name: 'Shortsword', itemClass: 'One Hand Sword',
      allowedSlots: ['main-hand', 'off-hand'], requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 },
      baseStats: { physical_damage_min: 6, physical_damage_max: 9, attack_time: 645, critical_strike_chance: 500 } }] },
    skills: {
      skillTypes: ['Attack', 'Hit', 'Melee', 'Physical'],
      gems: [
        { id: 'skewer', name: 'Skewer', kind: 'active', gemType: 'active', requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 },
          skillDefinitions: [{ id: 'Skewer', primary: true, types: ['Attack', 'Hit', 'Melee', 'Physical'],
            statSets: [{ id: 'SkewerPlayer', levels: [{ level: 1, requiredLevel: 0, damageMultiplier: 90,
              attackSpeedModifier: -30, additionalAttackTime: 0, statLines: [] }] }] }] },
        { id: 'heavy-swing', name: 'Heavy Swing', kind: 'support', gemType: 'support', requirementWeights: { strength: 0, dexterity: 0, intelligence: 0 },
          skillDefinitions: [{ id: 'SupportMeleePhysicalDamagePlayer', supportRules: { allowedTypes: ['Melee'], excludedTypes: null,
            addedTypes: null, supportsGemsOnly: false, costMultiplier: 100 }, statSets: [{
            staticLines: [
              { text: 'Supported Skills deal 35% more Melee Physical Damage',
                sourceIds: ['support_melee_physical_damage_+%_final'],
                valuesById: { 'support_melee_physical_damage_+%_final': 35 } },
              { text: 'Supported Skills have 10% less Attack Speed',
                sourceIds: ['support_melee_physical_damage_attack_speed_+%_final'],
                valuesById: { 'support_melee_physical_damage_attack_speed_+%_final': -10 } },
            ], levels: [{ level: 1, statLines: [] }],
          }] }] },
      ],
    },
  };
  const input = adaptPoe2Build({ className: 'Warrior', level: 10,
    weaponSets: { '1': { 'main-hand': { itemId: 'shortsword', baseId: 'shortsword', explicit: [
      'Adds 2 to 5 Physical Damage', 'Adds 2 to 5 Fire Damage',
      '49% increased Physical Damage', '7% increased Attack Speed', '16% increased Critical Hit Chance',
    ] } } },
    poe2Skills: [{ groupId: 'skewer', skillId: 'skewer', name: 'Skewer', level: 1, quality: 0, selected: true,
      weaponSet: 1, supports: ['heavy-swing'], supportMetadata: { 'heavy-swing': { level: 1, quality: 0, verified: true } } }],
  }, data);
  assert.deepEqual(input.skill?.weaponDamage?.physical, { min: 12, max: 21 });
  assert.deepEqual(input.skill?.weaponDamage?.fire, { min: 2, max: 5 });
  assert.equal(input.skill?.baseTime, 1 / 1.66);
  assert.equal(input.skill?.baseCritChance, 5.8);
  const supportModifiers = input.sources.find(source => source.id === 'support:heavy-swing')?.modifiers ?? [];
  assert.deepEqual(supportModifiers.map(modifier => [modifier.stat, modifier.kind, modifier.value, modifier.skillId]), [
    ['physicalDamage', 'MORE', 35, 'skewer'], ['attackSpeed', 'MORE', -10, 'skewer'],
  ]);
  assert.equal(input.sources.find(source => source.id === 'skill:skewer')?.unsupported?.length ?? 0, 0);
});

test('armour local rolls resolve once before character-wide modifiers are applied', () => {
  const data = {
    characters: characterData,
    items: { bases: [{ id: 'steel-plate', name: 'Steel Plate', itemClass: 'Body Armour',
      baseStats: { armour: 100 }, requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 } }] },
  };
  const input = adaptPoe2Build({ className: 'Warrior', level: 10, equipment: {
    'body-armour': { itemId: 'steel-plate', baseId: 'steel-plate', explicit: [{
      text: '20% increased Armour', stats: [{ id: 'local_armour_+%', min: 20, max: 20 }],
    }] },
  } }, data);
  const result = evaluatePoe2(input).result;
  assert.equal(result.resources.armour.value, 120);
  assert.equal(result.requirements[0]?.status, 'met');
});

test('rating increases on an item without a local defence base remain character modifiers', () => {
  const input = adaptPoe2Build({ equipment: {
    ring: { explicit: ['20% increased Armour'] },
    'body-armour': { baseStats: { armour: 100 }, explicit: ['20% increased Armour'] },
  } });
  assert.deepEqual(input.sources.flatMap(source => source.modifiers)
    .filter(modifier => modifier.stat === 'armour')
    .map(modifier => [modifier.kind, modifier.value]), [['INC', 20], ['BASE', 120]]);
});

test('unknown item classes do not inherit the currently equipped slot', () => {
  const input = adaptPoe2Build({ equipment: { helmet: { itemId: 'unknown', itemClass: 'Unknown',
    requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 } } } }, { characters: characterData });
  const row = input.equipment?.find(item => item.slot === 'helmet');
  assert.ok(row);
  assert.equal(row.allowedSlots, undefined);
  assert.equal(row.requirementsKnown, false);
});

test('local attribute requirement rolls use the pinned base without double reduction', () => {
  const data = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
  const mod = data.mods.find((row: { id: string }) => row.id === 'ReducedLocalAttributeRequirements1');
  const base = data.bases.find((row: { modPool?: string[]; requirements?: { strength: number } }) =>
    row.modPool?.includes(mod.id) && (row.requirements?.strength ?? 0) > 0);
  assert.ok(base && mod);
  const requirements = base.requirements;
  const item = { baseId: base.id, itemClass: base.itemClass, requirements,
    explicit: [{ id: mod.id, text: mod.text, stats: mod.stats }] };
  const get = (value: object) => adaptPoe2Build({ equipment: { 'main-hand': value } }, { items: data })
    .equipment?.find(row => row.slot === 'main-hand');
  const expected = Object.fromEntries(['strength', 'dexterity', 'intelligence'].map(attribute =>
    [attribute, Math.floor(requirements[attribute] * 0.85)]));
  assert.deepEqual(get(item)?.requiredAttributes, expected);
  assert.deepEqual(get({ ...item, requirements: { ...requirements, ...expected } })?.requiredAttributes, expected);
  assert.equal(get({ ...item, requirements: { ...requirements, strength: 999 } })?.requirementsKnown, false);
});

test('candidate equipment requirements use the canonical engine attributes without a full result pass', () => {
  const data = {
    characters: characterData,
    tree: { nodes: { '10': { id: '10', stats: ['+5 to Strength'] } } },
    items: { bases: [{ id: 'steel-helm', name: 'Rusted Greathelm', itemClass: 'Helmet',
      allowedSlots: ['helmet'], requirements: { level: 10, strength: 16 } }] },
  };
  const build = { className: 'Warrior', level: 10, tree: { allocatedNodeIds: ['10'] } };
  const input = adaptPoe2Build(build, data);
  const candidate = { id: 'steel-helm', baseId: 'steel-helm', itemClass: 'Helmet', allowedSlots: ['helmet'] };
  const requirement = candidatePoe2Requirement(input, build, data, candidate, 'helmet');
  assert.equal(requirement?.status, 'met');
  assert.deepEqual(requirement?.deficits, {});
});

test('a two-handed candidate cannot use Strength from the shield it will remove', () => {
  const data = { characters: characterData };
  const shield = { itemId: 'shield', itemClass: 'TowerShield', allowedSlots: ['off-hand'],
    name: 'Strong shield', requirements: { level: 1, strength: 0, dexterity: 0, intelligence: 0 },
    explicit: [{ text: '+30 to Strength', stats: [{ id: 'additional_strength', min: 30, max: 30 }] }] };
  const build = {
    className: 'Warrior', level: 10, weaponSet: 2, weaponSets: { 2: { 'off-hand': shield } },
    calculation: { campaignRewards: {
      'act4.ngamahu.strength': 'absent', 'act4.ngamahu.fire-resistance': 'absent',
    } },
  };
  const input = adaptPoe2Build(build, data);
  const preview = (itemClass: string) => candidatePoe2Requirement(input, build, data, {
    itemId: 'test-mace', itemClass, allowedSlots: ['main-hand'],
    requirements: { level: 1, strength: 40, dexterity: 0, intelligence: 0 },
  }, 'main-hand');
  assert.equal(preview('One Hand Mace')?.status, 'met');
  const twoHand = preview('Two Hand Mace');
  assert.equal(twoHand?.status, 'unmet');
  assert.equal(twoHand?.deficits.strength, 28);
  assert.equal(build.weaponSets[2]['off-hand'], shield);
});

test('equipped sceptres resolve exact intrinsic Spirit from pinned base metadata', () => {
  const items = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8'));
  const base = items.bases.find((row: { name: string }) => row.name === 'Stoic Sceptre');
  assert.ok(base);
  const input = adaptPoe2Build({ className: 'Warrior', level: 10, baseStats: { baseSpirit: 0 }, equipment: {
    'main-hand': { itemId: base.id, baseId: base.id },
  } }, { characters: characterData, items });
  const source = input.sources.find(row => row.id === 'weapon-set-1:main-hand');
  assert.notEqual(source?.unsupportedIssues?.some(issue => issue.effect.includes('unresolved intrinsic Spirit') &&
    issue.domains.includes('spirit')), true);
  assert.deepEqual(source?.modifiers.filter(modifier => modifier.stat === 'spirit')
    .map(modifier => [modifier.kind, modifier.value]), [['BASE', 100]]);
  assert.equal(evaluatePoe2(input).result.resources.spirit.value, 100);
  const isolated = calculatePoe2({ version: 1, ruleset: poe2Rules.id, sources: [source!],
    pools: { life: 100, spirit: 0 }, weaponSet: 1 });
  assert.equal(isolated.reservation.capacity.value, 100);
  assert.notEqual(isolated.validity['resources.life']?.status, 'unsupported');
  const unrelated = adaptPoe2Build({ equipment: { ring: { itemClass: 'Ring' } } }, { items });
  assert.equal(unrelated.sources.some(row => row.unsupported?.some(reason => reason.includes('intrinsic Spirit'))), false);
});

test('explicit pinned base Spirit is applied once when game data supplies it', () => {
  const items = { bases: [{ id: 'sceptre-base', itemClass: 'Sceptre', baseStats: { spirit: 75 } }] };
  const input = adaptPoe2Build({ equipment: { 'main-hand': { baseId: 'sceptre-base' } } }, { items });
  assert.deepEqual(input.sources.flatMap(source => source.modifiers)
    .filter(modifier => modifier.stat === 'spirit').map(modifier => [modifier.kind, modifier.value]), [['BASE', 75]]);
  assert.equal(input.sources.some(source => source.unsupported?.some(reason => reason.includes('intrinsic Spirit'))), false);
});

test('local sceptre Spirit increase resolves once and remains weapon-set scoped', () => {
  const items = { bases: [{ id: 'sceptre-base', itemClass: 'Sceptre', baseStats: { spirit: 100 } }] };
  const sceptre = { itemId: 'sceptre-base', baseId: 'sceptre-base', explicitMods: [{
    text: '15% increased Spirit', stats: [{ id: 'local_spirit_+%', value: 15 }],
  }] };
  const build = { className: 'Warrior', level: 1, baseStats: { baseSpirit: 0 },
    weaponSets: { '1': { 'main-hand': sceptre }, '2': { 'main-hand': sceptre } } };
  const data = { characters: characterData, items };
  const firstSet = adaptPoe2Build(build, data);
  const firstSource = firstSet.sources.find(source => source.id === 'weapon-set-1:main-hand');
  assert.deepEqual(firstSource?.modifiers.filter(modifier => modifier.stat === 'spirit')
    .map(modifier => [modifier.kind, modifier.value]), [['BASE', 115]]);
  assert.equal(firstSource?.unsupported, undefined);
  assert.equal(firstSet.sources.some(source => source.id === 'weapon-set-2:main-hand'), false);
  assert.equal(evaluatePoe2(firstSet).result.resources.spirit.value, 115);
  const secondSet = adaptPoe2Build({ ...build, weaponSet: 2 }, data);
  assert.equal(secondSet.sources.some(source => source.id === 'weapon-set-1:main-hand'), false);
  assert.deepEqual(secondSet.sources.find(source => source.id === 'weapon-set-2:main-hand')?.modifiers
    .filter(modifier => modifier.stat === 'spirit').map(modifier => [modifier.kind, modifier.value]), [['BASE', 115]]);
  assert.equal(evaluatePoe2(secondSet).result.resources.spirit.value, 115);
});

test('mixed local defence and global rolls retain each independent source', () => {
  const input = adaptPoe2Build({ equipment: { chest: {
    baseStats: { armour: 100 },
    explicitMods: [
      { text: '20% increased Armour and Stun Threshold', stats: [
        { id: 'local_armour_and_stun_threshold_+%', value: 20 },
      ] },
      { text: '20% increased Armour and 10% increased maximum Life', stats: [
        { id: 'local_armour_+%', value: 20 }, { id: 'maximum_life_+%', value: 10 },
      ] },
    ],
  } } });
  const source = input.sources.find(row => row.id === 'equipment:chest')!;
  assert.equal(source.modifiers.find(mod => mod.stat === 'armour')?.value, 140);
  assert.equal(source.modifiers.find(mod => mod.stat === 'life')?.value, 10);
  assert.ok(source.unsupportedIssues?.some(issue => issue.domains.includes('stunThreshold')));
  assert.equal(source.unsupported, undefined);
});

test('pinned Beetle’s local armour and flat stun threshold rolls resolve independently', () => {
  const input = adaptPoe2Build({ equipment: { chest: {
    baseStats: { armour: 100 },
    explicitMods: [{ id: 'LocalArmourAndStunThreshold1', text: '10% increased Armour\n+11 to Stun Threshold', stats: [
      { id: 'local_physical_damage_reduction_rating_+%', value: 10 },
      { id: 'stun_threshold_+', value: 11 },
    ] }],
  } } });
  const source = input.sources.find(row => row.id === 'equipment:chest')!;
  assert.deepEqual(source.modifiers.map(mod => [mod.stat, mod.value]), [['armour', 110]]);
  assert.ok(source.unsupportedIssues?.some(issue => issue.domains.includes('stunThreshold')));
  assert.equal(source.unsupported, undefined);
});

test('unknown structured sibling remains unresolved without discarding a known roll', () => {
  const input = adaptPoe2Build({ equipment: { chest: {
    baseStats: { armour: 100 },
    explicitMods: [{ text: '20% increased Armour and an unknown effect', stats: [
      { id: 'local_armour_+%', value: 20 }, { id: 'unknown_sibling', value: 5 },
    ] }],
  } } });
  const source = input.sources.find(row => row.id === 'equipment:chest')!;
  assert.equal(source.modifiers.find(mod => mod.stat === 'armour')?.value, 120);
  assert.ok(source.unsupported?.some(effect => effect.includes('Unresolved structured item effect')));
});

test('text-only added attack damage retains scope and unverified spell text remains unresolved', () => {
  for (const [actor, kind] of [['Attacks', 'attack']] as const) {
    const mods = parsePoe2StatLine(`Adds 2 to 7 Chaos Damage to ${actor}`, 'ring');
    assert.deepEqual(mods.map(mod => [mod.stat, mod.skillKind, mod.damageRange]),
      [['chaosDamage', kind, { min: 2, max: 7 }]]);
  }
  assert.deepEqual(parsePoe2StatLine('Adds 2 to 7 Chaos Damage to Spells', 'ring'), []);
  assert.deepEqual(parsePoe2StatLine('Adds 7 to 2 Chaos Damage to Spells', 'ring'), []);
  assert.deepEqual(parsePoe2StatLine('Adds 2 to 7 Chaos Damage to Spells while moving', 'ring'), []);
});

test('structured spell and attack pairs reject conditional and mismatched identities', () => {
  const pair = (actor: string, element: string) => [
    { id: `${actor}_minimum_added_${element}_damage`, value: 3 },
    { id: `${actor}_maximum_added_${element}_damage`, value: 8 },
  ];
  const input = adaptPoe2Build({ equipment: { ring: { explicitMods: [
    { stats: pair('spell', 'fire') },
    { stats: pair('attack', 'cold') },
    { text: 'Adds 3 to 8 Fire Damage to Spells while moving', stats: pair('spell', 'fire') },
    { stats: [pair('spell', 'fire')[0], pair('spell', 'cold')[1]] },
    { stats: pair('spell', 'fire').map(stat => ({ ...stat, id: stat.id + '_while_unarmed' })) },
  ] } } });
  const mods = input.sources.flatMap(source => source.modifiers);
  assert.deepEqual(mods.filter(mod => mod.damageRange).map(mod => [mod.stat, mod.skillKind, mod.damageRange]),
    [['coldDamage', 'attack', { min: 3, max: 8 }]]);
  assert.ok(input.sources.some(source => source.unsupported?.length));
});

test('unlinked spell physical damage remains unresolved', () => {
  const sources = adaptPoe2Build({ equipment: { ring: { explicitMods: [
    { stats: [{ id: 'spell_physical_damage_+%', value: 25 }] },
  ] } } }).sources;
  assert.deepEqual(sources.flatMap(source => source.modifiers), []);
  assert.ok(sources.some(source => source.unsupported?.length));
  const parsed = parsePoe2StatLine('15% reduced [Spell] [Physical] Damage', 'node');
  assert.deepEqual(parsed, []);
  assert.deepEqual(parsePoe2StatLine('15% increased Spell Physical Damage while moving', 'node'), []);
});

test('structured composite attack ranges retain independent components', () => {
  const sources = adaptPoe2Build({ equipment: { ring: { explicitMods: [{ stats: [
    { id: 'attack_minimum_added_fire_damage', value: 2 },
    { id: 'attack_maximum_added_fire_damage', value: 7 },
    { id: 'attack_minimum_added_cold_damage', value: 1 },
    { id: 'attack_maximum_added_cold_damage', value: 4 },
    { id: 'additional_strength', value: 9 },
  ] }] } } }).sources;
  const mods = sources.flatMap(source => source.modifiers);
  assert.deepEqual(mods.filter(mod => mod.damageRange).map(mod => [mod.stat, mod.skillKind, mod.damageRange]),
    [['fireDamage', 'attack', { min: 2, max: 7 }], ['coldDamage', 'attack', { min: 1, max: 4 }]]);
  assert.ok(mods.some(mod => mod.stat === 'strength' && mod.value === 9));
  assert.ok(sources.filter(source => source.kind === 'equipment').every(source => !source.unsupported?.length));
});

test('passive class overrides use the normalized character identity', () => {
  const data = {
    characters: { classes: [{ name: 'Warrior' }] },
    tree: { nodes: { p: { id: 'p', stats: ['+5 to Dexterity'] } },
      classNodeOverrides: { Warrior: { p: { stats: ['+5 to Strength'] } } } },
  };
  const source = adaptPoe2Build({ tree: { allocatedNodeIds: ['p'] } }, data)
    .sources.find(row => row.id === 'passive:p');
  assert.deepEqual(source?.modifiers.map(mod => [mod.stat, mod.value]), [['strength', 5]]);
});

test('weapon-handed passive damage uses the active weapon base and selected attack', () => {
  const data = {
    items: { bases: [{ id: 'sword', tags: ['twohand', 'sword'], itemClass: 'Two Hand Sword' }] },
    tree: { nodes: { p: { id: 'p', stats: [
      '15% increased Damage with Two Handed Weapons',
      '11% increased Damage with One Handed Weapons',
      '8% increased Physical Damage with Swords',
    ] } } },
    skills: { gems: [{ id: 'strike', skillDefinitions: [
      { id: 'strike', primary: true, types: ['Attack', 'Melee'] },
    ] }] },
  };
  const source = adaptPoe2Build({ tree: { allocatedNodeIds: ['p'] },
    weaponSets: { '1': { 'main-hand': { baseId: 'sword' } } },
    poe2Skills: [{ skillId: 'strike', selected: true }],
  }, data).sources.find(row => row.id === 'passive:p');
  assert.deepEqual(source?.modifiers.map(mod => [mod.stat, mod.value, mod.skillId, mod.skillKind]),
    [['damage', 15, 'strike', 'attack'], ['physicalDamage', 8, 'strike', 'attack']]);
  assert.equal(source?.unsupported?.length ?? 0, 0);
});

test('attack area damage requires an unambiguous selected delivery', () => {
  const evaluate = (types: string[]) => adaptPoe2Build({
    tree: { allocatedNodeIds: ['p'] }, poe2Skills: [{ skillId: 'attack', selected: true }],
  }, {
    tree: { nodes: { p: { id: 'p', stats: ['12% increased [Attack] Area Damage'] } } },
    skills: { gems: [{ id: 'attack', skillDefinitions: [{ id: 'attack', primary: true, types }] }] },
  }).sources.find(source => source.id === 'passive:p')!;
  assert.deepEqual(evaluate(['Attack', 'Area']).modifiers.map(mod => [mod.stat, mod.value, mod.skillId]),
    [['attackDamage', 12, 'attack']]);
  assert.equal(evaluate(['Attack']).modifiers.length, 0);
  assert.ok(evaluate(['Attack', 'Area', 'Melee']).unsupported?.length);
  assert.ok(evaluate(['Attack', 'Area', 'Projectile']).unsupported?.length);
});

test('delivery damage on passives is restricted to the resolved selected skill', () => {
  const data = {
    tree: { nodes: { p: { id: 'p', stats: ['12% increased Projectile Damage'] } } },
    skills: { gems: [{ id: 'projectile', skillDefinitions: [{ id: 'projectile', primary: true, types: ['Spell', 'Projectile'] }] }] },
  };
  const build = { tree: { allocatedNodeIds: ['p'] }, poe2Skills: [{ skillId: 'projectile', selected: true }] };
  const result = adaptPoe2Build(build, data);
  const mod = result.sources.find(source => source.id === 'passive:p')?.modifiers[0];
  assert.deepEqual([mod?.stat, mod?.kind, mod?.value, mod?.skillId], ['damage', 'INC', 12, 'projectile']);
  const mixed = { ...data, skills: { gems: [{ id: 'projectile', skillDefinitions: [
    { id: 'projectile', primary: true, types: ['Spell', 'Projectile', 'Area'] },
  ] }] } };
  const unresolved = adaptPoe2Build(build, mixed).sources.find(source => source.id === 'passive:p');
  assert.equal(unresolved?.modifiers.length, 0);
  assert.ok(unresolved?.unsupported?.length);
});
