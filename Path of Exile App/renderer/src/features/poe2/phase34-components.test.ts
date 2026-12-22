import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';
import { actionLimits, evaluateActionLimit, type ActionLimit } from '../../../../calculation-engine/poe2/action-limits.ts';
import { breakOnHit, breakSupport, withBreakSupport } from '../../../../calculation-engine/poe2/armour-break.ts';
import { armourBreakStats } from '../../../../calculation-engine/poe2/persistent-stats.generated.ts';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { selectedPhysicalConversions } from './attack-profile.ts';
import { persistentComponent, triggerThreshold, projectilePopulation } from '../../../../calculation-engine/poe2/persistent-components.ts';
import { persistentStats } from '../../../../calculation-engine/poe2/persistent-stats.generated.ts';
import { resolvePassiveGemLevels } from '../../../../calculation-engine/poe2/passive-gem-levels.ts';
import { evaluateBuild, evaluateBuildMetricEligibility } from './evaluation.ts';
import { channelRelease, debuffWindow, singlePoison, windowSource } from '../../../../calculation-engine/poe2/effect-window.ts';

const load = (name: string) => JSON.parse(readFileSync(new URL('../../../public/poe2/' + name + '.json', import.meta.url), 'utf8'));
const data = { skills: load('skills/data'), characters: load('character/classes') };
const gem = (name: string) => data.skills.gems.find((g: {name: string}) => g.name === name);
function adapt(name: string, quality = 0, level = 1, fields = {}) {
  const source = gem(name), def = source.skillDefinitions[0];
  return adaptPoe2Build({ className: 'Warrior', level: 10,
    weaponSets: { 1: { 'main-hand': { weapon: { physicalDamageMin: 100, physicalDamageMax: 200,
      attackTimeMs: 1000, baseCritChance: 5 } } } },
    poe2Skills: [{ skillId: source.id, skillDefinitionId: def.id, statSetId: def.statSets[0].id,
      level, quality, supports: [], selected: true, enabled: true, ...fields }] }, data);
}

test('Shattering Spite converts 40% each into fire and lightning while lance effects block total DPS', () => {
  const input = adapt('Shattering Spite');
  assert.equal(input.skill?.intrinsicPhysicalSplits?.length, 2);
  assert.ok(input.skill?.mechanicProfile?.dpsReasons.length);
  const { physical, fire, lightning } = calculatePoe2(input).offence!.damage;
  assert.deepEqual([physical.min, physical.max, fire.min, fire.max, lightning.min, lightning.max],
    [25, 50, 50, 100, 50, 100]);
  const [,a,b] = gem('Shattering Spite').skillDefinitions[0].statSets[0].staticLines;
  assert.equal(selectedPhysicalConversions([a, a]), undefined);
  assert.equal(selectedPhysicalConversions([a, { ...b, valuesById: {} }]), undefined);
  assert.equal(selectedPhysicalConversions([a, { ...b, valuesById: { [b.sourceIds[0]]: 61 } }]), undefined);
});

test('real grenade distinguishes fuse from recharge and applies quality before tick rounding', () => {
  const terms = (quality: number) => adapt('Flash Grenade', quality).componentTiming!.terms;
  assert.deepEqual(terms(0).map(t => t.seconds), [0.85, 5.016]);
  assert.deepEqual(terms(20).map(t => Math.round(t.seconds * 1000)), [850, 4191]);
  assert.equal(adapt('Flash Grenade', 0, 99).componentTiming, undefined);
});

test('level joins cover every positional row and reject wrong grants and missing levels', () => {
  for (const table of persistentStats) {
    const def = data.skills.gems.flatMap((g: {skillDefinitions: unknown[]}) => g.skillDefinitions)
      .find((d: {id: string}) => d.id === table.definition);
    const set = def.statSets.find((s: {id: string}) => s.id === table.id);
    for (const row of set.levels) {
      const result = persistentComponent(def, set, row, 20);
      assert.ok(result, table.id + ' ' + row.level);
      assert.equal(result.kind === 'energy' ? result.levelPercent : result.base, table.values[row.level-1]);
    }
    assert.equal(persistentComponent({ ...def, id: 'wrong' }, set, set.levels[0], 20), undefined);
    assert.equal(persistentComponent(def, set, { level: 41, statLines: [] }, 20), undefined);
    assert.equal(persistentComponent(def, set, { ...set.levels[1], statLines: [] }, 20), undefined);
  }
});

test('per-event energy, cost and reset boundaries do not substitute for missing Spirit data', () => {
  for (const name of ['Cast on Block', 'Curse on Block', 'Cast on Charm Use']) {
    const group = adapt(name, 20, 20).reservationGroups![0]!;
    const c = group.component;
    assert.ok(c?.kind === 'energy' && c.trigger);
    assert.ok(group.unresolved?.length && group.baseSpirit === undefined);
    assert.equal(c.levelPercent, 57);
    assert.equal(c.trigger.free, name === 'Cast on Block');
    assert.equal(c.trigger.centiPerEvent, name === 'Cast on Block' ? 3932.85 : name === 'Curse on Block' ? 3925 : 344,
      name);
    assert.equal(triggerThreshold(c, 1001, 2), undefined);
    assert.equal(triggerThreshold(c, 1000, -1), undefined);
    assert.equal(triggerThreshold(c, 1000, 2, 0), undefined);
  }
  const c = adapt('Cast on Block').reservationGroups![0]!.component!;
  assert.deepEqual(triggerThreshold(c, 1000, 11), { maximum: 100, eventsPerTrigger: 4, crossings: 2, remaining: 75 });
  assert.equal(triggerThreshold(c, 1000, 2, 3), undefined);
  const charm = adapt('Cast on Charm Use').reservationGroups![0]!.component!;
  assert.equal(triggerThreshold(charm, 1000, 12, 10)?.crossings, 2);
});

test('summon counts cap per cast and globally, independently of the owning reservation', () => {
  for (const [name, limit, perCast, life] of [['Raging Spirits',12,2,5000],['Spirits of Solerai',6,1,12000]] as const) {
    const input = adapt(name,20);
    const group = input.reservationGroups![0]!;
    const c = group.component;
    assert.ok(c?.kind === 'population');
    assert.deepEqual([c.limit,c.lifetimeMs], [limit,life]);
    assert.equal(projectilePopulation(c,0,5),0);
    assert.equal(projectilePopulation(c,2,7),2*perCast);
    assert.equal(projectilePopulation(c,100,2),limit);
    assert.equal(projectilePopulation(c,1,-1),undefined);
    assert.equal(projectilePopulation(c,1.5,1),undefined);
    assert.equal(group.unresolved, undefined);
    assert.equal(calculatePoe2({ ...input, pools: { spirit: 30 } }).reservation.used.value,30);
    assert.equal(adapt(name,0,1,{weaponSet:2}).reservationGroups?.length,0);
  }
});

test('Implanted Gems requires one real attribute choice and respects hybrid weights and active sets', () => {
  const treeData = load('tree/tree');
  const tree = { ascendancy: 'Gemling Legionnaire', allocatedNodeIds: ['60287','60287'],
    variantSelections: { '60287': 37397 }, nodeWeaponSets: { '60287': [2] } };
  const input = { tree, treeData, weaponSet: 2, className: 'Mercenary',
    requirementWeights: { intelligence: 50, strength: 50, dexterity: 0 } };
  assert.equal(resolvePassiveGemLevels(input).bonus, 2);
  assert.equal(resolvePassiveGemLevels({ ...input, weaponSet: 1 }).bonus, 0);
  assert.equal(resolvePassiveGemLevels({ ...input, requirementWeights: {} }).known, false);
  tree.variantSelections['60287'] = 63259;
  assert.equal(resolvePassiveGemLevels(input).bonus, 0);
  tree.variantSelections['60287'] = 32952;
  assert.equal(resolvePassiveGemLevels(input).bonus, 2);
  const effects = treeData.nodes['60287'].variantEffects;
  effects.push(effects[0]);
  assert.equal(resolvePassiveGemLevels(input).known, false);
  effects.pop();
  effects[0].stats = ['+200 to Level of all Skills with a [Strength] requirement'];
  assert.equal(resolvePassiveGemLevels(input).known, false);
});

test('connected Gemling path changes Arc level and grenade quality without altering Life', () => {
  const tree = load('tree/tree');
  const fixture = JSON.parse(readFileSync(new URL(
    '../../../../calculation-engine/poe2/validation/reference-driven/phase33-melee-support-inputs.json',
    import.meta.url), 'utf8')).fixtures[0].companionBuild;
  const run = (name: string, selection?: number) => {
    const source = gem(name), def = source.skillDefinitions[0];
    return evaluateBuild({ className: 'Mercenary', ascendancy: 'Gemling Legionnaire', level: 91,
      equipment: {}, calculation: fixture.calculation,
      tree: { ...fixture.tree, className: 'Mercenary', ascendancy: 'Gemling Legionnaire',
        allocatedNodeIds: ['50986','55536','34882','11641','55582','60287'],
        ascendancyPointBudget: 4, passivePointBudget: 90, variantSelections: { '60287': selection } },
      poe2Skills: [{ skillId: source.id, skillDefinitionId: def.id, statSetId: def.statSets[0].id,
        groupId: 'test', level: 1, quality: 0, skillInfusion: 'none', supports: [], selected: true,
        enabled: true, weaponSet: 1 }] }, { ...data, tree, items: load('items/items') }, 0, 0, undefined,
      { noOtherTargets: true, evasion: 0, distanceMeters: 2 });
  };
  const ordinary = run('Arc', 63259);
  for (const [id, expected] of [[32952,11.445],[63259,11.445],[37397,20.71]] as const) {
    const result = run('Arc',id);
    assert.equal(evaluateBuildMetricEligibility(result,'offence.averageHit').status, 'eligible');
    assert.equal(result.result.offence?.averageHit, expected);
    assert.equal(result.result.resources.life.value, ordinary.result.resources.life.value);
  }
  for (const id of [undefined,1234])
    assert.equal(evaluateBuildMetricEligibility(run('Arc', id),'offence.averageHit').status, 'unknown');
  const grenade = run('Flash Grenade',37397);
  assert.equal(grenade.input.componentTiming?.terms.find(term => term.quality !== undefined)?.quality, 4);
});

test('Flameblast stage bonus is linear and never permits excess stages or implies a frequency', () => {
  const source = adapt('Flameblast').effectWindow!.source;
  assert.deepEqual(channelRelease(source, 2), { radiusMetres: 1.2, more: 150, minimum: 17.5, maximum: 27.5 });
  assert.equal(channelRelease(source, 10)?.maximum, 93.5);
  for (const value of [0, 1.5, 11, Infinity, NaN]) assert.equal(channelRelease(source, value), undefined);
});

test('Contagion spread cap, gaps, reapplication and clipping use exact per-minute values', () => {
  const source = adapt('Contagion').effectWindow!.source;
  const result = debuffWindow(source, 10000, [3000,0,9000,3000], 6)!;
  assert.equal(result.activeMs,9000);
  assert.equal(result.uptime,0.9);
  assert.equal(result.perSecond,7.8);
  assert.equal(result.damage,70.2);
  assert.equal(result.baseDecayPerSecond,58 / 60);
  assert.equal(debuffWindow(source,10000,[])!.damage,0);
  assert.equal(debuffWindow(source,5000,[0])!.damage,9.75);
  assert.equal(debuffWindow(source,5000,[0],1)!.damage,19.5);
  for (const invalid of [[-1],[0.5],[5000],[NaN]]) assert.equal(debuffWindow(source,5000,invalid), undefined);
  const quality = adapt('Essence Drain',20,1,{ statSetId:'EssenceDrainDotPlayer' }).effectWindow!.source;
  assert.equal(debuffWindow(quality,8000,[0])!.activeMs,5000);
  assert.equal(debuffWindow(quality,8000,[0])!.perSecond,466 / 60);
  assert.equal(debuffWindow(quality,8000,[0],1),undefined);
  assert.equal(adapt('Essence Drain').effectWindow,undefined);
});

test('Poisonburst cloud isolates a single explicit poison magnitude from the projectile hit', () => {
  const source = adapt('Poisonburst Arrow',20,1,{ statSetId:'PoisonBurstArrowCloudPlayer' }).effectWindow!.source;
  assert.ok(Math.abs(singlePoison(source,100,5000)!.damage - 440) < 1e-9);
  assert.ok(Math.abs(singlePoison(source,100,1500)!.damage - 165) < 1e-9);
  assert.equal(singlePoison(source,NaN,5000),undefined);
  assert.equal(singlePoison(source,-1,5000),undefined);
  assert.equal(singlePoison(source,0,0),undefined);
  assert.equal(adapt('Poisonburst Arrow').effectWindow,undefined);
});

test('all pinned release and duration sets resolve precisely at their own levels', () => {
  for (const [name,part] of [['Contagion',0],['Flameblast',0],['Essence Drain',1],['Poisonburst Arrow',1]] as const) {
    const def = gem(name).skillDefinitions[0], set = def.statSets[part];
    for (const level of set.levels) assert.ok(windowSource(def,set,level,20));
    assert.equal(windowSource({ ...def, id:'wrong' },set,set.levels[0],20),undefined);
    assert.equal(windowSource(def,{ ...set, staticLines:[...set.staticLines,...set.staticLines] },set.levels[0],20),undefined);
    assert.equal(windowSource(def,set,set.levels[0],NaN),undefined);
  }
});

test('repeating opportunities use an explicit origin and a half-open window and never imply hits', () => {
  const term = adapt('Ball Lightning').actionLimits!.terms.find(t => t.operation === 'interval')!;
  assert.equal(term.raw, 200);
  assert.equal(evaluateActionLimit(term, 1000), undefined);
  assert.deepEqual(evaluateActionLimit(term, 1000, 0),
    { kind: 'events', count: 5, lastMs: 800, maximum: false });
  assert.deepEqual(evaluateActionLimit(term, 1001, 200),
    { kind: 'events', count: 5, lastMs: 1000, maximum: false });
  assert.deepEqual(evaluateActionLimit(term, 200, 200),
    { kind: 'events', count: 0, lastMs: null, maximum: false });
  for (const bad of [NaN, -1, 0.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(evaluateActionLimit(term, bad, 0), undefined);
    assert.equal(evaluateActionLimit(term, 500, bad), undefined);
  }
  assert.equal(evaluateActionLimit({ ...term, operation: 'chain' }, 1), undefined);
  const set = gem('Ball Lightning').skillDefinitions[0].statSets[0];
  const source = set.staticLines[term.index];
  const modified = { ...source, valuesById: { [term.id]: 250 } };
  assert.equal(actionLimits({ staticLines: [modified] }, {})[0]?.raw, 250);
  assert.deepEqual(actionLimits({ staticLines: [source, modified] }, {}), []);
  assert.deepEqual(actionLimits(set, {statLines:[source]}), []);
  for (const ids of [[term.id, 'extra'], ['display_' + term.id], []])
    assert.deepEqual(actionLimits({ staticLines: [{ ...source, sourceIds: ids }] }, {}), []);
  assert.equal(adapt('Ball Lightning', 0, 99).actionLimits, undefined);
});

test('Glory, curse delay and projectile restrictions use the selected component only', () => {
  const cry = adapt('Ancestral Cry').actionLimits!.terms.find(t => t.operation === 'glory')!;
  assert.deepEqual(evaluateActionLimit(cry, 99), { kind:'glory', ready:false, deficit:1 });
  assert.deepEqual(evaluateActionLimit(cry, 100), { kind:'glory', ready:true, deficit:0 });
  const delay = adapt('Despair').actionLimits!.terms.find(t => t.operation === 'delay')!;
  assert.deepEqual(evaluateActionLimit(delay, 1499), { kind:'delay', ready:false, remainingMs:1 });
  assert.deepEqual(evaluateActionLimit(delay, 1500), { kind:'delay', ready:true, remainingMs:0 });
  const grenade = adapt('Cluster Grenade').actionLimits!.terms;
  assert.ok(!grenade.some(t => t.operation === 'fixed'));
  const mini = adapt('Cluster Grenade', 0, 1, {statSetId:'ClusterGrenadeMiniPlayer'}).actionLimits!.terms;
  assert.ok(mini.some(t => t.operation === 'fixed'));
  const fork = grenade.find(t => t.operation === 'fork')!;
  assert.deepEqual(evaluateActionLimit(fork, 3), { kind:'blocked', allowed:0, prevented:3 });
  assert.equal(evaluateActionLimit({ ...fork, raw: 0 }, 3), undefined);
});

test('every mapped action limit preserves its raw magnitude and obeys its operation', () => {
  const modes = new Set<string>();
  const checkTerm = (term: ActionLimit) => {
    const { raw, operation } = term;
    modes.add(operation);
    const value = raw * 2;
    const actual = evaluateActionLimit(term, value, 1);
    if (operation === 'interval' || operation === 'lockout') {
      assert.deepEqual(actual, { kind:'events', count:2, lastMs:raw + 1, maximum:operation === 'lockout' });
    } else if (operation === 'minimum') {
      assert.deepEqual(evaluateActionLimit(term, 1), { kind:'duration', ms:raw });
      assert.deepEqual(actual, { kind:'duration', ms:value });
    } else if (operation === 'glory') assert.deepEqual(actual, { kind:'glory', ready:true, deficit:0 });
    else if (term.unit === 'flag') assert.deepEqual(actual, { kind:'blocked', allowed:0, prevented:2 });
    else if (operation === 'perCharge') {
      assert.deepEqual(evaluateActionLimit(term, 3), { kind:'duration', ms:3 * raw });
      assert.equal(evaluateActionLimit(term, Number.MAX_SAFE_INTEGER), undefined);
    } else if (operation === 'delay') assert.deepEqual(actual, { kind:'delay', ready:true, remainingMs:0 });
    else {
      assert.deepEqual(actual, { kind:'duration', ms:raw });
      assert.deepEqual(evaluateActionLimit(term, 1), {kind:'duration', ms:operation === 'grace' ? 0 : 1});
    }
  };
  for (const source of data.skills.gems) {
    if (source.gemType !== 'active') continue;
    for (const def of source.skillDefinitions) for (const set of def.statSets)
      for (const level of set.levels) for (const term of actionLimits(set, level)) {
        const line = set.staticLines[term.index];
        assert.deepEqual(line.sourceIds, [term.id]);
        assert.equal(line.valuesById[term.id], term.raw);
        checkTerm(term);
      }
  }
  assert.equal(modes.size, 13);
});

test('all 120 break rows use the selected level, separate quality pools and no inferred level', () => {
  for (const table of armourBreakStats) {
    const d = data.skills.gems.flatMap((g: { skillDefinitions: unknown[] }) => g.skillDefinitions)
      .find((def: {id:string}) => def.id === table.definition);
    const set = d.statSets.find((s: {id:string}) => s.id === table.id);
    for (const row of set.levels) {
      const line = row.statLines.find((l: {sourceIds:string[]}) => l.sourceIds[0] === 'apply_X_armour_break_on_hit');
      const base = Number(/^Hits Break (\d+) Armour$/.exec(line.text)?.[1]);
      for (const quality of [0,7,20]) {
        const term = breakOnHit(d, set, row, quality)!;
        assert.equal(term.base, base);
        assert.equal(term.increased, table.id === 'ArmourBreakerPlayer' ? 0 : quality);
        assert.equal(term.more, table.id === 'ArmourBreakerPlayer' ? quality : 0);
        assert.ok(Math.abs(term.unrounded - base * (1 + quality / 100)) < 1e-9);
      }
    }
    const row = set.levels[0];
    assert.equal(breakOnHit(d,set,{...row,level:41},20),undefined);
    assert.equal(breakOnHit(d,set,{...row,statLines:[...row.statLines,...row.statLines]},20),undefined);
    assert.equal(breakOnHit(d,set,row,-1),undefined);
    assert.equal(breakOnHit({...d,types:['Spell','Hit']},set,row,20),undefined);
    assert.equal(breakOnHit(d,{...set,qualityLines:[]},row,20),undefined);
    const line = set.qualityLines[0];
    const changed = { ...line, valuesById: { [table.quality]: 1250 } };
    assert.equal(breakOnHit(d,{...set,qualityLines:[changed]},row,3)?.unrounded, table.values[0] * 103 / 100);
  }
});

test('Armour Demolisher changes post-hit Armour loss while the initial hit remains unchanged', () => {
  const before = adapt('Armour Breaker',0);
  const improved = adapt('Armour Breaker',20);
  assert.equal(before.armourBreak?.unrounded,3);
  assert.equal(improved.armourBreak?.unrounded,3.6);
  const average = calculatePoe2(before).offence!.averageHit;
  for (const [name, expected] of [['Armour Demolisher I',5.4],['Armour Demolisher II',6.12],
    ["Uruk's Smelting",6.12]] as const) {
    const support = gem(name);
    const line = support.skillDefinitions[0].statSets[0].staticLines.at(-1);
    assert.equal(breakSupport({ ...line, sourceIds:['display_only'] }),undefined);
    assert.equal(breakSupport({ ...line, valuesById:{} }),undefined);
    const withLink = (enabled: boolean) => adapt('Armour Breaker',20,1,{supports:[support.id],
      supportMetadata:{[support.id]:{enabled,level:1,quality:0}}});
    const linked = withLink(true);
    assert.equal(linked.armourBreak?.unrounded,expected);
    assert.equal(withBreakSupport(linked.armourBreak!,support.id,50),undefined);
    assert.equal(withLink(false).armourBreak?.unrounded,3.6);
    assert.equal(calculatePoe2(linked).offence!.averageHit, average);
  }
});
