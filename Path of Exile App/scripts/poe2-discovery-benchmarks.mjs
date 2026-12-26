// All scenario names in this file are assertions or player inputs. The runtime
// builds its index from local catalogs alone and never imports this runner.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeCatalog } from '../calculation-engine/poe2/discovery/catalog.ts';
import { buildIndex } from '../calculation-engine/poe2/discovery/index.ts';
import { discover } from '../calculation-engine/poe2/discovery/search.ts';
import { replay } from '../calculation-engine/poe2/discovery/replay.ts';
import { readSources, writeOrCheck } from './poe2-discovery-sources.mjs';
import {
  emptyQuestion,
  questionContext,
  contextualIndex,
  trialBase,
} from '../renderer/src/features/poe2/discovery/explorer-model.ts';
import {
  triggerRoute,
  checkTrigger,
} from '../renderer/src/features/poe2/discovery/trigger-setup.ts';
import { compareTrial } from '../renderer/src/features/poe2/discovery/comparison.ts';
import { materializePlan } from '../renderer/src/features/poe2/discovery/plan-model.ts';
import { grantOptions } from '../renderer/src/features/poe2/canvas/materialize-model.ts';
import { activeProfile } from '../renderer/src/features/poe2/advisor/profile.ts';
import { analyzeSupports } from '../renderer/src/features/poe2/theory-lab/support-analysis.ts';
import { checkLink } from '../renderer/src/features/poe2/advisor/links.ts';
import { rankConceptSupports } from '../renderer/src/features/poe2/advisor/concept-advice-model.ts';
import { conceptPackages } from '../renderer/src/features/poe2/advisor/concept-packages.ts';
import {
  appendTrialStep,
  moveTrial,
} from '../renderer/src/features/poe2/theory-lab/trial-history.ts';

const { data } = await readSources();
const index = buildIndex(normalizeCatalog(data));
assert.deepEqual(index.issues, []);
const calc = {
  items: data.catalog,
  characters: data.character,
  tree: data.tree,
  skills: data.skills,
  augments: data.augments,
};
const encounter = { penalty: 0, enemy: 0 };
const gems = data.skills.gems,
  types = data.skills.skillTypes;
const supports = gems.filter((g) => g.kind === 'support');
const gem = (name) => gems.find((g) => g.name === name && g.selectable);
const material = ['unique', 'base', 'passive', 'skill', 'support', 'augment'];
const id = (name) => {
  if (index.byId.has(name)) return name;
  const matches = index.entities.filter(
    (e) => e.name === name && e.selectable !== false && material.includes(e.kind),
  );
  assert.ok(matches.length, 'Missing source ' + name);
  const choices = matches.filter((e) => !e.id.startsWith('passive:') || !e.id.includes('@'));
  assert.equal(
    choices.length,
    1,
    'Use an exact source for ' + name + ' · ' + choices.map((x) => x.id).join(', '),
  );
  return choices[0].id;
};
const rec = (name) => index.byId.get(id(name));
const names = (ids) => ids.map((key) => index.byId.get(key)?.name ?? key);
const rules = (name) => index.byEntity.get(id(name)) ?? [];
const effect = (name, target) => {
  const r = rules(name).find((row) => row.gives === target);
  assert.ok(r, name + ' · ' + target);
  return r;
};
const labels = (rows) => rows.map((s) => s.rule.gives);
const includes = (rows, ...facts) => {
  for (const f of facts) assert.ok(rows.includes(f), f + ' missing from ' + rows.join(', '));
};
const report = {
  generatedBy: 'scripts/poe2-discovery-benchmarks.mjs',
  revision: index.revision,
  counts: { entities: index.entities.length, rules: index.rules.length },
  interpretation:
    'Position is one-based in the actual bounded search. A reference to a rule establishes its source and scope. A condition, manual budget or isolated setup is never proof of combat uptime or numerical benefit.',
  trialFixture: {
    level: 90,
    strength: 240,
    dexterity: 240,
    intelligence: 240,
    passive: 99,
    ascendancy: 8,
    weaponSet: 1,
    selection:
      'Fresh manual budgets. First exact active part and first delivered level, 0% quality, explicit socket numbers, Dexterity on new attribute nodes, no other character data. No claims about acquired stats or unspent points.',
  },
  scenarios: {},
  sources: {},
  effects: {},
};
function noteSource(source) {
  const e = index.byId.get(source);
  assert.ok(e, source);
  report.sources[source] ??= {
    name: e.name,
    variant: e.variant,
    artifact: e.artifact,
    rawId: e.rawId,
    selectable: e.selectable,
  };
  return source;
}
function cite(r) {
  const owner = r.clauseOwner ?? r.entity;
  noteSource(r.entity);
  noteSource(owner);
  assert.ok(
    index.byId.get(owner).clauses.some((c) => c.id === r.clause.id),
    'Unbound evidence ' + r.id,
  );
  const key = r.id + (r.levels ? '@' + r.clause.level : '');
  report.effects[key] ??= {
    source: r.entity,
    clauseOwner: r.clauseOwner,
    clause: r.clause.id,
    refs: r.clause.refs,
    text: r.clause.original ?? r.clause.text,
    statIds: r.clause.statIds,
    level: r.clause.level,
    effect: r.effect,
    output: r.gives,
    scope: r.scope,
    mapping: r.mapping,
    needs: r.needs,
    any: r.any,
    count: r.count,
    threshold: r.threshold,
    summary: r.summary,
  };
  return key;
}
function scenario(title) {
  const row = { retrieval: [], verification: [], rejections: [], trials: [] };
  report.scenarios[title] = row;
  return row;
}
function context(seed, params = {}, limits = {}) {
  const state = { ...emptyQuestion(), ...params, seeds: seed.map(id) };
  const { base, query } = questionContext(state, {}, index);
  return { ix: contextualIndex(index, data, base), q: { ...query, ...limits } };
}
function search(seed, params, limits) {
  const { ix, q } = context(seed, params, limits);
  return { q, ...discover(ix, q) };
}
function proof(candidate) {
  const ordered = new Map();
  return candidate.steps.map((step) => {
    for (const parent of step.parents)
      assert.ok(ordered.has(parent), 'Trace out of order · ' + step.rule.id);
    const rule = cite(step.rule);
    const parents = step.parents.map((id) => ordered.get(id));
    ordered.set(step.rule.id, rule);
    return { rule, state: step.state, missing: step.missing, parents };
  });
}
function retrieve(section, title, seed, params, expect, goal, limits = {}) {
  const run = search(seed, params, limits);
  const ids = expect.map(id);
  const i = run.results.findIndex(
    (c) =>
      (!goal || c.target === goal) && ids.every((x) => c.steps.some((s) => s.rule.entity === x)),
  );
  const front = run.results.slice(0, 5);
  const summary = front.map((c) => names(c.pieces).join(' + ')).join(' / ');
  assert.ok(
    i >= 0 && i < 5,
    title + ' · position ' + (i + 1) + ' · ' + summary + ' · ' + run.issues.join(', '),
  );
  const c = run.results[i];
  assert.deepEqual(c.conflicts, []);
  const { seeds, mode, intent, goal: target, encounter, singleType, maxPieces } = run.q;
  section.retrieval.push({
    title,
    seed: seeds.map(noteSource),
    constraints: {
      mode,
      intent,
      goal: target,
      encounter,
      singleType,
      maxPieces,
      skill: run.q.skill,
      part: run.q.part,
      definition: run.q.definition,
      skillLevel: run.q.skillLevel,
      options: params?.options,
      forbid: run.q.forbid,
      exclude: run.q.exclude,
      values: run.q.values,
      ...limits,
    },
    position: i + 1,
    firstFive: front.map((x) => ({
      pieces: x.pieces.map(noteSource),
      target: x.target,
      score: x.rank,
    })),
    proof: proof(c),
    consequences: c.consequences?.map((x) => cite(x.rule)),
    missing: c.missing,
    gaps: c.gaps,
    costs: c.costs,
    visited: run.visited,
    cutoffs: run.cuts,
    truncated: run.truncated,
  });
  console.log(title + ' · #' + (i + 1) + ' · ' + names(c.pieces).join(' + '));
  return { c, run };
}
function verify(section, description, seed, goals, limits = {}, params = {}) {
  const { ix, q } = context(seed, params, limits);
  const check = replay(ix, q.seeds, q);
  assert.deepEqual(check.conflicts, [], description + ' · ' + check.conflicts.join(' / '));
  const steps = goals.map((target) => {
    const step = [...check.steps.values()].find((s) => s.rule.gives === target);
    assert.ok(step, description + ' · ' + target + ' missing');
    return { rule: cite(step.rule), state: step.state, missing: step.missing };
  });
  section.verification.push({
    description,
    seed: q.seeds.map(noteSource),
    limits,
    steps,
    gaps: check.gaps,
    costs: check.costs,
  });
  return check;
}
function reject(section, reason, seed, pattern, params = {}, limits = {}) {
  const run = search(seed, params, { maxPieces: 0, ...limits });
  assert.equal(run.results.length, 0, 'Unexpected accepted interaction · ' + reason);
  const messages = [...new Set(run.rejected.flatMap((c) => c.conflicts))];
  assert.match(messages.join(' '), pattern, reason + ' · ' + messages.join(' / '));
  section.rejections.push({ reason, seed: run.q.seeds.map(noteSource), params, limits, messages });
}
function remove(section, seed, piece) {
  const run = search(seed, { mode: 'remove', options: { remove: id(piece) } });
  const c = run.results[0];
  assert.ok(c, JSON.stringify(run.issues));
  section.verification.push({
    description: 'Removal',
    seed: run.q.seeds.map(noteSource),
    removed: noteSource(id(piece)),
    lost: c.lost,
    lostConditional: c.lostPossible,
    surviving: c.surviving,
    newMissing: c.newMissing,
    remaining: c.facts,
  });
  return c;
}

function stage(
  section,
  title,
  cls,
  asc,
  names,
  skillName,
  linkNames = [],
  extra = {},
  expectedRejection,
) {
  const base = trialBase(
    {
      ...emptyQuestion(),
      options: {
        className: cls,
        ascendancy: asc,
        level: '90',
        strength: '240',
        dexterity: '240',
        intelligence: '240',
        points: '99',
        ascPoints: '8',
        weaponPoints: '0',
      },
    },
    {},
  );
  const initial = JSON.stringify(base);
  const skill = skillName ? gem(skillName) : undefined,
    grant = skill && grantOptions(skill)[0];
  const set = skill?.skillDefinitions
    .find((d) => d.id === grant.definitionId)
    ?.statSets.find((x) => x.id === grant.statSetId);
  const supportMetadata = Object.fromEntries(
    linkNames.map((name, i) => {
      const g = gem(name),
        part = g.skillDefinitions.find((d) => d.supportRules)?.statSets[0];
      return [g.id, { statSetId: part.id, level: part.levels[0].level, quality: 0, socket: i + 1 }];
    }),
  );
  const choices = [...names, ...(skill ? [skillName] : []), ...linkNames].map(rec);
  const metadata = {
    travelChoice: 'dexterity',
    ...(skill
      ? {
          // Include the real eligibility diagnostic with a stable fixture identity.
          newGroupId: 'skill-group:benchmark-' + (section.trials.length + 1),
          skillId: skill.id,
          grantKey: grant.key,
          skillLevel: set.levels[0].level,
          skillQuality: 0,
        }
      : {}),
    supportIds: Object.keys(supportMetadata),
    supportMetadata,
    ...extra,
  };
  const plan = materializePlan(
    base,
    data,
    choices.map((e) => (e.kind === 'passive' ? e.id : e.rawId)),
    metadata,
  );
  assert.equal(initial, JSON.stringify(base));
  const evidence = {
    title,
    cls,
    asc,
    pieces: choices.map((e) => noteSource(e.id)),
    metadata,
    outcome: plan.candidate ? 'Isolated selection staged' : 'Rejected',
    selectionComplete: plan.complete,
    canStage: plan.canStage,
    rejections: plan.rejected,
    warnings: plan.warnings,
    pointCost: plan.route && {
      passive: plan.route.passive,
      ascendancy: plan.route.ascendancy,
      nodes: plan.route.nodes,
    },
  };
  section.trials.push(evidence);
  if (expectedRejection) {
    assert.ok(!plan.candidate && !plan.complete && !plan.canStage, title);
    assert.match(plan.rejected.map((x) => x.reason).join(' '), expectedRejection);
    return;
  }
  assert.ok(plan.candidate && plan.canStage, title + ' · ' + JSON.stringify(plan.rejected));
  if (linkNames.length && metadata.supportSocketBudget === undefined) {
    assert.equal(plan.complete, false, 'A socket position does not establish unlocked capacity.');
    assert.ok(
      plan.warnings.some((line) =>
        line.startsWith('Confirm ' + linkNames.length + ' free support'),
      ),
    );
  }
  if (!plan.complete)
    assert.ok(plan.warnings.length, 'A partial selection must explain the remaining check.');
  const history = appendTrialStep(
    { base, steps: [{ build: base, label: 'Captured' }], cursor: 0 },
    { label: title, build: plan.candidate },
  );
  const undo = moveTrial(history, -1);
  assert.equal(JSON.stringify(undo.steps[undo.cursor].build), initial);
  const redo = moveTrial(undo, 1);
  assert.deepEqual(redo.steps[redo.cursor].build, plan.candidate);
  const comparison = compareTrial(base, plan.candidate, calc, encounter);
  const boss = compareTrial(base, plan.candidate, calc, encounter, 'boss');
  for (const row of boss.rows.filter((row) => row.id.startsWith('offence.'))) {
    assert.equal(row.eligible, false);
    assert.equal(row.beforeValue, null);
    assert.equal(row.afterValue, null);
    assert.match(row.blocked, /boss defences/);
  }
  evidence.comparison = Object.fromEntries(
    comparison.rows.map((row) => [
      row.id,
      {
        eligible: row.eligible,
        reason: row.eligible
          ? undefined
          : (row.after.reasons[0] ??
            row.before.reasons[0] ??
            comparison.gate.reason ??
            'Context incomplete'),
      },
    ]),
  );
  assert.equal(evidence.comparison['offence.dps'].eligible, false);
  assert.equal(initial, JSON.stringify(base));
  const profile = skill
    ? activeProfile(
        skill,
        plan.candidate.poe2Skills.find((g) => g.skillId === skill.id),
        plan.candidate,
      )
    : undefined;
  if (profile) assert.deepEqual(profile.blocked, []);
  return { profile, plan };
}

const bow = 'Voltaxic Rift',
  quiver = 'Beyond Reach',
  yoke = 'Yoke of Suffering',
  pyre = "Xoph's Pyre",
  howa = 'Hand of Wisdom and Action';
const arrow = 'Lightning Arrow',
  ranger = 'Ranger',
  pathfinder = 'Pathfinder';
const a = scenario('A · One hit component, several ailment checks');
const payoff = 'payoff:ailments';
const forward = retrieve(a, 'Bow first', [bow], {}, [bow, yoke, quiver], payoff);
const f = forward.c;
includes(
  labels(f.steps),
  'hit:lightning',
  'hit:chaos',
  'can:shock',
  'can:freeze',
  'can:electrocute',
);
assert.ok(
  f.costs.some((x) => /reduced Attack Speed/.test(x)) &&
    f.costs.some((x) => /reduced Duration/.test(x)),
);
assert.ok(!f.facts.includes('hit:lightning') && !f.facts.includes(payoff));
assert.ok(f.missing.includes('test:shock'));
const reverse = retrieve(
  a,
  'One-type goal, amulet first',
  [yoke],
  { mode: 'backward', goal: payoff },
  [bow, quiver],
  payoff,
);
assert.ok(
  reverse.run.results.some(
    (c) => !c.pieces.includes(id(bow)) && c.steps.some((s) => s.rule.scope?.damage === 'cold'),
  ),
);
const bridge = { mode: 'connect', options: { maxPieces: '1' } };
const qa = retrieve(a, 'Quiver as one bridge', [bow, yoke], bridge, [quiver], payoff);
const pa = retrieve(a, 'Support as one bridge', [bow, yoke], bridge, [pyre], payoff);
assert.equal(qa.c.pieces.length, 3);
assert.equal(pa.c.pieces.length, 3);
assert.ok(!pa.c.pieces.includes(id(quiver)) && !qa.c.pieces.includes(id(pyre)));
assert.ok(pa.c.steps.some((s) => s.rule.clause.statIds.includes('base_chaos_damage_can_ignite')));
assert.ok(!pa.c.steps.some((s) => s.rule.effect === 'gains' && s.rule.scope?.source === 'fire'));
const rewarded = effect(yoke, payoff);
assert.equal(rewarded.clause.refs.filter((x) => x.startsWith('pob:Yoke')).length >= 2, true);
assert.deepEqual(rewarded.count.facts.slice().sort(), [
  'state:chill',
  'state:electrocute',
  'state:freeze',
  'state:ignite',
  'state:shock',
]);
assert.equal(rewarded.scope.stage, 'enemy damage taken');
for (const n of ['Stormbreaker', 'Harness the Elements']) {
  const e = effect(n, 'payoff:player-ailments');
  assert.equal(e.scope.stage, 'player increased damage');
  const direct = stage(a, n + ' from Ranger', ranger, pathfinder, [n]);
  const alt = stage(a, n + ' from alternate start', ranger, pathfinder, [
    n === 'Stormbreaker' ? 'passive:16433@12795' : 'passive:16433@57253',
    n,
  ]);
  assert.equal(direct.plan.route.passive, n === 'Stormbreaker' ? 27 : 11);
  assert.equal(alt.plan.route.passive, n === 'Stormbreaker' ? 15 : 11);
  assert.equal(alt.plan.route.ascendancy, 2);
  a.verification.push({ description: 'Player damage', rule: cite(e) });
}
const howaRoute = verify(
  a,
  'Attribute-scaled Lightning added to an attack before conversion',
  [bow, arrow, howa],
  ['hit:lightning', 'hit:chaos', 'can:shock'],
  { values: { 'attribute:intelligence': 40 } },
);
assert.ok(
  [...howaRoute.steps.values()].some(
    (x) =>
      x.rule.entity === id(howa) && x.rule.gives === 'hit:lightning' && x.state === 'established',
  ),
);
assert.equal(effect(howa, 'hit:lightning').threshold.min, 20);
const worn = [bow, yoke, quiver, pyre, arrow];
const noQuiver = remove(a, worn, quiver);
includes(noQuiver.lost, 'can:freeze', 'can:electrocute');
includes(noQuiver.facts, 'can:ignite', 'can:shock');
const noSupport = remove(a, worn, pyre);
includes(noSupport.lost, 'can:ignite');
includes(noSupport.facts, 'can:freeze', 'can:electrocute', 'can:shock');
const disabled = search([bow, yoke], bridge, { disabled: [id(pyre)] });
assert.ok(disabled.results.some((c) => c.pieces.includes(id(quiver))));
assert.ok(disabled.results.every((c) => !c.pieces.includes(id(pyre))));
a.verification.push({
  description: 'Disabled support',
  disabled: id(pyre),
  seed: disabled.q.seeds,
  first: disabled.results[0].pieces,
});
const noFreeze = retrieve(
  a,
  'Boss with Freeze and Electrocute excluded',
  [bow, yoke],
  {
    mode: 'connect',
    options: { forbid: 'state:freeze,state:electrocute', encounter: 'boss', maxPieces: '1' },
  },
  [pyre],
  payoff,
);
assert.ok(noFreeze.c.gaps.some((x) => /Boss thresholds/.test(x)));
assert.ok(
  noFreeze.run.results.every(
    (c) => !c.steps.some((s) => ['can:freeze', 'can:electrocute'].includes(s.rule.gives)),
  ),
);
const oldBow = 'unique:unique:345@variant-1',
  oldYoke = 'unique:unique:270@variant-1';
const old = verify(
  a,
  'Two historical variants keep their own clauses',
  [oldBow, oldYoke, quiver],
  ['hit:lightning', 'hit:chaos', 'can:shock', payoff],
);
assert.ok(old.gaps.some((s) => s.includes('historical')));
assert.match(effect(oldBow, 'hit:lightning').clause.text, /200-300/);
assert.match(effect(bow, 'hit:lightning').clause.text, /300-500/);
assert.match(effect(oldYoke, payoff).clause.text, /5-10/);
assert.match(effect(yoke, payoff).clause.text, /15-20/);
reject(a, 'Cannot wear two versions', [bow, oldBow], /one version/i);
reject(
  a,
  'No free socket for the enabling support',
  [bow, pyre, arrow],
  /socket/i,
  {},
  { sockets: 0 },
);
reject(
  a,
  'A legal link suppresses every elemental ailment',
  [bow, yoke, quiver, arrow, 'Elemental Focus'],
  /too few|prevents/i,
  { goal: payoff },
);
const direct = stage(a, 'Direct Lightning', ranger, pathfinder, ['Widowhail'], arrow);
const multi = stage(a, 'Chaos route', ranger, pathfinder, [bow, yoke, quiver], arrow);
const ranking = (p, requested) =>
  rankConceptSupports(p, supports, types, encounter, { requested, limits: { encounter: 'boss' } });
const light = ranking(direct.profile, 'direct-lightning'),
  chaos = ranking(multi.profile, 'infer');
const getSupport = (advice, name) => advice.rows.find((row) => row.support.name === name);
const focus = getSupport(light, 'Elemental Focus'),
  enabler = getSupport(chaos, pyre);
assert.equal(direct.profile.statSet.id, multi.profile.statSet.id);
assert.equal(direct.profile.group.level, multi.profile.group.level);
assert.match(focus.outcome, /Lightning component/);
assert.ok(light.actionable.slice(0, 3).includes(focus));
assert.equal(enabler.role, 'enabler');
assert.equal(chaos.actionable[0], enabler);
assert.match(enabler.inactive.join(' '), /Requires Fire damage/);
assert.match(getSupport(chaos, 'Elemental Focus').conflicts.join(' '), /cannot inflict/);
const pair = conceptPackages(chaos.context, supports, types, chaos.rows, undefined, calc).find(
  (row) => row.rows[1].support.name === 'Eternal Flame I',
);
assert.equal(pair.sharedMechanic, 'Ignite');
assert.deepEqual(pair.blocked, []);
const adviceRecord = (r) => ({
  goal: r.context.goal,
  facts: r.context.facts,
  leaders: r.actionable.slice(0, 4).map((s) => s.support.name),
  considerations: [pyre, 'Elemental Focus', "Tul's Stillness"].map((n) => {
    const x = getSupport(r, n);
    return {
      id: noteSource(id(n)),
      status: x.status,
      role: x.role,
      outcome: x.outcome,
      evidence: x.evidence,
      inactive: x.inactive,
      conflicts: x.conflicts,
    };
  }),
});
a.supports = {
  skill: noteSource(id(arrow)),
  part: direct.profile.statSet.id,
  level: direct.profile.group.level,
  direct: adviceRecord(light),
  chaos: adviceRecord(chaos),
  package: {
    ids: pair.supportIds,
    conditions: pair.conditions,
    tradeoffs: pair.costs,
    explanation: pair.explanation,
    sockets: pair.socketCost,
  },
};
stage(a, 'Enabler plus amplifier', ranger, pathfinder, [bow, yoke, quiver], arrow, [
  pyre,
  'Eternal Flame I',
]);

const b = scenario('B · Self damage, armour and recovery');
const infernal = 'Infernal Step',
  smith = "Smith's Masterwork",
  smithAsc = 'Smith of Kitava',
  warrior = 'Warrior';
const cuirass = 'Rusted Cuirass',
  flow = 'Flowing Metal',
  resist = 'Tantalum Alloy',
  recovery = 'Leather Bindings',
  sword = 'Corroded Longsword';
const mitigation = 'mitigation:elemental:hit';
const bySkill = retrieve(
  b,
  'Self-damage first',
  [infernal],
  { mode: 'solve' },
  [smith, flow],
  mitigation,
);
assert.ok(bySkill.c.missing.includes('damage:hit'));
assert.ok(
  bySkill.run.results
    .slice(0, 5)
    .some((c) => c.target === 'mitigation:fire:resistance' && c.pieces.includes(id(resist))),
);
retrieve(b, 'Armour first', [smith], { mode: 'solve' }, [infernal, flow], mitigation);
retrieve(
  b,
  'Fill the Normal body armour path',
  [infernal, flow],
  { mode: 'missing' },
  [smith, cuirass],
  mitigation,
);
const flame = 'resource:sacrificial-flame:stack';
const baseFire = [infernal, smith, flow, cuirass];
reject(
  b,
  'A suffix cannot be rolled on the required Normal chest',
  [smith, flow, cuirass, 'affix:ArmourAppliesToElementalDamage1'],
  /non-Normal/,
  {},
  { values: { 'item:level': 87 } },
);
const defences = verify(
  b,
  'The gain happens first. Hit classification and sustain stay unresolved.',
  [...baseFire, sword, resist, recovery, 'Heatproof'],
  [
    flame,
    'self:fire',
    'delivery:repeat:strike',
    'scaling:attack-speed:additional-strike',
    'scaling:damage:more:per-sacrificial-flame',
    'passive:9988',
    mitigation,
    'mitigation:fire:hit:armour',
    'mitigation:fire:resistance',
    'recovery:life:regen',
  ],
);
assert.match(effect(infernal, flame).summary, /before.+12 seconds.+Maximum 3/);
assert.match(effect(infernal, 'self:fire').summary, /gain 1.+then take 400/i);
assert.match(effect(infernal, 'delivery:repeat:strike').summary, /2 times, plus 3/);
assert.match(effect(infernal, 'scaling:attack-speed:additional-strike').summary, /113%/);
assert.match(effect(infernal, 'scaling:damage:more:per-sacrificial-flame').summary, /15% more/);
assert.match(effect(smith, 'passive:9988').summary, /\+200 to Armour/);
assert.match(effect(flow, mitigation).summary, /\+50%/);
assert.match(effect('Heatproof', 'mitigation:fire:hit:armour').summary, /\+30%/);
assert.match(effect(resist, 'mitigation:fire:resistance').summary, /\+75%/);
assert.match(effect(recovery, 'recovery:life:regen').summary, /3%/);
assert.ok(!defences.facts.has(mitigation) && !defences.facts.has('damage:hit'));
const noFlow = remove(b, baseFire, flow);
includes(noFlow.lostPossible, mitigation);
assert.ok(!noFlow.facts.includes(mitigation));
for (const type of ['damage:dot', 'damage:cost'])
  reject(
    b,
    'A ' + type + ' is not a hit',
    baseFire,
    /hit/i,
    { goal: mitigation },
    { facts: [type] },
  );
reject(
  b,
  'Unique Body Armour violates the passive',
  [smith, 'Bramblejack', infernal],
  /only Normal|Normal body/i,
);
reject(
  b,
  'Insufficient ascendancy points',
  baseFire,
  /ascendancy point|budget/i,
  {},
  { ascPoints: 0 },
);
const unrelated = verify(
  b,
  'Ailment protection has no edge to this direct damage event',
  [infernal, smith, cuirass, 'Heatproofing'],
  ['self:fire', 'prevention:ailment'],
);
assert.ok(![...unrelated.steps.values()].some((s) => s.rule.effect === 'mitigates'));
b.rejections.push({
  reason: 'Unaffected by damaging ailments does not establish mitigation of self-damage',
  rule: cite(effect('Heatproofing', 'prevention:ailment')),
});
const oro = "Oro's Sacrifice";
assert.equal(rec(oro).grants?.length, 0);
assert.ok(!rules(oro).some((r) => r.effect === 'grants'));
const unresolved = search([oro], {});
assert.ok(unresolved.issues.some((s) => s.includes('no delivered modifiers')));
b.rejections.push({
  reason: 'No Infernal Step grant in the item source',
  seed: [noteSource(id(oro))],
  messages: unresolved.issues,
});
const armour = stage(
  b,
  'Normal chest, mitigation candidates and recovery',
  warrior,
  smithAsc,
  [cuirass, smith, flow, resist, recovery, 'Heatproof', sword],
  infernal,
);
assert.equal(armour.plan.route.ascendancy, 3);
assert.equal(armour.plan.route.passive, 16);
stage(
  b,
  'Normal chest plus Flowing Metal',
  warrior,
  smithAsc,
  [cuirass, smith, flow, sword],
  infernal,
);

const c = scenario('C · A melee trigger and a separate eruption');
const cyclone = 'Cyclone',
  heat = 'Heat of the Forge',
  meta = 'Fire Spell on Hit',
  fireball = 'Fireball',
  eruption = 'Volcanic Eruption',
  grief = 'Radiant Grief';
const cast = { mode: 'trigger', goal: 'trigger:fire' },
  erupt = { mode: 'trigger', goal: 'trigger:eruption' };
const spellBranch = retrieve(
  c,
  'Melee hits into a Fire spell',
  [cyclone],
  cast,
  [heat, meta, fireball],
  cast.goal,
);
const eruptionBranch = retrieve(
  c,
  'Self-used Strike against a burning target',
  [cyclone],
  erupt,
  [grief, eruption],
  erupt.goal,
);
assert.ok(
  !spellBranch.c.pieces.includes(id(eruption)) && !eruptionBranch.c.pieces.includes(id(meta)),
);
const energy = 'energy:fire-spell-on-hit',
  socket = 'socket:fire-spell-on-hit';
const spellPins = [cyclone, heat, meta, fireball, sword];
const spellState = verify(
  c,
  'Melee hit, socketed payload, maximum Energy, consumption and trigger-local cost',
  spellPins,
  [
    'hit:melee',
    'skill:fire-spell-on-hit',
    'payload:fire',
    'payload:fire:base-cast-time',
    energy,
    energy + ':max',
    energy + ':filled',
    'trigger:fire',
    energy + ':reset',
    'cost:triggered-spell:zero',
    'payload:triggered',
  ],
  {},
  cast,
);
assert.ok(spellState.facts.has('hit:melee') && !spellState.facts.has('trigger:fire'));
assert.match(effect(meta, energy).summary, /3 Energy per enemy Power/);
assert.match(effect(heat, energy + ':max').clause.text, /10 maximum Energy per 0.1 seconds/i);
assert.match(effect(fireball, 'payload:fire:base-cast-time').summary, /1200 ms/);
assert.match(effect(meta, energy + ':reset').summary, /consumes all/i);
includes(
  spellBranch.c.missing,
  'enemy:power',
  'hit:ailment-threshold-contribution',
  socket,
  energy + ':reached',
);
includes(rec(cyclone).types, 'Strike', 'Attack', 'Melee', 'Channel', 'Hit');
assert.deepEqual(rec(cyclone).weapons, ['Dual Swords', 'Two Hand Sword']);
const branchPins = [cyclone, sword, eruption, grief];
const eruptionState = verify(
  c,
  'Prior Ignite is a separate state and must precede the Strike',
  branchPins,
  ['hit:strike', 'used:self', 'state:ignite', 'trigger:eruption'],
  {},
  erupt,
);
assert.ok(!eruptionState.facts.has('trigger:eruption'));
includes(eruptionBranch.c.missing, 'target:in-presence');
assert.match(effect(eruption, 'trigger:eruption').costs.join(' '), /400 ms.+1 stored use/);
for (const [reason, limits, pattern] of [
  [
    'A triggered hit cannot start the Energy loop',
    { facts: ['hit:triggered'] },
    /cannot generate Energy/i,
  ],
  ['No stored Energy now', { values: { [energy]: 0 } }, /No stored Energy/i],
  ['No meta socket', { values: { [socket]: 0 } }, /No socket/i],
])
  reject(c, reason, spellPins, pattern, cast, limits);
reject(
  c,
  'Non-Fire payload',
  [cyclone, heat, meta, 'Comet', sword],
  /Triggerable Fire Spell/i,
  cast,
);
reject(
  c,
  'A non-Strike is ineligible',
  [arrow, eruption, grief, bow],
  /Strike|required types/i,
  erupt,
);
reject(c, 'Ignite from this hit is too late', [cyclone, sword, eruption], /not Ignited/i, erupt, {
  facts: ['target:not-ignited'],
});
reject(c, 'Wrong weapon', [cyclone, bow], /requires Dual Swords/i);
c.rejections.push({
  reason: 'No spell trigger or supported Strike is supplied by the skeletal sword record',
  seed: [noteSource(id(oro))],
  messages: unresolved.issues,
});
const cycloneTrial = stage(
  c,
  'Two-handed delivery and ascendancy grant. Check the payload in a separate session-only trial.',
  warrior,
  smithAsc,
  [sword, heat],
  cyclone,
);
assert.equal(cycloneTrial.plan.route.ascendancy, 2);
const route = triggerRoute(index, spellBranch.c, spellBranch.run.q, data);
assert.ok(route);
const fireChoices = {
  sourceLevel: 1,
  sourceQuality: 0,
  part: route.spells[0].key,
  level: 1,
  quality: 0,
  sockets: 1,
};
const staged = cycloneTrial.plan.candidate;
const originalDriver = JSON.stringify(staged);
const prepare = (overrides) =>
  checkTrigger(route, { ...fireChoices, ...overrides }, staged, data, gem(cyclone).id);
const full = prepare({}).result;
assert.equal(full.canStage, true);
assert.equal(full.complete, false);
assert.equal(full.sidecar.energyThreshold.value, 120);
assert.equal(full.sidecar.payload.statSetId, 'FireballPlayer');
assert.equal(full.sidecar.payload.socketsUsed, 1);
assert.deepEqual(full.stagedBuild, staged);
assert.equal(full.stagedBuild.poe2Skills.length, 1);
assert.equal(full.stagedBuild.poe2Skills[0].skillId, gem(cyclone).id);
const emptySockets = prepare({ sockets: 0 }).result;
assert.equal(emptySockets.canStage, false);
assert.match(emptySockets.blockers.join(' '), /No free trigger socket/);
assert.match(prepare({ sockets: undefined }).pending, /how many spell sockets/);
const experiment = appendTrialStep(
  { base: staged, steps: [{ build: staged, label: 'Driver' }], cursor: 0 },
  { build: staged, label: 'Spell socket', trigger: full.sidecar },
);
assert.equal(experiment.cursor, 1);
assert.equal(experiment.steps[moveTrial(experiment, -1).cursor].trigger, undefined);
assert.deepEqual(experiment.steps[1].trigger, full.sidecar);
assert.equal(originalDriver, JSON.stringify(staged));
c.trials.push({
  title: 'Session-only socketed Fireball from the discovered proof',
  outcome: 'Conditional trigger plan',
  metadata: fireChoices,
  selectionComplete: false,
  canStage: true,
  triggerSource: full.sidecar.triggerSource,
  payload: full.sidecar.payload,
  threshold: full.sidecar.energyThreshold,
  costs: full.costs,
  assumptions: full.conditions,
  negative: emptySockets.blockers,
});
const fit = checkLink(cycloneTrial.profile, gem(eruption), supports, types);
assert.equal(fit.state, 'eligible', fit.reasons.join(' '));
assert.equal(
  analyzeSupports(gem(cyclone), [gem(eruption)], types, [], cycloneTrial.profile.group)[0].state,
  'eligible',
);
c.verification.push({
  description: 'Independent type and link resolution',
  support: noteSource(id(eruption)),
  skill: noteSource(id(cyclone)),
  state: fit.state,
  reasons: fit.reasons,
});
stage(c, 'Eruption on a separate attack link', warrior, smithAsc, [sword, grief], cyclone, [
  eruption,
]);
const both = ['Shortsword', 'Runic Shortsword'];
const dual = verify(
  c,
  'Both sword identities are part of the attack proof',
  [cyclone, ...both],
  ['hit:attack', 'hit:melee'],
);
assert.ok(dual.facts.has('hit:melee'));
assert.equal([...dual.steps.values()].find((s) => s.rule.gives === 'hit:attack').parents.length, 2);
const itemSlots = Object.fromEntries(
  both.map((name, i) => [rec(name).rawId, i ? 'off-hand' : 'main-hand']),
);
stage(c, 'Both one-handed swords', warrior, smithAsc, both, cyclone, [], { itemSlots });
stage(c, 'Only one sword', warrior, smithAsc, [both[0]], cyclone, [], { itemSlots }, /Dual Swords/);

const d = scenario('D · A quarterstaff or an external Heavy Stun source');
const ice = 'Ice Strike',
  pillar = 'Pillar of the Caged God',
  artefacts = 'Maraketh Artefacts',
  sand = 'Sand of the Dunes';
const years = 'passive:30726@52303',
  duelist = 'Duelist',
  master = 'Master at Arms',
  manifold = 'Manifold Master';
const conviction = 'Weapon Mastery: Conviction',
  ruin = 'Weapon Mastery: Ruin',
  bones = 'Boneshatter',
  club = 'Felled Greatclub';
const cold = retrieve(d, 'Quarterstaff from Ice Strike', [ice], {}, [pillar], payoff);
retrieve(d, 'Cold hit permission from Ice Strike', [ice], {}, [pillar, artefacts], payoff);
retrieve(
  d,
  'Shared attribute scaling from a staff',
  [pillar],
  { mode: 'scaling' },
  [howa],
  'shared:attribute:intelligence',
);
assert.deepEqual(rec(ice).weapons, ['Quarterstaff']);
assert.equal(effect(ice, 'hit:cold').conversion, 80);
assert.ok(cold.c.steps.some((s) => s.rule.gives === 'weapon:quarterstaff'));
for (const [target, amount] of [
  ['scale:weapon-damage-per-strength', 10],
  ['scale:attack-speed-per-dexterity', 1],
  ['scale:attack-area-per-intelligence', 1],
]) {
  const r = effect(pillar, target);
  assert.equal(r.threshold.min, 10);
  assert.ok(r.clause.text.startsWith(amount + '%'));
}
const attributeState = verify(
  d,
  'Three separate thresholds. Third quick use is required for the Final Strike.',
  [ice, pillar, artefacts, conviction, manifold],
  [
    'scale:weapon-damage-per-strength',
    'scale:attack-speed-per-dexterity',
    'scale:attack-area-per-intelligence',
    'attribute:strength',
    'can:ignite',
    'attack:final-strike',
    'attack:final-strike-repeat',
  ],
  {
    values: {
      'attribute:strength': 100,
      'attribute:dexterity': 100,
      'attribute:intelligence': 100,
    },
  },
);
assert.ok(!attributeState.facts.has('attack:final-strike-repeat'));
assert.ok(attributeState.facts.has('attack:final-strike-enabled'));
assert.ok(!attributeState.facts.has('attack:final-strike'));
const useWindow = verify(
  d,
  'A declared third quick use is an assumption, never measured cadence.',
  [ice, pillar, conviction, manifold],
  ['attack:final-strike', 'attack:final-strike-repeat'],
  { assume: ['event:third-quick-use'] },
);
assert.ok(!useWindow.facts.has('attack:final-strike-repeat'));
assert.deepEqual([...useWindow.assumed], ['event:third-quick-use']);
assert.equal(
  [...useWindow.steps.values()].find((s) => s.rule.gives === 'attack:final-strike-repeat').state,
  'assumed',
);
assert.match(effect(artefacts, 'attribute:strength').summary, /15%/);
assert.equal(effect(artefacts, 'can:ignite').scope.damage, 'cold');
verify(
  d,
  'The alternate mastery adds splash to a Strike',
  [ice, pillar, ruin, manifold],
  ['hit:strike-splash'],
);
const disk = retrieve(
  d,
  'Reverse from Sand of the Dunes',
  [sand],
  { mode: 'backward' },
  [bones, years],
  'event:sand-disk-created',
);
includes(disk.c.missing, 'enemy:primed-for-stun');
retrieve(
  d,
  'Wind Blade via an external source',
  [sand, artefacts],
  { mode: 'connect', goal: 'inflict:wind-blade' },
  [years, bones],
  'inflict:wind-blade',
);
const sandPins = [sand, years, bones, artefacts, club];
const diskState = verify(
  d,
  'A mace Strike on an enemy Primed for Stun is separate from the disk itself',
  sandPins,
  [
    'stun:cannot',
    'event:heavy-stun',
    'grant:triggered-sand-disk',
    'event:sand-disk-created',
    'hit:sand-disk-of-the-dunes',
    'inflict:wind-blade',
  ],
);
assert.ok(!diskState.facts.has('event:heavy-stun') && !diskState.facts.has('inflict:wind-blade'));
assert.equal(effect(sand, 'hit:sand-disk-of-the-dunes').scope.definition, 'triggered_sand_disk');
assert.ok(!rules(sand).some((r) => r.gives === 'event:heavy-stun'));
assert.ok(!rules('Sand Scour').some((r) => r.gives === 'hit:sand-disk-of-the-dunes'));
d.rejections.push({
  reason:
    'A generic CreatesSandDisk tag cannot supply the selected disk hit. Cannot Stun blocks self-production.',
  seed: [noteSource(id('Sand Scour')), noteSource(id(sand))],
  prohibition: cite(effect(sand, 'stun:cannot')),
});
const noStun = remove(d, sandPins, bones);
includes(noStun.newMissing, 'event:heavy-stun');
includes(noStun.lostPossible, 'event:heavy-stun');
reject(d, 'Mace skill cannot be delivered by this staff', [pillar, bones], /Mace/);
reject(d, 'Wrong weapon for Ice Strike', [ice, bow], /Quarterstaff/);
reject(
  d,
  'One Weapon Mastery per active set',
  [ice, pillar, conviction, ruin, manifold],
  /only one free Weapon Mastery/i,
);
reject(
  d,
  'Two artefact choices cannot coexist',
  [artefacts, 'Vaal Artefacts'],
  /mutually exclusive/,
);
reject(d, 'Wrong ascendancy', [artefacts], /Incompatible classes|one ascendancy/, {
  options: { className: ranger, ascendancy: pathfinder },
});
stage(
  d,
  'Unchosen intermediate route',
  duelist,
  master,
  [pillar, artefacts],
  ice,
  [],
  {},
  /exact effect/,
);
const staffTrial = stage(
  d,
  'Explicit Formative Years choice and Conviction',
  duelist,
  master,
  [pillar, years, artefacts, manifold, conviction],
  ice,
);
const stunTrial = stage(
  d,
  'Independent mace route',
  duelist,
  master,
  [club, years, artefacts],
  bones,
);
assert.equal(stunTrial.plan.route.ascendancy, 5);
assert.ok(staffTrial.plan.route.ascendancy <= 8);
const staff = staffTrial.plan.candidate;
assert.deepEqual(staff.tree.nodeWeaponSets[rec(conviction).rawId], [1]);
const ruinOnSet = (set) => materializePlan({ ...staff, weaponSet: set }, data, [id(ruin)]);
const collision = ruinOnSet(1),
  separate = ruinOnSet(2);
assert.equal(collision.canStage, false);
assert.match(collision.rejected[0].reason, /one free Weapon Mastery on weapon set 1/);
assert.equal(separate.canStage, true);
assert.deepEqual(separate.candidate.tree.nodeWeaponSets[rec(ruin).rawId], [2]);
assert.deepEqual(separate.candidate.tree.nodeWeaponSets[rec(conviction).rawId], [1]);
d.trials.push({
  title: 'Separate mastery assignments on two sets',
  outcome: 'Two alternatives, only one per active set',
  assignments: separate.candidate.tree.nodeWeaponSets,
  ascendancyCost: separate.route.ascendancy,
  negative: collision.rejected[0].reason,
});

const extra = scenario('Independent real-catalog discoveries');
const frenzy = 'Combat Frenzy',
  barrage = 'Barrage',
  wand = 'Sanguine Diviner',
  bone = 'Bone Blast';
const charges = retrieve(
  extra,
  'Generate a Frenzy charge for an empowered repeat',
  [frenzy],
  {},
  [barrage],
  'delivery:repeat:attack',
);
includes(
  charges.c.missing,
  'condition:persistent-skill-active',
  'event:freeze | event:electrocute | event:pin',
);
assert.ok(!charges.c.facts.includes('delivery:repeat:attack'));
const chargeState = verify(
  extra,
  'A declared charge-generation event does not imply steady-state supply',
  [frenzy, barrage],
  ['charge:frenzy:available', 'charge:frenzy:spent', 'delivery:repeat:attack'],
  { assume: ['condition:persistent-skill-active', 'event:pin'] },
);
assert.ok(!chargeState.facts.has('delivery:repeat:attack'));
stage(
  extra,
  'Barrage in a bow group. Persistent skill activation and Spirit still need checking.',
  ranger,
  pathfinder,
  ['Crude Bow'],
  barrage,
);
const granted = retrieve(
  extra,
  'Wand grant to a physical spell component',
  [wand],
  { goal: 'hit:physical' },
  [bone],
  'hit:physical',
);
includes(labels(granted.c.steps), 'access:' + rec(bone).rawId, 'hit:spell', 'hit:physical');
assert.ok(!replay(index, [id(bone)], { seeds: [id(bone)] }).facts.has('hit:spell'));
stage(
  extra,
  'Resolve the granting wand and exact active part',
  ranger,
  pathfinder,
  [wand],
  bone,
  [],
  { itemSlots: { [rec(wand).rawId]: 'main-hand' } },
);
const coldSpell = verify(
  extra,
  'Cold keyword defaults require separate target checks',
  ['Comet'],
  ['can:chill', 'can:freeze', 'state:freeze', 'state:chill'],
);
assert.ok(!coldSpell.facts.has('state:chill') && !coldSpell.facts.has('state:freeze'));
const assumed = verify(
  extra,
  'A temporary threshold assumption is never a measured Freeze',
  ['Comet'],
  ['state:freeze'],
  { assume: ['test:freeze'] },
);
assert.equal(
  [...assumed.steps.values()].find((s) => s.rule.gives === 'state:freeze')?.state,
  'assumed',
);
assert.ok(!assumed.facts.has('state:freeze'));

const drain = 'Necromantic Conduit',
  renew = 'Soulless Form';
const lich = retrieve(
  extra,
  'Compare Mana drain with recovery based on Life',
  [drain],
  { mode: 'solve' },
  [renew],
  'recovery:mana:offset',
);
assert.equal(lich.c.steps[0].rule.gives, 'loss:mana');
const drainProof = verify(
  extra,
  'A resource loss and a recovery mechanism do not establish net positive sustain',
  [drain, renew],
  ['loss:mana', 'recovery:mana:offset'],
);
assert.ok(![...drainProof.facts].some((key) => key.startsWith('self:') || key === 'sustain:mana'));
assert.match(effect(drain, 'loss:mana').clause.text, /5% of maximum Mana/i);
assert.match(effect(renew, 'recovery:mana:offset').clause.text, /6% of maximum Life/i);
stage(
  extra,
  'Lich can reach both passives. Check the separate resource pools and recovery restrictions.',
  'Witch',
  'Lich',
  [drain, renew],
);

const totals = Object.values(report.scenarios);
for (const key of ['retrieval', 'verification', 'rejections', 'trials'])
  report.counts[key] = totals.reduce((sum, s) => sum + s[key].length, 0);
report.protectedInteractions = {
  id: 'voltaxic-multi-ailment',
  title: 'Voltaxic Rift · multiple ailment types',
  seed: [noteSource(id(bow)), noteSource(id(quiver)), noteSource(id(yoke))],
  evidence: [
    cite(effect(bow, 'can:shock')),
    cite(effect(quiver, 'can:freeze')),
    cite(effect(quiver, 'can:electrocute')),
    cite(effect(yoke, 'payoff:ailments')),
  ],
  alternatePath: {
    source: noteSource(id(pyre)),
    evidence: cite(effect(pyre, 'can:ignite')),
  },
  states: {
    ruleStillPresent: 'The exact source and rule remain in the build proof.',
    conditionUnconfirmed: 'The rule is available, but application, threshold and target overlap are unknown.',
    sourceRemoved: 'Removing Beyond Reach loses this route’s Freeze and Electrocute buildup sources.',
    conflict: 'Elemental Focus prevents ailments and conflicts with the protected ailment route.',
  },
  isolatedTrial: {
    baseline: 'Voltaxic Rift + Beyond Reach + Yoke of Suffering',
    remove: { source: noteSource(id(quiver)), loses: noQuiver.lost, conditional: noQuiver.lostPossible },
    restore: 'Replaying the original sources restores their rules; target conditions remain unconfirmed.',
    conflict: {
      source: noteSource(id('Elemental Focus')),
      evidence: 'Scenario A rejection: the legal support link prevents every elemental ailment.',
    },
    mutatesCharacter: false,
    claimsDps: false,
  },
};
report.counts.citedEffects = Object.keys(report.effects).length;
if (process.argv.includes('--check')) {
  const saved = JSON.parse(await readFile(new URL('../docs/theorycrafting-benchmarks.json', import.meta.url), 'utf8'));
  const changes = [];
  function compare(a, b, key = '$') {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      for (const child of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) compare(a[child], b[child], `${key}.${child}`);
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.max(a.length, b.length); i++) compare(a[i], b[i], `${key}[${i}]`);
      return;
    }
    changes.push({ path: key, saved: a ?? '(missing)', generated: b ?? '(missing)' });
  }
  compare(saved, report);
  if (changes.length) console.error('Benchmark snapshot differences:\n' + changes.map((x) => `${x.path}\n  saved: ${JSON.stringify(x.saved)}\n  generated: ${JSON.stringify(x.generated)}`).join('\n'));
}
await writeOrCheck('docs/theorycrafting-benchmarks.json', report);
console.log(report.counts);
