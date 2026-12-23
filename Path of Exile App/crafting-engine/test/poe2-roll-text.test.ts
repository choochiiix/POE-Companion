import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatRolledModifierText, formatSanctifiedModifierText } from '../poe2/roll-text.ts';
import type { ModRecord } from '../poe2/engine.ts';

const catalog = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
  mods: ModRecord[];
};
const sourceMod = (id: string): ModRecord => {
  const mod = catalog.mods.find(row => row.id === id);
  assert.ok(mod, `pinned modifier ${id} exists`);
  return mod;
};

test('unit conversions render the pinned per-minute and permyriad stat values', () => {
  const belt = sourceMod('BeltFlaskChargeGeneration4');
  const chargeStat = belt.stats[0]!;
  const values = { [chargeStat.id]: 32 };
  const before = structuredClone(values);
  assert.equal(formatRolledModifierText(belt, values), 'Flasks gain 0.53 charges per Second');
  assert.deepEqual(values, before);

  const regen = sourceMod('HeistNPCLifeRegenerationRatePercentage2');
  assert.equal(formatRolledModifierText(regen, { [regen.stats[0]!.id]: 78 }),
    'Players and their Minions Regenerate 1.3% of maximum Life per second');
  const leech = sourceMod('LifeLeech2');
  assert.equal(formatRolledModifierText(leech, { [leech.stats[0]!.id]: 645 }),
    'Leech 6.5% of Physical Attack Damage as Life');
  const ritual = sourceMod('TowerRitualChanceForNoCost');
  assert.equal(formatRolledModifierText(ritual, {
    [ritual.stats[0]!.id]: 500, [ritual.stats[1]!.id]: 0,
  }), 'Favours Rerolled at Ritual Altars in Map have 5% chance to cost no Tribute');
});

test('negative raw values render their source text magnitude and preserve template signs', () => {
  const flask = sourceMod('BeltReducedFlaskChargesUsed1');
  assert.equal(formatRolledModifierText(flask, { [flask.stats[0]!.id]: -9 }),
    '9% reduced Flask Charges used');
  const map = sourceMod('MapPlayerMaximumResists1');
  assert.equal(formatRolledModifierText(map, {
    [map.stats[0]!.id]: -3, [map.stats[1]!.id]: 25, [map.stats[2]!.id]: 10,
  }), '-3% maximum Player Resistances\n25% more Waystones found in Area\n10% more Pack size');
});

test('repeated templates map repeated placeholders to their canonical stat rolls', () => {
  const repeatedOne = sourceMod('HeistNPCDamageFullLife1_');
  assert.equal(formatRolledModifierText(repeatedOne, {
    [repeatedOne.stats[0]!.id]: 27,
  }), '27% increased Damage with Hits against Enemies that are on Full Life\n' +
    'Players deal 27% increased Damage with Hits against Enemies that are on Full Life');

  const repeatedTwo = sourceMod('HeistNPCGlobalAddedPhysicalDamage1');
  assert.equal(formatRolledModifierText(repeatedTwo, {
    [repeatedTwo.stats[0]!.id]: 3, [repeatedTwo.stats[1]!.id]: 5,
  }), '3 to 5 added Physical Damage\nPlayers and their Minions have 3 to 5 added Physical Damage');

  const sameRange = sourceMod('MapMonsterStunAilmentThreshold1');
  assert.equal(formatRolledModifierText(sameRange, {
    [sameRange.stats[0]!.id]: 35, [sameRange.stats[1]!.id]: 34,
    [sameRange.stats[2]!.id]: 10, [sameRange.stats[3]!.id]: 13,
  }), 'Monsters have 35% increased Stun Threshold\nMonsters have 34% increased Ailment Threshold\n' +
    '10% more Waystones found in Area\nMonsters have 13% more Effectiveness');
});

test('fixed ranges and explicitly supported source conversions remain bounded', () => {
  const fixed: ModRecord = {
    ...sourceMod('LifeRegeneration1'),
    id: 'FixtureFixedRange',
    text: 'Gain (5-5) charges',
    stats: [{ id: 'fixed', min: 5, max: 5 }],
  };
  assert.equal(formatRolledModifierText(fixed, { fixed: 5 }), 'Gain 5 charges');

  const halved = sourceMod('HeistNPCLockdownTimer1');
  assert.equal(formatRolledModifierText(halved, { [halved.stats[0]!.id]: 10 }),
    '5% increased time before Lockdown');
  const distance = sourceMod('SanctumDodgeRollDistance1');
  assert.equal(formatRolledModifierText(distance, { [distance.stats[0]!.id]: 3 }),
    '+0.3 metres to Dodge Roll distance');
});

test('untranslated hidden or named rolls remain unresolved', () => {
  const named = sourceMod('FishingLureType');
  assert.match(formatRolledModifierText(named, { [named.stats[0]!.id]: 2 }),
    /^Unresolved · FishingLureType · /);
});

test('current exact text resolves the seven pinned coin and Heist flask modifiers', () => {
  const expected: Readonly<Record<string, string>> = {
    AssassinCoinForceofWill1: '9% increased Effect of Arcane Surge on you per ten percent missing Mana',
    AssassinCoinPriceofPower1: 'Spells which do not already consume Power Charges consume a Power Charge if able to deal 13% more Damage',
    AssassinCoinVarashtasIntuition1: '40% of Elemental Damage is taken from Mana before Life',
    HeistNPCIncreasedFlaskChargesGained1: '13% increased Flask Charges gained',
    HeistNPCIncreasedFlaskChargesGained2__: '18% increased Flask Charges gained',
    HeistNPCIncreasedFlaskChargesGained3: '23% increased Flask Charges gained',
    HeistNPCIncreasedFlaskChargesGained4: '28% increased Flask Charges gained',
  };
  for (const [id, text] of Object.entries(expected)) {
    const mod = sourceMod(id);
    const values = Object.fromEntries(mod.stats.map(stat => [stat.id, Math.round((stat.min! + stat.max!) / 2)]));
    assert.equal(formatRolledModifierText(mod, values), text, id);
  }
});

test('map modifiers show only their fixed translated text and validate hidden rolls', () => {
  const armoured = sourceMod('MapMonsterArmoured1');
  const armouredValues = {
    [armoured.stats[0]!.id]: 40, [armoured.stats[1]!.id]: 15, [armoured.stats[2]!.id]: 18,
  };
  assert.equal(formatRolledModifierText(armoured, armouredValues),
    'Monsters are Armoured\n15% more Waystones found in Area\n18% more Magic and Rare Monsters\n' +
    'Rare Monsters have 18% more chance of Monster Modifiers');
  assert.match(formatRolledModifierText(armoured, { ...armouredValues, [armoured.stats[0]!.id]: 56 }),
    /^Unresolved · MapMonsterArmoured1 · /);

  const evasive = sourceMod('MapMonsterEvasive1');
  const evasiveValues = {
    [evasive.stats[0]!.id]: 42, [evasive.stats[1]!.id]: 15, [evasive.stats[2]!.id]: 6,
  };
  assert.equal(formatRolledModifierText(evasive, evasiveValues),
    'Monsters are Evasive\n15% more Waystones found in Area\n6% more Pack size');
});

test('sanctified formatting validates original bounds before rendering scaled effective values', () => {
  const mod = sourceMod('AssassinCoinForceofWill1');
  const id = mod.stats[0]!.id;
  const raw = { [id]: 10 };
  const before = structuredClone(raw);
  assert.equal(formatSanctifiedModifierText(mod, { [id]: 12 }, raw),
    '12% increased Effect of Arcane Surge on you per ten percent missing Mana');
  assert.deepEqual(raw, before);
  assert.match(formatSanctifiedModifierText(mod, { [id]: 13 }, { [id]: 11 }),
    /^Unresolved · AssassinCoinForceofWill1 · /);
  assert.match(formatSanctifiedModifierText(mod, { [id]: 12 }, {}),
    /^Unresolved · AssassinCoinForceofWill1 · /);
  assert.match(formatSanctifiedModifierText(mod, { [id]: 12, unrelated: 1 }, raw),
    /^Unresolved · AssassinCoinForceofWill1 · /);
});

test('pinned modifier audit resolves supported rolls and keeps only four ambiguous IDs unresolved', () => {
  const unresolved: string[] = [];
  for (const mod of catalog.mods) {
    const values = Object.fromEntries(mod.stats.flatMap(stat =>
      stat.min === null || stat.max === null ? [] : [[stat.id, stat.min === stat.max
        ? stat.min : Math.round((stat.min + stat.max) / 2)]]));
    if (formatRolledModifierText(mod, values).startsWith('Unresolved · ')) unresolved.push(mod.id);
  }
  assert.deepEqual(unresolved.sort(), [
    'FishingHookType',
    'FishingLureType',
    'HeistContractBloodlinesModOnMagics_',
    'HeistContractNemesisModOnRares',
  ]);
});
