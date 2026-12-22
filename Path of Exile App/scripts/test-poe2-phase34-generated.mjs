import assert from 'node:assert/strict';
import { catalog, evidence, hash, read, validation } from './poe2-phase34-evidence.mjs';
import { evaluateBuild, evaluateBuildMetricEligibility } from '../renderer/src/features/poe2/evaluation.ts';

const option = name => process.argv.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1];
const seed = Number(option('seed') ?? 340001);
const replay = option('case') === undefined ? null : Number(option('case'));
assert.ok(Number.isSafeInteger(seed) && seed > 0 && seed <= 0xffffffff);
const data = { characters: catalog('character/classes'), tree: catalog('tree/tree'),
  skills: catalog('skills/data'), items: catalog('items/items') };
const fixture = read(validation + 'reference-driven/phase33-melee-support-inputs.json').fixtures[0].companionBuild;
const names = ['Siege Cascade','Siege Cascade','Siege Cascade','Siege Cascade',
  'Freezing Shards','Ice Nova','Arc','Chaos Bolt','Firebolt','Armour Breaker'];
// Independent level-one range means with zero target resistance and evasion.
// Critical hits deal double damage. Weapon endpoints are rounded separately.
const hit = [3*1.05, 7*1.05, 8.5*1.05, 31*1.05, 2.5*1.11, 7*1.12,
  10.5*1.09, 7*1.07, 8.5*1.08, 5.5*1.05];
const gems = new Map(names.map(name => [name, data.skills.gems.find(g => g.name === name)]));
const base = suffix => data.items.bases.find(row => row.id.endsWith('/' + suffix));
const armour = base('FourBodyStr1'), bow = base('FourCrossbow1');
const wand = data.items.bases.find(row => row.name === 'Withered Wand');
assert.ok(armour.modPool.includes('IncreasedLife1') && wand.skillsGranted.includes(gems.get('Chaos Bolt').id));
const equip = row => ({ itemId: row.id, baseId: row.id, baseType: row.baseType,
  itemClass: row.itemClass, name: row.name, rarity: 'Normal', requirements: row.requirements, explicit: [] });
const total = data.characters.classes.length * 100 * names.length;
const seen = new Set(), counts = {}, pairs = new Set();
function count(dimension, key) {
  const values = counts[dimension] ??= {};
  values[key] = (values[key] ?? 0) + 1;
}
function generate(id) {
  let state = (seed ^ Math.imul(id+1, 0x9e3779b1)) >>> 0;
  const roll = n => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) % n; };
  const n = id % 10;
  const cls = data.characters.classes[Math.floor(id / 1000)];
  const level = 1 + Math.floor(id / 10) % 100;
  const set = 1 + roll(2);
  const value = n === 0 ? 10 : n === 1 ? 19 : 10 + roll(10);
  const gear = { ...equip(armour), rarity: 'Rare', explicit: [{ id: 'IncreasedLife1',
    text: '+' + value + ' to maximum Life', stats: [{ id: 'base_maximum_life', value }] }] };
  const gem = gems.get(names[n]);
  const definition = n < 4 ? gem.skillDefinitions.find(d => d.id === 'siege_cascade') : gem.skillDefinitions[0];
  const selected = n === 9 ? { ...fixture.poe2Skills[0], weaponSet: set } : {
    groupId: 'probe', skillId: gem.id, skillDefinitionId: definition.id, statSetId: definition.statSets[n === 3 ? 1 : 0].id,
    selected: true, enabled: true, supports: [], level: 1, quality: n === 2 || n === 3 ? 20 : 0, weaponSet: set,
    ...(n === 4 ? { projectileHits: 1 + roll(5) } : {}),
    ...(n === 5 ? { skillInfusion: 'none', nearFrostbolt: false } : {}),
    ...(n === 6 ? { skillInfusion: 'none' } : {}) };
  const weapon = n < 4 ? equip(bow) : n === 7 ? equip(wand) : n === 9 ? fixture.weaponSets['1']['main-hand'] : undefined;
  const build = { className: cls.name, level, weaponSet: set, calculation: fixture.calculation,
    equipment: { 'body-armour': gear }, weaponSets: { [set]: weapon ? { 'main-hand': weapon } : {},
      [3-set]: { 'main-hand': equip(bow) } }, poe2Skills: [selected],
    tree: { ...fixture.tree, className: cls.name, allocatedNodeIds: [data.tree.classStartNodeIds[cls.name]],
      passivePointBudget: level - 1 } };
  const context = { noOtherTargets: true, distanceMeters: 2, evasion: 0,
    ...(n < 4 ? { supportCombat: { enemyImmobilised: n !== 0 } } : {}) };
  if (cls.name === 'Mercenary' && level >= 80 && n === 6) {
    build.ascendancy = build.tree.ascendancy = 'Gemling Legionnaire';
    build.tree.allocatedNodeIds.push('55536','34882','11641','55582','60287');
    build.tree.ascendancyPointBudget = 4;
    build.tree.variantSelections = { '60287': [32952,63259,37397][level % 3] };
  }
  if (level >= 40 && (n === 4 || n === 5)) {
    const spirit = data.skills.gems.find(g => g.name === (n === 5 ? 'Spirits of Solerai' : 'Raging Spirits'));
    const def = spirit.skillDefinitions[0];
    build.calculation = structuredClone(fixture.calculation);
    build.calculation.campaignRewards['act1.king-in-mists.spirit'] = 'present';
    build.poe2Skills.push({ groupId: 'summon', skillId: spirit.id, skillDefinitionId: def.id,
      statSetId: def.statSets[0].id, weaponSet: set, level: 1, quality: 20, enabled: true, selected: false, supports: [] });
  }
  return { id, build, context, value, n, stats: cls.baseStats };
}
function verify({build, context, value, n, stats}) {
  const a = evaluateBuild(build, data, 0, 0, undefined, context);
  for (const metric of ['resources.life','resources.mana','offence.averageHit']) {
    const status = evaluateBuildMetricEligibility(a, metric);
    assert.equal(status.status, 'eligible', metric + ' ' + status.reasons.join(' '));
  }
  assert.equal(a.result.resources.life.value, 16 + build.level * 12 + 2 * stats.strength + value);
  assert.equal(a.result.resources.mana.value, 30 + build.level * 4 + 2 * stats.intelligence);
  // Arc has an Intelligence requirement. At level three its 2–36 endpoints
  // and 9% crit chance give a mean of 19 × 1.09.
  const expected = build.tree.variantSelections['60287'] === 37397 ? 19 * 1.09 : hit[n];
  assert.ok(Math.abs(a.result.offence.averageHit - expected) < 1e-9, 'average hit ' + a.result.offence.averageHit);
  if (n < 4) assert.notEqual(evaluateBuildMetricEligibility(a, 'offence.dps').status, 'eligible');
  if (n === 4) assert.equal(a.input.skill.hitsPerUse, build.poe2Skills[0].projectileHits);
  if (build.poe2Skills.length > 1) {
    assert.equal(evaluateBuildMetricEligibility(a, 'reservation.remaining').status, 'eligible');
    assert.equal(a.result.reservation.used.value, 30);
    assert.equal(a.result.reservation.remaining.value, 0);
    assert.equal(a.result.reservation.overReserved, false);
  }
}
function minimized(probe, error) {
  let best = structuredClone(probe);
  for (const path of [['weaponSets',3-best.build.weaponSet],['tree','variantSelections'],['tree','masterySelections'],
    ['tree','attributeSelections'],['calculation','enemy'],['calculation','resistancePenalty']]) {
    const copy = structuredClone(best);
    delete copy.build[path[0]][path[1]];
    try { verify(copy); } catch (e) { if (e.message === error.message) best = copy; }
  }
  return best;
}
const ids = replay === null ? Array.from({length:total}, (_,i) => i) : [replay];
let rejections = 0;
for (const id of ids) {
  assert.ok(Number.isSafeInteger(id) && id >= 0 && id < total);
  const probe = generate(id);
  const { build, context, n, value } = probe;
  const fingerprint = hash(JSON.stringify([build,context]));
  assert.ok(!seen.has(fingerprint), 'Duplicate input ' + id);
  seen.add(fingerprint);
  try {
    verify(probe);
    if (build.poe2Skills.length > 1 || n === 6) {
      const invalid = structuredClone(build);
      if (n === 6) {
        const { supports, supportMetadata } = fixture.poe2Skills[0];
        Object.assign(invalid.poe2Skills[0], { supports, supportMetadata });
      } else invalid.calculation.campaignRewards['act1.king-in-mists.spirit'] = 'absent';
      const result = evaluateBuild(invalid,data,0,0,undefined,context);
      const domain = n === 6 ? 'skill' : 'reservation';
      assert.equal(result.legality[domain], 'illegal');
      assert.equal(evaluateBuildMetricEligibility(result,'offence.averageHit').status,'rejected');
      count('rejection',n === 6 ? 'incompatible support' : 'over-reservation');
      rejections++;
    }
    if (n === 0 || n === 9) {
      const invalid = structuredClone(build);
      if (n === 0) invalid.weaponSets[build.weaponSet] = fixture.weaponSets['1'];
      else invalid.poe2Skills[0].level = 999;
      const a = evaluateBuild(invalid,data,0,0,undefined,context);
      assert.notEqual(evaluateBuildMetricEligibility(a,'offence.averageHit').status,'eligible');
      count('rejection',n === 0 ? 'weapon' : 'level');
      rejections++;
    }
  } catch (error) {
    console.error(JSON.stringify({ seed, id, error: error.message, minimal: minimized(probe,error) }, null, 2));
    throw error;
  }
  count('class',build.className); count('level',build.level); count('skill',names[n]);
  count('weaponSet',build.weaponSet); count('roll',value); count('quality',build.poe2Skills[0].quality);
  count('condition',context.supportCombat?.enemyImmobilised ?? 'independent');
  count('support',build.poe2Skills[0].supports.length ? 'Heavy Swing' : 'none');
  count('variant',build.tree.variantSelections['60287'] ?? 'none');
  count('reservation',build.poe2Skills[1]?.statSetId ?? 'none');
  pairs.add([build.className,build.level,n].join('/'));
}
// A full factorial subset complements the larger stratified sweep. Every
// combination is checked once, so every pair of these dimensions is covered.
function crossedBuilds() {
  const caseIds = new Set();
  const levels = [1, 10, 20, 30, 40, 50, 60, 70, 90, 100];
  const pairCounts = {};
  for (const cls of data.characters.classes) for (const level of levels)
    for (const activeSet of [1,2]) for (const quality of [0,20])
      for (const linked of [false,true]) for (const life of [10,19]) {
        const skill = structuredClone(fixture.poe2Skills[0]);
        skill.weaponSet = activeSet;
        skill.quality = quality;
        if (!linked) { skill.supports = []; skill.supportMetadata = {}; }
        const build = { ...fixture, className: cls.name, level, weaponSet: activeSet,
          weaponSets: { [activeSet]: fixture.weaponSets[1], [3-activeSet]: { 'main-hand':equip(bow) } },
          tree: { ...fixture.tree, className:cls.name, passivePointBudget:level - 1,
            allocatedNodeIds:[data.tree.classStartNodeIds[cls.name]] },
          poe2Skills:[skill], equipment:{'body-armour':{...equip(armour),rarity:'Rare',
            explicit:[{id:'IncreasedLife1', text:'+' + life + ' to maximum Life',
              stats:[{id:'base_maximum_life',value:life}]}]}} };
        const context = {distanceMeters:2, evasion:0};
        const key = hash(JSON.stringify([build,context]));
        assert.ok(!seen.has(key) && !caseIds.has(key), 'Duplicate crossed build ' + key);
        caseIds.add(key);
        const coordinates = {class:cls.name, level, activeSet, quality, linked, life};
        const tags = Object.entries(coordinates);
        for (const [i,[a,x]] of tags.entries()) for (const [b,y] of tags.slice(i + 1)) {
          const values = pairCounts[a + '/' + b] ??= new Set();
          values.add(x + '/' + y);
        }
        const result = evaluateBuild(build,data,0,0,undefined,context);
        const status = evaluateBuildMetricEligibility(result, 'offence.averageHit');
        const detail = JSON.stringify(coordinates) + ' ' + status.reasons.join(' ');
        assert.equal(status.status, 'eligible', detail);
        // 6–10 at 50% gives 3–5. Heavy Swing adds 35% more for 4–7.
        assert.ok(Math.abs(result.result.offence.averageHit - (linked ? 5.5 : 4) * 1.05) < 1e-9, detail);
        assert.equal(result.result.resources.life.value,16 + 12 * level + cls.baseStats.strength * 2 + life,detail);
        assert.equal(result.result.resources.mana.value,30 + 4 * level + cls.baseStats.intelligence * 2,detail);
      }
  const sizes = {class:data.characters.classes.length,level:levels.length,activeSet:2,quality:2,linked:2,life:2};
  assert.equal(caseIds.size,Object.values(sizes).reduce((a,b)=>a*b,1));
  assert.equal(Object.keys(pairCounts).length,15);
  for (const [label,set] of Object.entries(pairCounts)) {
    const [a,b] = label.split('/');
    assert.equal(set.size,sizes[a]*sizes[b],label);
  }
  return {legal:caseIds.size, levels, sizes,
    pairs:Object.fromEntries(Object.entries(pairCounts).map(([label,set])=>[label,set.size]))};
}
const crossed = replay === null ? crossedBuilds() : undefined;
const report = { schemaVersion: 1, seed, uniqueLegal: seen.size + (crossed?.legal ?? 0), classLevelStrata: pairs.size,
  stratifiedLegal: seen.size, crossed,
  expectedRejections: rejections, unexpectedUnavailability: 0, exceptions: 0, counts };
if (replay === null && seed === 340001) {
  assert.ok(seen.size >= 10000 && pairs.size === total && rejections === total * 3 / 10 +
    counts.reservation.RagingSpiritsPlayer + counts.reservation.SpiritsOfSoleraiPlayer);
  if (process.argv.some(s => ['--write','--check'].includes(s)))
    evidence('phase34-generated.json', JSON.stringify(report,null,2) + '\n');
}
console.log(JSON.stringify(report));
