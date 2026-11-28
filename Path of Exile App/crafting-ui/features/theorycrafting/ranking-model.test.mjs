import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTheorycraftingIndex } from './index-model.js';
import { analyzeTheorycrafting, skillProfile, targetCost } from './ranking-model.js';

const fireball = { id: 'fireball', name: 'Fireball', type: 'active', tags: ['spell', 'fire', 'projectile'], rules: { skillTypes: ['Spell', 'Damage', 'Fire', 'Projectile'] }, mechanics: { isDirectHit: true, rules: { skillTypes: ['Spell', 'Damage', 'Fire', 'Projectile'] } } };
const spark = { id: 'spark', name: 'Spark', type: 'active', tags: ['spell', 'lightning', 'projectile'], rules: { skillTypes: ['Spell', 'Damage', 'Lightning', 'Projectile'] }, mechanics: { isDirectHit: true, rules: { skillTypes: ['Spell', 'Damage', 'Lightning', 'Projectile'] } } };
const attackSupport = { id: 'attack-support', name: 'Attack Damage Support', type: 'support', rules: {}, stats: ['Supported Skills deal 30% more Attack Damage'] };
const fireSupport = { id: 'fire-support', name: 'Fire Damage Support', type: 'support', rules: {}, stats: ['Supported Skills deal 30% more Fire Damage'] };
const nodes = {
  root: { id: 'root', classStartIndex: 3, out: ['travel'] },
  travel: { id: 'travel', isNotable: true, out: ['fire-notable', 'mastery'] },
  'fire-notable': { id: 'fire-notable', isNotable: true, name: 'Heart of Flame', stats: ['20% increased Fire Damage', 'Fire Damage Penetrates 4% Fire Resistance'], in: ['travel'] },
  mastery: { id: 'mastery', isMastery: true, name: 'Fire Mastery', in: ['travel'], masteryEffects: [{ effect: 1, stats: ['Fire Exposure you inflict applies an extra -5% to Resistance'] }] },
  'attack-notable': { id: 'attack-notable', isNotable: true, name: 'Blade Master', stats: ['20% increased Attack Damage'], in: ['root'] },
  'asc-root': { id: 'asc-root', ascendancyName: 'Elementalist', isAscendancyStart: true, out: ['discord'] },
  discord: { id: 'discord', ascendancyName: 'Elementalist', isNotable: true, name: 'Mastermind of Discord', stats: ['Exposure you inflict applies an extra -25% to Resistance'], in: ['asc-root'] },
};
const doryani = {
  id: 'doryani', name: "Doryani's Prototype", itemClass: 'Body Armour', explicit: [
    { text: 'Deal no Non-Lightning Damage' },
    { text: 'Lightning Resistance does not affect Lightning Damage taken' },
    { text: 'Nearby Enemies have Lightning Resistance equal to yours' },
  ],
};
const baseIndex = {
  skills: [fireball, spark],
  supports: [attackSupport, fireSupport],
  uniques: [doryani],
  nodes,
  rules: [
    {
      id: 'test.fire-mastery', target: 'skill', relation: 'mastery-synergy',
      match: { masteryEffectIds: [1], allTags: ['fire'], allSkillTypes: ['Damage'] },
      conditions: ['The Fire Mastery cluster must be allocated first'], evidence: 'conditional',
    },
    {
      id: 'test.doryani-spark', target: 'skill', relation: 'lightning-hit-synergy',
      match: { uniqueIds: ['doryani'], allTags: ['lightning'], allSkillTypes: ['Spell', 'Damage'], excludeSkillTypes: ['DamageOverTime'] },
      conditions: ['Lightning direct hit required'], evidence: 'conditional',
    },
    {
      id: 'test.replica-fireball', target: 'skill', relation: 'fire-hit-synergy', exampleSkillIds: ['fireball'],
      match: { uniqueIds: ['replica'], allTags: ['fire', 'spell'], allSkillTypes: ['Spell', 'Damage'], excludeSkillTypes: ['DamageOverTime'] },
      conditions: ['Fire direct hit required'], evidence: 'conditional',
    },
  ],
};
const scenario = { characterClass: 'Witch', roots: ['root'], allocatedNodeIds: ['root'], passivePoints: 113, ascendancyPoints: 8 };

test('skill ranking rejects attack-only tags and prices Heart of Flame without shared travel totals', () => {
  const result = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'skill', id: 'fireball' }, scenario });
  assert.ok(result.suggestions.some(row => row.name === 'Fire Damage Support'));
  assert.ok(!result.suggestions.some(row => row.name === 'Attack Damage Support'));
  const heart = result.suggestions.find(row => row.name === 'Heart of Flame');
  assert.deepEqual(heart.costs, { passivePoints: 2, ascendancyPoints: 0, nodeIds: ['travel', 'fire-notable'] });
  assert.equal(heart.evidence, 'rule-based');
});

test('mastery requires a cluster prerequisite and reports an allocated target at zero cost', () => {
  const unallocated = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'skill', id: 'fireball' }, scenario });
  const mastery = unallocated.suggestions.find(row => row.kind === 'mastery');
  assert.equal(mastery.costs.passivePoints, 2);
  const allocated = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'skill', id: 'fireball' }, scenario: { ...scenario, allocatedNodeIds: ['root', 'travel'] } });
  assert.deepEqual(allocated.suggestions.find(row => row.kind === 'mastery').costs, { passivePoints: 1, ascendancyPoints: 0, nodeIds: ['mastery'] });
});

test('unique-first Doryani selection only suggests lightning hits and suppresses numeric claims', () => {
  const result = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'unique', id: 'doryani' }, scenario, calculationData: { compareUnique: () => ({ baseline: 10, alternative: 20 }) } });
  assert.deepEqual(result.suggestions.filter(row => row.kind === 'skill').map(row => row.name), ['Spark']);
  assert.equal(result.suggestions.find(row => row.name === 'Spark').comparison, undefined);
  assert.match(result.suggestions.find(row => row.name === 'Spark').conditions.join(' '), /suppressed/i);
});

test('ascendancy pricing uses ascendancy points and stable ordering', () => {
  const result = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'skill', id: 'fireball' }, scenario: { ...scenario, ascendancy: 'Elementalist', roots: ['root', 'asc-root'] } });
  const discord = result.suggestions.find(row => row.name === 'Mastermind of Discord');
  assert.deepEqual(discord.costs, { passivePoints: 0, ascendancyPoints: 1, nodeIds: ['discord'] });
  const repeat = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'skill', id: 'fireball' }, scenario: { ...scenario, ascendancy: 'Elementalist', roots: ['root', 'asc-root'] } });
  assert.deepEqual(result.suggestions.map(row => row.id), repeat.suggestions.map(row => row.id));
});

test('unreachable targets are retained with a diagnostic condition and no misleading cost', () => {
  const isolated = { ...baseIndex, nodes: { ...nodes, isolated: { id: 'isolated', isNotable: true, name: 'Fire Isolated', stats: ['10% increased Fire Damage'] } } };
  const result = analyzeTheorycrafting({ index: isolated, selection: { kind: 'skill', id: 'fireball' }, scenario });
  const row = result.suggestions.find(item => item.name === 'Fire Isolated');
  assert.ok(row);
  assert.equal(row.costs, undefined);
  assert.match(row.conditions[0], /No legal path/);
});

test('targetCost does not mutate allocation input', () => {
  const input = { ...scenario, allocatedNodeIds: new Set(['root']) };
  const before = [...input.allocatedNodeIds];
  targetCost({ ...baseIndex, nodes: new Map(Object.entries(nodes)) }, nodes['fire-notable'], input);
  assert.deepEqual([...input.allocatedNodeIds], before);
});

test('a mastery requires a connected notable and cannot be used as a travel shortcut', () => {
  const synthetic = {
    root: { id: 'root', classStartIndex: 3, out: ['small'] },
    small: { id: 'small', out: ['mastery'] },
    mastery: { id: 'mastery', isMastery: true, out: ['notable'] },
    notable: { id: 'notable', isNotable: true },
  };
  const start = { ...scenario, allocatedNodeIds: new Set(['root', 'notable']) };
  assert.match(targetCost({ nodes: synthetic }, synthetic.mastery, start).reason, /connected notable/i);
  const cleared = { ...scenario, allocatedNodeIds: new Set(['root']) };
  assert.equal(targetCost({ nodes: synthetic }, synthetic.notable, cleared).reachable, false);
});

test('over-budget paths are reported as unavailable instead of looking affordable', () => {
  const result = analyzeTheorycrafting({ index: baseIndex, selection: { kind: 'skill', id: 'fireball' }, scenario: { ...scenario, passivePoints: 1 } });
  const heart = result.suggestions.find(row => row.name === 'Heart of Flame');
  assert.equal(heart.costs, undefined);
  assert.match(heart.conditions.join(' '), /only 1 remain/);
});

test('card summaries are concise and actor-safe across the local active-gem index', async () => {
  const [skillsData, catalogData, treeData] = await Promise.all([
    readFile(new URL('../../skills-data.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../catalog-data.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../../data-sources/pob-tree-3_29/tree.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  const index = createTheorycraftingIndex({ skillsData, catalogData, treeData });
  assert.equal(index.skills.active.length, 559, 'the pinned active-gem option count remains visible to the selector');
  for (const skill of index.skills.active) {
    const profile = skillProfile(skill);
    if (profile.minion || profile.triggered || profile.proxy || profile.types.has('damageovertime')) assert.equal(profile.directHit, false, `${skill.name} must not cross the hit actor boundary`);
    if (profile.aura && !profile.attack) assert.equal(profile.directHit, false, `${skill.name} utility aura effects are not direct-hit actors`);
  }
  const smite = index.skills.active.find(row => row.name === 'Smite');
  assert.equal(skillProfile(smite).directHit, true, 'Smite is an attack hit even though its gem also grants an aura');
  const glacialCascade = index.skills.active.find(row => row.name === 'Glacial Cascade');
  assert.deepEqual(skillProfile(glacialCascade).damageTypes, ['cold'], '100% Physical to Cold conversion scopes outgoing scaling to Cold');
  assert.ok(skillProfile(glacialCascade).sourceDamageTypes.includes('physical'), 'The physical base remains available for source-sensitive effects');
  const minionNames = ['Absolution', 'Raise Zombie'];
  for (const name of minionNames) {
    const skill = index.skills.active.find(row => row.name === name);
    assert.equal(skillProfile(skill).directHit, false, `${name} is not a player hit actor`);
    const result = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: skill.id } });
    assert.deepEqual(result.suggestions, []);
    assert.match(result.diagnostics.join(' '), /minion|secondary/i);
  }
  const fire = index.skills.active.find(row => row.name === 'Fireball');
  const result = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: fire.id } });
  assert.ok(result.suggestions.length <= 32, 'the model returns a bounded shortlist rather than a full index dump');
  assert.ok(result.suggestions.every(row => row.summary && row.summary.length <= 120), 'every card has a concise front-of-card summary');
  assert.ok(result.suggestions.every(row => !row.keyCondition || !/legal path|travel is priced|full compatibility|No imported type-rule conflict/i.test(row.keyCondition)), 'compact conditions omit generic path/import caveats');
  const supportSummaries = result.suggestions.filter(row => row.kind === 'support').map(row => row.summary);
  assert.equal(new Set(supportSummaries).size, supportSummaries.length, 'support cards do not repeat one generic summary string');
  const attack = index.skills.active.find(row => row.name === 'Heavy Strike');
  assert.equal(skillProfile(attack).directHit, true, 'ordinary player attacks retain inferred hit evidence');
  const fireSupport = result.suggestions.find(row => row.name === 'Fire Penetration');
  assert.match(fireSupport.summary, /penetrat.*fire resistance/i, 'Support summary leads with the source stat rather than generic prose');
  const clear = result.suggestions.find(row => row.name === 'Greater Multiple Projectiles');
  assert.equal(clear.role, 'Clear');
  assert.match(clear.keyCondition, /cost of projectile damage/i);
  assert.ok(result.suggestions.some(row => row.name === 'Spell Echo' && row.role === 'Damage'));
  assert.ok(!result.suggestions.some(row => /^Awakened|^Greater Spell Echo/.test(row.name)));
  assert.equal(result.suggestions.some(row => row.name === 'Added Fire Damage'), false, 'Physical-only extra Fire support is not a material benefit for pure Fireball');
  assert.equal(result.suggestions.some(row => row.name === 'Lightning Penetration'), false, 'Off-type penetration is not a material benefit for Fireball');
  assert.ok(result.suggestions.filter(row => row.kind === 'support').every(row => ['Damage', 'Clear', 'Setup'].some(role => row.role?.includes(role))), 'Modeled supports expose a build role');
  const supportConditions = result.suggestions.filter(row => row.kind === 'support').map(row => row.keyCondition).filter(Boolean);
  assert.equal(supportConditions.some(value => /No imported type-rule conflict/i.test(value)), false, 'Generic compatibility caveats stay out of the compact support face');
  assert.equal(new Set(supportConditions).size, supportConditions.length, 'Support key conditions do not repeat generic caveats');
  assert.match(result.suggestions.find(row => row.name === 'Heart of Flame').summary, /30% increased Fire Damage.*6% Fire Resistance/i);
  assert.equal(result.suggestions.find(row => row.name === 'Heart of Flame').keyCondition, undefined, 'Travel pricing stays in the expanded details');
  assert.match(result.suggestions.find(row => row.name === 'Corrosive Elements').summary, /Fire Exposure/i);
  assert.match(result.suggestions.find(row => row.name === 'Corrosive Elements').keyCondition, /Requires an? .* Cluster Jewel/i, 'A cluster-only notable exposes its item requirement on the compact card');
  assert.match(result.suggestions.find(row => row.name === 'Mastermind of Discord').summary, /Exposure.*extra/i);
  assert.doesNotMatch(result.suggestions.find(row => row.name === 'Mastermind of Discord').summary, /Regenerate 1%/, 'Compact ascendancy summaries omit a truncated secondary effect');
  assert.match(result.suggestions.find(row => row.name === 'Mastermind of Discord').keyCondition, /Elementalist.*Fire Exposure/i);
  assert.equal(result.suggestions.some(row => row.name === 'Vile Bastion'), false, 'Defensive Spell Damage text is not treated as outgoing hit scaling');
  for (const name of ['Explosive Trap', 'Holy Flame Totem']) {
    const proxy = index.skills.active.find(row => row.name === name);
    assert.equal(skillProfile(proxy).proxy, true, `${name} is source-marked as proxy delivery`);
    const proxyResult = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: proxy.id } });
    assert.deepEqual(proxyResult.suggestions, []);
    assert.match(proxyResult.diagnostics.join(' '), /proxy|totem|trap/i);
  }
  const wrath = index.skills.active.find(row => row.name === 'Wrath');
  assert.ok(wrath, 'Wrath is present in the pinned active-gem catalog');
  assert.equal(skillProfile(wrath).directHit, false, 'Wrath description text cannot turn the aura into a hit actor');
  const wrathResult = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: wrath.id } });
  assert.deepEqual(wrathResult.suggestions, [], 'aura utility selections remain unsupported instead of producing false positives');
  assert.match(wrathResult.diagnostics.join(' '), /aura.*does not deliver a direct hit/i);

  const moltenShell = index.skills.active.find(row => row.name === 'Molten Shell');
  const secondaryResult = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: moltenShell.id } });
  assert.deepEqual(secondaryResult.suggestions, [], 'Secondary guard damage does not enter player-hit recommendations');
  assert.match(secondaryResult.diagnostics.join(' '), /secondary damage/i);

  const trigger = {
    ...fire,
    id: `${fire.id}:trigger-context-required`,
    name: 'Fireball in Trigger Context',
    rules: { ...fire.rules, isTrigger: true },
    mechanics: { ...fire.mechanics, isTrigger: true },
  };
  const triggerIndex = {
    ...index,
    skills: {
      ...index.skills,
      active: [...index.skills.active, trigger],
      records: [...index.skills.records, trigger],
    },
  };
  const triggerResult = analyzeTheorycrafting({ index: triggerIndex, selection: { kind: 'skill', id: trigger.id } });
  assert.deepEqual(triggerResult.suggestions, [], 'trigger-delivered hits require an explicit trigger context');
  assert.match(triggerResult.diagnostics.join(' '), /trigger-delivered/i);
});

test('local calculation sources produce a fixed-assumption numeric unique comparison', async () => {
  const [skillsData, catalogData, treeData, calculationData] = await Promise.all([
    readFile(new URL('../../skills-data.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../catalog-data.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../../data-sources/pob-tree-3_29/tree.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../calculation-data.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  const index = createTheorycraftingIndex({ skillsData, catalogData, treeData });
  const item = index.uniques.records.find(row => row.name === 'Replica Blood Thorn' && row.isDefaultVariant) || index.uniques.records.find(row => row.name === 'Replica Blood Thorn');
  const result = analyzeTheorycrafting({ index, selection: { kind: 'unique', id: item.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: '', allocatedNodeIds: [], enemyResistance: 0 }, calculationData });
  const fireball = result.suggestions.find(row => row.kind === 'skill' && row.name === 'Fireball');
  assert.ok(fireball?.comparison);
  assert.ok(Number.isFinite(fireball.comparison.delta));
  assert.equal(fireball.comparison.delta, fireball.comparison.alternative - fireball.comparison.baseline);
  assert.ok(fireball.comparison.alternative > fireball.comparison.baseline);
  assert.match(fireball.comparison.comparator, /without versus with Replica Blood Thorn/);
  assert.ok(result.suggestions.filter(row => row.kind === 'skill').every(row => {
    const skill = index.skills.byId[row.id];
    return skill?.tags.includes('fire') && skill?.tags.includes('spell') && skill?.mechanics.isDirectHit;
  }));
  assert.ok(!result.suggestions.some(row => row.kind === 'skill' && row.name === 'Arc'));
  assert.deepEqual(result.suggestions.filter(row => row.comparison).map(row => row.name), ['Fireball']);
});

test('pinned Fireball analysis keeps Elementalist options and rejects Righteous Fire as a hit match', async () => {
  const [skillsData, catalogData, treeData] = await Promise.all([
    readFile(new URL('../../skills-data.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../catalog-data.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../../data-sources/pob-tree-3_29/tree.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  const index = createTheorycraftingIndex({ skillsData, catalogData, treeData });
  const fireball = index.skills.byId['Metadata/Items/Gems/SkillGemFireball'];
  const result = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: fireball.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: '', allocatedNodeIds: [], enemyResistance: 0 } });
  for (const name of ['Mastermind of Discord', 'Shaper of Flames']) {
    const row = result.suggestions.find(item => item.name === name);
    assert.ok(row, `${name} should be surfaced`);
    assert.equal(row.costs.passivePoints, 0);
    assert.ok(row.costs.ascendancyPoints > 0);
    assert.match(row.conditions.join(' '), /Choose Elementalist/);
  }
  for (const name of ['Bastion of Elements', 'Liege of the Primordial']) {
    assert.ok(!result.suggestions.some(item => item.name === name), `${name} is not a direct Fireball hit connection`);
  }
  const heart = result.suggestions.find(item => item.name === 'Heart of Flame');
  assert.ok(heart, 'Fireball includes its source-backed fire damage and penetration notable');
  assert.match(heart.explanation, /30% increased Fire Damage.*Damage Penetrates 6% Fire Resistance/);
  assert.equal(heart.costs.passivePoints, 15, 'Witch start includes the 14 travel nodes and Heart of Flame');
  assert.equal(heart.costs.nodeIds.length, 15);
  assert.match(result.suggestions.find(item => item.name === 'Mastermind of Discord').conditions.join(' '), /Exposure/);
  assert.match(heart.summary, /Fire Damage.*Fire Resistance/);
  const arc = index.skills.active.find(skill => skill.name === 'Arc');
  const arcResult = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: arc.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: '' } });
  assert.match(arcResult.suggestions.find(row => row.name === 'Archmage').keyCondition, /unreserved mana.*recovery/i);
  assert.ok(!arcResult.suggestions.some(row => row.name === 'Fire Penetration'));
  const heavyStrike = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: 'Heavy Strike' } });
  assert.ok(!heavyStrike.suggestions.some(row => row.name === 'Controlled Destruction'));
  assert.match(heavyStrike.suggestions.find(row => row.name === 'Melee Physical Damage').keyCondition, /weapon.*physical damage/i);
  const arcCorrosive = arcResult.suggestions.find(item => item.name === 'Corrosive Elements');
  assert.match(arcCorrosive.summary, /Lightning Exposure/);
  assert.doesNotMatch(arcCorrosive.conditions.join(' '), /Cold Exposure|Fire Exposure/);
  assert.equal(arcResult.suggestions.some(item => ['Heart of Flame', 'Blanketed Snow'].includes(item.name)), false, 'Lightning hits do not receive off-element penetration passives');
  const elementalHit = index.skills.active.find(skill => skill.name === 'Elemental Hit');
  assert.deepEqual(elementalHit.mechanics.damageTypes, ['fire', 'cold', 'lightning'], 'Pinned hybrid hit retains all damage types');
  const elementalResult = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: elementalHit.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: '' } });
  assert.ok(elementalResult.suggestions.some(item => item.name === 'Heart of Flame'), 'Hybrid hit can match an included Fire effect');
  assert.ok(elementalResult.suggestions.some(item => item.name === 'Blanketed Snow'), 'Hybrid hit can match an included Cold effect');
  const unknownSkill = { ...fireball, id: 'unknown-damage-skill', name: 'Unknown Damage Skill', tags: ['spell', 'projectile'], rules: { skillTypes: ['Spell', 'Damage', 'Projectile'] }, mechanics: { isDirectHit: true, damageTypes: [] } };
  const unknownResult = analyzeTheorycrafting({ index: { ...index, skills: [...index.skills.active, unknownSkill] }, selection: { kind: 'skill', id: unknownSkill.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: '' } });
  assert.equal(unknownResult.suggestions.some(item => ['Heart of Flame', 'Blanketed Snow', 'Corrosive Elements'].includes(item.name)), false, 'Unknown damage type does not receive typed effects');
  const fireExposureMastery = result.suggestions.find(item => item.kind === 'mastery' && /Fire Exposure you inflict applies an extra -5%/.test(item.name));
  assert.ok(fireExposureMastery, 'Fireball exposes the specific Fire Mastery effect');
  assert.match(fireExposureMastery.conditions.join(' '), /cluster/i);
  assert.equal(fireExposureMastery.costs.passivePoints, 10, 'The legal path includes the mastery cluster prerequisite');
  assert.equal(result.suggestions.filter(item => item.kind === 'mastery').length, 1, 'Only a directly modeled mastery effect is surfaced');
  assert.ok(result.suggestions.filter(item => item.kind === 'support').every(item => item.explanation), 'Support cards explain their source text');
  assert.ok(result.suggestions.filter(item => item.kind === 'passive' && item.name !== 'Corrosive Elements').every(item => item.explanation), 'Passive cards explain their source stats');
  assert.ok(result.suggestions.filter(item => item.kind === 'ascendancy').every(item => item.explanation), 'Ascendancy cards explain their source stats');
  for (const name of ['Lava Lash', 'Acrobatics', 'Aerialist']) {
    assert.ok(!result.suggestions.some(item => item.name === name), `${name} does not scale Fireball's outgoing hit`);
  }
  for (const name of ['Blast Waves', 'Holy Conquest']) {
    assert.ok(!result.suggestions.some(item => item.name === name), `${name} requires a different proxy delivery actor`);
  }
  assert.ok(result.suggestions.some(item => item.name === 'Adjacent Animosity'), 'Projectile hit scaling stays relevant to Fireball');
  assert.ok(result.suggestions.some(item => item.name === 'Aerodynamics'), 'Generic projectile scaling stays relevant to Fireball');
  const distancePassive = result.suggestions.find(item => item.name === 'Adjacent Animosity');
  assert.match(distancePassive.conditions.join(' '), /start of their movement|travel farther/i, 'Conditional projectile distance is carried into the result');
  const corrosive = result.suggestions.find(item => item.name === 'Corrosive Elements');
  assert.equal(corrosive.costs, undefined, 'An unlinked source record gets no invented passive cost');
  assert.match(corrosive.conditions.join(' '), /no links in the pinned main-tree graph/i);
  const righteousFire = index.skills.active.find(skill => skill.name === 'Righteous Fire');
  const unsupportedDoT = analyzeTheorycrafting({ index, selection: { kind: 'skill', id: righteousFire.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: 'Elementalist' } });
  assert.deepEqual(unsupportedDoT.suggestions, []);
  assert.match(unsupportedDoT.diagnostics.join(' '), /direct.hit scope.*damage is over time/i);
  const prototype = index.uniques.records.find(item => item.name === "Doryani's Prototype" && item.isDefaultVariant) || index.uniques.records.find(item => item.name === "Doryani's Prototype");
  const uniqueResult = analyzeTheorycrafting({ index, selection: { kind: 'unique', id: prototype.id }, scenario: { level: 90, characterClass: 'Witch', ascendancyName: '', allocatedNodeIds: [], enemyResistance: 0 } });
  assert.ok(righteousFire);
  assert.ok(!uniqueResult.suggestions.some(item => item.kind === 'skill' && item.id === righteousFire.id));
  assert.ok(!uniqueResult.suggestions.some(item => item.kind === 'skill' && item.name.startsWith('Absolution')),
    'Doryani must reject hybrid physical/lightning minion spells under Deal no Non-Lightning Damage');
  for (const row of uniqueResult.suggestions.filter(item => item.kind === 'skill')) {
    const skill = index.skills.byId[row.id];
    assert.deepEqual(skill.mechanics.damageTypes, ['lightning'], `${row.name} is pure lightning damage`);
    assert.equal(skill.mechanics.isDirectHit, true, `${row.name} is a direct hit`);
  }
  assert.ok(uniqueResult.suggestions.some(item => item.kind === 'skill' && item.name === 'Arc'));
  assert.equal(uniqueResult.suggestions.some(item => item.name === 'Shaper of Flames'), false, 'Doryani lightning setups do not recommend Fire Ignite ascendancy');
  assert.equal(uniqueResult.suggestions.some(item => ['Heart of Flame', 'Blanketed Snow'].includes(item.name)), false, 'Doryani Arc relations stay scoped to Lightning mechanics');
  const doryaniSupports = uniqueResult.suggestions.filter(item => item.kind === 'support');
  assert.ok(doryaniSupports.some(item => item.name === 'Added Lightning Damage'));
  for (const name of ['Added Fire Damage', 'Added Cold Damage', 'Added Chaos Damage']) {
    assert.ok(!doryaniSupports.some(item => item.name === name), `${name} would add damage forbidden by Doryani's Prototype`);
  }
});
