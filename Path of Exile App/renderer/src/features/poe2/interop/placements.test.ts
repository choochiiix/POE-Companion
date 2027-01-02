import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBuild } from '../evaluation.ts';
import { placementReview } from './placements.ts';
import { encounterConditions, encounterReview, encounterScenario, hasWindDancer, type ImportedEncounter } from './encounter.ts';

const read = (name: string) => JSON.parse(readFileSync('renderer/public/poe2/' + name + '.json', 'utf8'));
const data = { tree: read('tree/tree'), characters: read('character/classes') };
const rune = { kind: 'rune', slot: 'Gloves Rune #1', name: 'Greater Glacial Rune' };
const build = {
  className: 'Monk', ascendancy: 'Martial Artist', level: 89,
  tree: { allocatedNodeIds: ['39552', '39595'] },
  equipment: { gloves: { itemClass: 'Gloves', requirements: { dexterity: 89 } } },
  pobSource: { placements: [rune], referenceStats: [{ name: 'Life', value: 99999 }] },
};

test('ascendancy assignments survive reload but only contribute while their prerequisite is present', () => {
  const saved = JSON.stringify(build);
  const active = evaluateBuild(JSON.parse(saved), data).input;
  const contribution = (input: typeof active) => input.sources.find(row => row.id === 'passive:39552:Gloves Rune #1');
  assert.deepEqual(contribution(active)?.modifiers.map(m => [m.stat, m.value]), [['coldResistance',18]]);
  assert.deepEqual(active.equipment?.find(row => row.slot === 'gloves')?.requiredAttributes, {});
  const removed = evaluateBuild({ ...build, tree: { allocatedNodeIds: [] } }, data).input;
  assert.equal(contribution(removed), undefined);
  assert.equal(removed.equipment?.find(row => row.slot === 'gloves')?.requiredAttributes?.dexterity, 89);
  assert.deepEqual(evaluateBuild({ ...build, pobSource: { placements: [rune] } }, data).input, active);
  assert.equal(JSON.stringify(build), saved);
});

test('duplicate or unknown rune assignments do not stack', () => {
  for (const placements of [[rune,rune], [{ ...rune, slot: 'Gloves Rune #2' }], [{ ...rune, name: 'Unknown' }]]) {
    assert.ok(placementReview({ ...build, pobSource: { placements } }, data.tree).every(row => !row.effects.length));
  }
});

test('explicit encounter conditions preserve false and never infer charge counts or chill magnitude', () => {
  const referenceInputs = ['conditionEnemyChilled','conditionEnemyBleeding','usePowerCharges','conditionEnemyIgnited']
    .map((name,i) => ({ name, attributes: { boolean: i ? 'true' : 'false' } }));
  assert.deepEqual(encounterConditions({ referenceInputs }), {
    targetChilled: false, enemyBleeding: true, enemyIgnited: true,
  });
  assert.equal(encounterConditions({ referenceInputs: [...referenceInputs, referenceInputs[0]] }).targetChilled, undefined);
});

test('Time-Lost jewel membership follows allocation, node type, boundary and active set', () => {
  const raw = [
    'Rarity: RARE', 'Test Jewel', 'Time-Lost Emerald', 'Radius: Small',
    'Prefix: {range:1}JewelRadiusLightningDamage', 'Suffix: {range:0}JewelRadiusAttackSpeed',
    'Implicits: 0', '{prefix}Small Passive Skills in Radius also grant 2% increased Lightning Damage',
    '{suffix}Notable Passive Skills in Radius also grant 1% increased Attack Speed',
  ].join('\n');
  const placements = [{ kind: 'jewel', slot: 'a', name: 'Test Jewel', raw, itemId: '1' }];
  const nodes = Object.fromEntries(['jewelSocket','small','notable','keystone','small','small'].map((type,i) => {
    const id = 'abcdef'[i];
    return [id, { id, x: [0,840,100,200,841,300][i], y: 0, type }];
  }));
  const review = (ids: string, weaponSet = 1) => placementReview({
    weaponSet, tree: { allocatedNodeIds: [...ids], nodeWeaponSets: { c: [1] } }, pobSource: { placements },
  }, { nodes })[0];
  assert.deepEqual(review('abcde').members, ['b','c']);
  assert.deepEqual(review('abcde').effects, ['2% increased Lightning Damage','1% increased Attack Speed']);
  assert.deepEqual(review('abcde',2).members, ['b']);
  assert.deepEqual(review('bcde').effects, []);
  assert.deepEqual(review('abcdef').members, ['b','c','f']);
  placements[0].raw = raw.replace('2% increased', '9% increased');
  assert.deepEqual(review('abcde').effects, []);
});

test('charm assignments keep their trigger while deactivated by capacity or source flag', () => {
  const charm = { kind: 'charm', slot: 'Charm 2', name: 'Test', enabled: true,
    raw: 'Rarity: MAGIC\nTest Thawing Charm of Ice\nImplicits: 1\nUsed when you become Frozen' };
  const review = (charmSlots: number, enabled = true) => placementReview({
    equipment: { belt: { charmSlots } }, pobSource: { placements: [{ ...charm, enabled }] },
  }, data.tree)[0];
  assert.match(review(2).reason, /Assigned/);
  assert.match(review(1).reason, /Inactive/);
  assert.match(review(2, false).reason, /Disabled/);
  assert.ok(review(1).details.includes('Used when you become Frozen'));
  assert.deepEqual(review(2).effects, []);
});

test('nearby counts are independent and a charge toggle never supplies a count', () => {
  const referenceInputs: Array<{name: string; attributes: Record<string,string>}> = [
    { name: 'multiplierNearbyEnemies', attributes: { number: '1' } },
    { name: 'multiplierNearbyRareOrUniqueEnemies', attributes: { number: '1' } },
    { name: 'usePowerCharges', attributes: { boolean: 'true' } },
  ];
  const rows = encounterReview({ referenceInputs });
  assert.deepEqual(rows.map(row => row.display), [1, 1, 'On']);
  assert.match(rows[2].status, /unspecified/);
  referenceInputs[0].attributes.number = '0';
  assert.match(encounterReview({ referenceInputs })[1].status, /exceed/);
  assert.deepEqual(encounterConditions({ referenceInputs }), {});
});

test('Heart of the Well requires one active socket and four independently matched rolls', () => {
  const raw = ['Rarity: UNIQUE', 'Heart of the Well', 'Diamond', 'Limited to: 1', 'Implicits: 0',
    '{desecrated}{range:0}Gain (9-15)% of Damage as Extra Cold Damage',
    '{desecrated}{range:1}(2-3)% increased Attack Speed',
    '{desecrated}{range:1}(6-12)% increased Critical Damage Bonus',
    '{desecrated}{range:0}(5-10)% of Physical Damage prevented Recouped as Life'].join('\n');
  const nodes = Object.fromEntries(['a','b'].map(id => [id,{id,x:1,y:1,type:'jewelSocket'}]));
  const placements = ['a','b'].map(slot => ({kind:'jewel',slot,itemId:slot,name:'Heart of the Well',raw}));
  const review = (ids: string) => placementReview({ tree: {allocatedNodeIds:[...ids]}, pobSource:{placements} }, {nodes});
  assert.equal(review('a')[0].effects.length, 4);
  assert.equal(review('a')[0].effects[1], '3% increased Attack Speed');
  assert.ok(review('ab').every(row => !row.effects.length));
  assert.equal(review('b')[1].effects.length, 4);
  const gain = (ids: string) => evaluateBuild({ className: 'Monk', level: 89,
    tree: {allocatedNodeIds:[...ids]}, pobSource: {placements} }, { ...data, tree:{...data.tree, nodes} })
    .input.sources.flatMap(s => s.modifiers).filter(m => m.stat === 'damageGainAs');
  assert.deepEqual(gain('a').map(m => [m.gainAs, m.value]), [[{from:'all',to:'cold'},9]]);
  assert.deepEqual(gain('ab'), []);
  assert.deepEqual(gain(''), []);
  const recoup = (ids: string) => evaluateBuild({ className: 'Monk', level: 89,
    tree: {allocatedNodeIds:[...ids]}, pobSource: {placements} }, { ...data, tree:{...data.tree, nodes} },
    0, 0, { damage: {physical: 100, cold: 200} }).result.incomingHit?.lifeRecoup;
  assert.deepEqual(recoup('a'), { percent: 5, prevented: 0, amount: 0 });
  assert.equal(recoup('ab'), undefined);
  assert.equal(recoup(''), undefined);
  placements[0].raw = raw.replace('(2-3)', '(2-30)');
  assert.equal(review('a')[0].effects.length, 0);
});

test('deferred recovery from an ascendancy rune cannot invalidate Dexterity', () => {
  const placement = { kind: 'rune', name: 'Greater Inspiration Rune', slot: 'Helmet Rune #1' };
  const input = evaluateBuild({ ...build, pobSource: { placements: [placement] } }, data).input;
  const source = input.sources.find(row => row.id === 'passive:39552:Helmet Rune #1');
  assert.deepEqual(source?.unsupportedIssues?.map(issue => issue.domains), [['recovery']]);
  assert.equal(source?.unsupported, undefined);
});

test('scenario context preserves recent crit and charge intent, and applies Wind Dancer only on the active set', () => {
  const referenceInputs: NonNullable<ImportedEncounter['referenceInputs']> = [
    {name:'conditionCritRecently',attributes:{boolean:'false'}},
    {name:'multiplierNearbyEnemies',attributes:{number:'1'}},
    {name:'multiplierNearbyRareOrUniqueEnemies',attributes:{number:'1'}},
    {name:'usePowerCharges',attributes:{boolean:'true'}},
    {name:'windDancerStacks',attributes:{number:'3'}},
    {name:'DisableEHPGainOnBlock',attributes:{boolean:'true'}},
  ];
  const scenario = encounterScenario({referenceInputs},true);
  assert.deepEqual(scenario, {critRecently:false,nearbyEnemies:1,nearbyRareOrUniqueEnemies:1,
    usePowerCharges:true,windDancerStacks:3});
  assert.equal(encounterScenario({referenceInputs}).windDancerStacks,undefined);
  const skills = read('skills/data');
  const group = {groupId:'test', skillId:'Metadata/Items/Gem/SkillGemWindDancer',level:16,quality:0,
    enabled:true,weaponSet:1,supports:[]};
  assert.equal(hasWindDancer([group,group],1),false);
  const character = {className:'Monk',level:89,poe2Skills:[group]};
  const resolve = (weaponSet: number, stacks: number) => evaluateBuild({ ...character, weaponSet },
    { ...data, skills },0,0,undefined,{supportCombat:{windDancerStacks:stacks}}).input.sources
    .find(s=>s.id==='skill:wind-dancer:stages')?.modifiers;
  assert.equal(resolve(1,3)?.[0].value,30);
  assert.equal(resolve(1,1)?.[0].value,10);
  assert.equal(resolve(2,3),undefined);
  assert.equal(resolve(1,4),undefined);
  assert.equal(resolve(1,0),undefined);
  referenceInputs[1].attributes.number='0';
  assert.equal(encounterScenario({referenceInputs}).nearbyEnemies,undefined);
  assert.equal(encounterScenario({referenceInputs}).nearbyRareOrUniqueEnemies,undefined);
});
