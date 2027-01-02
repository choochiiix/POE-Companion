import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { activateBeltItem, beltChargesAfter, beltProfile } from '../../../../../calculation-engine/poe2/belt-activation.ts';
import { importedRolls, validatedRollSource } from './roll-edit.ts';
import { bellSequence } from '../../../../../calculation-engine/poe2/tempest-bell.ts';
import { beltReview, satchelEffects } from './belt-review.ts';
import { evaluateBuild } from '../evaluation.ts';
import { comparisonRows } from './comparison.ts';
import { parsePob2Item } from './pob2-items.ts';
import { customSuffix } from './special-rolls.ts';
import type { SupportCombatContext } from '../support-combat-context.ts';

const read = (path: string) => JSON.parse(readFileSync('renderer/public/poe2/' + path + '.json', 'utf8'));
const data = { characters: read('character/classes'), tree: read('tree/tree'), items: read('items/items') };
const base = { className: 'Monk', level: 89 };
const calculate = (supportCombat: SupportCombatContext, build = base) =>
  evaluateBuild(build, data, 0, 0, undefined, { supportCombat });

test('campaign bonuses are opt-in and scale the flat grant once before rounding', () => {
  const initial = calculate({}).result.resources;
  const life = initial.life.value!, mana = initial.mana.value!;
  const rewards = (...ids: string[]) => evaluateBuild({ ...base, calculation: {
    campaignRewards: Object.fromEntries(ids.map(id => [id, 'present'])),
  } }, data).result.resources;
  const all = rewards('act1.candlemass.life', 'act4.hinekora.mana', 'act5.mysterious-vial.life');
  assert.equal(all.life.value, Math.round((life + 20) * 1.05));
  assert.equal(all.mana.value, Math.round(mana * 1.05));
  assert.equal(rewards('act1.candlemass.life').life.value, life + 20);
  assert.equal(rewards('act5.mysterious-vial.life').life.value, Math.round(life * 1.05));
  assert.deepEqual(rewards(), initial);
});

test('each conditional Evasion passive requires its own explicit player state', () => {
  const nodes = Object.values(data.tree.nodes) as {id: string; stats?: string[]}[];
  for (const [phrase, key, on, expected] of [
    ['while you have [EnergyShield|Energy Shield]', 'hasEnergyShield', true, 30],
    ["if you haven't been [Hit] [Recently]", 'wasHitRecently', false, 20],
    ['if you have Hit an Enemy [Recently]', 'hitEnemyRecently', true, 30],
    ['has started in the past 2 seconds', 'startedRechargePast2s', true, 50],
  ] as const) {
    const node = nodes.find(n => n.stats?.some(line => line.startsWith(expected + '% increased [Evasion') && line.includes(phrase)));
    assert.ok(node, phrase);
    const build = { ...base, tree: {allocatedNodeIds: [node.id]} };
    const source = (context: SupportCombatContext) => calculate(context, build).input.sources.find(s => s.id === 'passive:' + node.id);
    const increase = (context: SupportCombatContext) => source(context)?.modifiers.find(m => m.id.includes('evasion-condition'))?.value;
    assert.equal(increase({[key]: on}), expected);
    assert.equal(increase({[key]: !on}), undefined);
    assert.equal(increase({}), undefined);
    assert.ok(source({})?.unsupportedIssues?.some(issue => issue.domains.includes('evasion')));
  }
});

test('inferred suffix remains occupied and contributes both resistances once', () => {
  const suffix = '{tags:chaos_resistance,elemental_resistance,fire_resistance,unveiled_mod,amanamu_mod,elemental,fire,chaos,resistance}{suffix}{desecrated}{custom}{range:0}+(13-17)% to Fire and Chaos Resistances';
  const raw = ['Rarity: RARE','Test Ring','Amethyst Ring','Item Level: 82','Prefix: {range:0.5,1}AddedColdDamage6',
    'Suffix: None','Implicits: 1','{range:0.5}+(7-13)% to Chaos Resistance','{prefix}Adds 12 to 21 Cold damage to Attacks',suffix].join('\n');
  const item = parsePob2Item(raw, data.items).instance;
  assert.equal(item.pobReference.raw, raw);
  for (const source of [raw, raw.replace('{prefix}Adds 12 to 21', '{prefix}{range:0.5,1}Adds (11-13) to (18-21)')]) {
    const original = { ...parsePob2Item(source, data.items).instance, pobItemId: '1' };
    const editor = importedRolls(original, data.items)!;
    assert.equal(editor?.rolls.length, 2);
    assert.equal(editor.preview(editor.rolls[1], 0), 'Adds 12 to 18 Cold damage to Attacks');
    const changed = JSON.parse(JSON.stringify(editor.apply(editor.rolls[1], 0)));
    assert.equal(changed.explicit[0].text, 'Adds 12 to 18 Cold damage to Attacks');
    assert.deepEqual(changed.explicit[1], original.explicit[1]);
    assert.ok(validatedRollSource(changed, data.items)?.includes('Prefix: {range:0.5,0}AddedColdDamage6'));
    assert.equal(importedRolls(changed, data.items)?.undo?.pobItemId, '1');
    assert.equal(importedRolls({ ...changed, priorRollSource: source.replace('Test Ring', 'Different Ring') }, data.items)?.undo, undefined);
  }
  assert.deepEqual(parsePob2Item(raw, data.items).unknown, []);
  const saved = JSON.parse(JSON.stringify({...base, equipment: {'ring-one': item}}));
  const mods = calculate({}, saved).input.sources.find(s => s.id === 'equipment:ring-one')!.modifiers;
  assert.deepEqual(mods.filter(m => m.value === 13).map(m => m.stat).sort(), ['chaosResistance','fireResistance']);
  assert.equal(customSuffix(['Suffix: None'],[suffix], 'Ring', 64), undefined);
  assert.equal(customSuffix(['Suffix: None'],[suffix,suffix], 'Ring', 82), undefined);
  assert.equal(customSuffix(['Suffix: None'],[suffix.replace('13-17','13-18')], 'Ring', 82), undefined);
  const combo = '{tags:unveiled_mod,amanamu_mod}{suffix}{desecrated}{custom}{range:0.066667}(25-40)% chance to build an additional Combo on Hit';
  assert.equal(customSuffix(['Suffix: None'], [combo], 'Warstaff', 79)?.stats[0].min, 26);
  assert.equal(customSuffix(['Suffix: None'], [combo], 'Ring', 79), undefined);
});

test('Warstaff sockets and transformed rolls retain attack scope and disappear on removal', () => {
  const gloves = parsePob2Item(['Rarity: RARE','Test Gloves','Fists of Stone','Item Level: 82',
    'Prefix: HandWrapsAddedColdDamage1','Suffix: {range:0}HandWrapsCriticalMultiplier1',
    'Implicits: 0','{prefix}Attacks Gain 10% of Damage as Extra Cold Damage',
    '{suffix}{range:0}+(0.5-0.8)% to Critical Hit Chance'].join('\n'), data.items).instance;
  const staff = data.items.bases.find((x: {name: string}) => x.name === 'Sinister Quarterstaff');
  const sockets = [
    {id: 'Metadata/Items/SoulCores/SoulCoreElemental',effects:['Attacks with this Weapon Penetrate 25% Elemental Resistances']},
    {id: 'Metadata/Items/SoulCores/RuneSpecial6',effects:['Gain 5% of Damage as Extra Damage of all Elements']},
  ];
  const resolve = (active: boolean) => evaluateBuild({...base, ascendancy:'Martial Artist',
    equipment: {gloves, 'main-hand': {baseId:staff.id, sockets:active ? sockets : []}},
    tree: {allocatedNodeIds: active ? ['39595'] : []}}, data).input.sources.flatMap(row => row.modifiers);
  const mods = resolve(true);
  assert.deepEqual(mods.filter(m => m.stat === 'damageGainAs').map(m => [m.gainAs?.to,m.value,m.skillKind]),
    [['fire',5,undefined],['cold',5,undefined],['lightning',5,undefined],['cold',10,'attack']]);
  assert.equal(mods.find(m => m.stat === 'elementalPenetration')?.skillKind, 'attack');
  assert.equal(mods.find(m => m.stat === 'critChance')?.value, 0.5);
  assert.ok(!resolve(false).some(m => ['elementalPenetration','damageGainAs','critChance'].includes(m.stat)));
  sockets[0].effects[0] = 'Attacks with this Weapon Penetrate 99% Elemental Resistances';
  assert.ok(!resolve(true).some(m => m.stat === 'elementalPenetration'));
});

test('charm and flask event previews enforce triggers, charges and belt capacity', () => {
  const charm = beltProfile({cost:20, charges:40, duration:4, life:null, mana:null}, 1, 'cold-hit',
    {reducedCost:15, grantsPowerCharge:true});
  assert.equal(activateBeltItem(charm, 'frozen', 40).active, false);
  assert.equal(activateBeltItem(charm, 'cold-hit', 16).active, false);
  assert.equal(activateBeltItem(charm, 'cold-hit', 41).active, false);
  assert.deepEqual(activateBeltItem(charm, 'cold-hit', 17),
    {active:true, remaining:0, duration:4, powerChargesGranted:1, recovery:undefined});
  const row = {slot:'Charm 2', kind:'charm', raw:['Rarity: MAGIC','Test Thawing Charm','Quality: 0',
    'Implicits: 1','Used when you become Frozen','29% increased Duration','23% increased maximum Charges'].join('\n')};
  assert.match(beltReview(row, {belt:{charmSlots:2}}).details[0], /40 of 49/);
  assert.match(beltReview(row, {belt:{charmSlots:1}}).reason, /Inactive/);
  assert.match(beltReview({...row,enabled:false}, {belt:{charmSlots:2}}).reason, /Disabled/);
  const instant = beltProfile({life:920,mana:null,cost:10,charges:75,duration:3}, 20, 'manual',
    {instant:true,reducedCost:27,reducedRecovery:50});
  assert.deepEqual([instant.recovery?.amount,instant.cost,instant.duration], [552,7,0]);
  const constant = beltProfile({life:null,mana:185,cost:10,charges:75,duration:2}, 20, 'constant',
    {reducedRecovery:79});
  assert.equal(activateBeltItem(constant,'manual',75).active,false);
  assert.equal(activateBeltItem(constant,'constant',0).active,true);
  assert.equal(constant.recovery?.amount,46.62);
});

test('Satchel charge progress and Life recovery require a verified belt and stay local to the event', () => {
  const raw = ['Rarity: UNIQUE', "Shavronne's Satchel", 'Fine Belt', 'Charm Slots: 2', 'Item Level: 80',
    'Implicits: 2', 'Has 2 Charm Slots', '{range:1}Flasks gain (0.25-0.33) charges per Second',
    '{range:0}(20-30)% reduced Flask Life Recovery rate', '{range:0}+(20-30) to Intelligence',
    '{range:0}(20-30)% increased Flask Charges gained',
    'Life Recovery from Flasks also applies to Energy Shield', 'Corrupted'].join('\n');
  const belt = satchelEffects(parsePob2Item(raw, data.items).instance);
  assert.ok(belt);
  const profile = { ...beltProfile({life:100,mana:null,duration:4,cost:7,charges:70},0,'manual',{}), belt };
  assert.equal(beltChargesAfter(profile, 6, 2), 6);
  assert.equal(beltChargesAfter(profile, 6, 3), 7);
  assert.equal(beltChargesAfter(profile, 69, 100), 70);
  const use = activateBeltItem(profile, 'manual', 7);
  assert.equal(use.active && use.energyShieldRecovery, 100);
  assert.equal(use.active && use.duration, 5);
  const instant = activateBeltItem({ ...profile, duration:0 }, 'manual', 7);
  assert.equal(instant.active && instant.duration, 0);
  assert.equal(satchelEffects(parsePob2Item(raw.replace('0.33','0.35'), data.items).instance), undefined);
});

test('Bell components require their own state and never use weapon speed as sustained DPS', () => {
  const skills = read('skills/data');
  const staff = data.items.bases.find((x: {name: string}) => x.name === 'Sinister Quarterstaff');
  const skillId = 'Metadata/Items/Gem/SkillGemTempestBell';
  const support = 'Metadata/Items/Gem/SupportGemAncestralCallTwo';
  const run = (skillPart: number, state: SupportCombatContext) => evaluateBuild({ ...base,
    equipment: { 'main-hand': { baseId: staff.id, baseStats: staff.baseStats, explicit: [] } },
    poe2Skills: [{ groupId:'test', skillId, level:16, quality:20, selected:true, enabled:true, weaponSet:1,
      skillPart, supports:[support], supportMetadata:{ [support]:{level:1,quality:0,enabled:true} } }],
  }, { ...data, skills }, 0, 0, undefined, { supportCombat: state });
  const plain = { bellHitsTaken:1, bellUnboosted:true, bellFireAilment:false,
    bellLightningAilment:false, bellColdAilment:false };
  const slam = run(2, plain), wave = run(3, plain);
  assert.equal(run(1, plain).result.offence, null);
  for (const hit of [slam, wave]) {
    assert.ok(hit.result.offence?.averageHit);
    assert.equal(hit.result.offence.dps, null);
    assert.equal(hit.result.offence.rate, null);
    assert.equal(hit.input.skill?.supportMechanicsVerified, true);
  }
  assert.equal(run(3, {}).input.skill?.supportMechanicsVerified, false);
  assert.equal(run(2, { ...plain, bellColdAilment:true }).result.offence?.averageHit, slam.result.offence?.averageHit);
  assert.ok(run(3, { ...plain, bellColdAilment:true }).result.offence!.averageHit > wave.result.offence!.averageHit);
  assert.ok(run(3, { ...plain, bellHitsTaken:2 }).result.offence!.averageHit > wave.result.offence!.averageHit);
});

test('Bell distinguishes combo sources, set switches, delay, destruction and cooldown', () => {
  const setup = { adept: true, master: true, switched: true, strikes: 1, otherAttackHits: 1,
    extraComboEvents: 0, rechargeDelayMs: 900, hitTimesMs: [0, 299, 300, 5999, 6000] };
  const result = bellSequence(setup)!;
  assert.equal(result.remainingDelay, 100);
  assert.deepEqual(result.events.map(row => row.hit), [1, undefined, 3, 4, undefined]);
  assert.equal(bellSequence({ ...setup, master: false })?.combo, 0);
  assert.equal(bellSequence({ ...setup, adept: false })?.placed, false);
  assert.equal(bellSequence({ ...setup, adept: false, extraComboEvents: 2 })?.placed, true);
  assert.equal(bellSequence({ ...setup, hitTimesMs: [10, 9] }), undefined);
  assert.equal(bellSequence({ ...setup, hitTimesMs: Array.from({length:11}, (_, i) => i*300) })?.events[10].reason, 'Bell destroyed');
});

test('comparison retains all rows and never supplies missing, duplicate or stale totals', () => {
  const stats = Array.from({length: 119}, (_, i) => ({name: ['Life','Mana','Mana','TotalDPS','Evasion'][i] ?? 'Future' + i, value: i}));
  const initial = calculate({});
  const result = comparisonRows(stats, initial);
  assert.equal(result.length, 119);
  assert.equal(result[0].original, 0);
  assert.equal(result[0].breakdown?.value, initial.result.resources.life.value);
  assert.equal(result[1].reason, 'Duplicate source statistic.');
  assert.equal(result[2].current, undefined);
  assert.match(result[3].reason!, /context/);
  assert.equal(result[4].mapped, true);
  assert.ok(comparisonRows(stats, initial, true).every(row => row.delta === undefined && !row.breakdown));
  const updated = calculate({}, JSON.parse(JSON.stringify({...base, pobSource: {referenceStats: stats}})));
  assert.deepEqual(updated.result.resources, initial.result.resources);
});
