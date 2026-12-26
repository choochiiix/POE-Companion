import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeCatalog } from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import { buildIndex } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { matchInstillations } from '../../../../../calculation-engine/poe2/discovery/instillation.ts';
import { lookup } from '../../../../../calculation-engine/poe2/discovery/phrasing.ts';
import { discover } from '../../../../../calculation-engine/poe2/discovery/search.ts';
import { replay } from '../../../../../calculation-engine/poe2/discovery/replay.ts';
import type { Entity } from '../../../../../calculation-engine/poe2/discovery/types.ts';
import type { SavedQuery } from './concept-store.ts';
import {
  canAssumeFor,
  emptyQuestion,
  questionContext,
  contextualIndex,
  saveSelection,
  selectedBranch,
  withoutSelection,
} from './explorer-model.ts';
import { deliveryChoices } from './delivery.ts';
import { configuredTrial, stagedPieces, weaponOptions, planReferences } from './candidate-model.ts';
import { canRebind, playableClasses, settingsToReview } from './binding-model.ts';
import { groupCaveats, statusOf } from './presentation.ts';
import { materializePlan } from './plan-model.ts';
import { grantOptions } from '../canvas/materialize-model.ts';
import type { Poe2ReferenceData } from '../theory-data.ts';

const read = (file: string) =>
  JSON.parse(readFileSync(new URL('../../../../public/poe2/' + file, import.meta.url), 'utf8'));
const sources = {
  catalog: read('items/items.json'),
  skills: read('skills/data.json'),
  tree: read('tree/tree.json'),
  augments: read('augments/index.json'),
  character: read('character/classes.json'),
  theory: read('theory/index.json'),
  issues: [],
};
const data: Poe2ReferenceData = sources;
const index = buildIndex(normalizeCatalog(sources));
function source(name: string, kind: Entity['kind']) {
  const e = index.entities.find(
    (r) => r.name === name && r.kind === kind && r.selectable !== false,
  );
  assert.ok(e, name);
  return e;
}
const bow = source('Voltaxic Rift', 'unique');
const quiver = source('Beyond Reach', 'unique');
const yoke = source('Yoke of Suffering', 'unique');
const cyclone = source('Cyclone', 'skill');
const arrow = source('Lightning Arrow', 'skill');

test('rule evidence remains inspectable when loadout requirements are unknown', () => {
  const question = { seeds: [bow.id], goal: 'hit:chaos' };
  const open = discover(index, question).results[0]!;
  assert.ok(open.steps.every((step) => step.state === 'established'));
  assert.deepEqual(open.missing, []);
  assert.match(open.setupGaps!.join(' '), /level 79.*163 Dexterity/);
  assert.equal(statusOf(open, question), 'Check setup');

  const met = { ...question, level: 79, values: { 'attribute:dexterity': 163 } };
  const ready = discover(index, met).results[0]!;
  assert.equal(statusOf(ready, met), 'Rule verified');
  assert.deepEqual(open.steps, ready.steps);
  const under = discover(index, { ...met, level: 78 });
  assert.equal(under.results.length, 0);
  assert.ok(under.rejected.some((c) => c.conflicts.join('').includes('level 79')));
});

test('reference correction distinguishes conditions, excluded items and exact source families', () => {
  const q = {
    ...emptyQuestion(),
    assume: ['state:missing'],
    seeds: ['unique:missing'],
    exclude: [bow.id],
  };
  const known = new Set([bow.id, yoke.id, arrow.id, 'state:shock']);
  assert.ok(canRebind(q, 'state:missing', 'state:shock', index, known));
  assert.ok(canRebind(q, 'unique:missing', yoke.id, index, known));
  assert.ok(!canRebind(q, 'state:missing', yoke.id, index, known));
  assert.ok(!canRebind(q, 'unique:missing', 'state:shock', index, known));
  assert.ok(!canRebind(q, 'unique:missing', arrow.id, index, known));
  assert.ok(!canRebind(q, 'unique:missing', bow.id, index, known));
});

test('summarizes matching caveats without discarding different constraints', () => {
  const entries = [
    'Contribution alone gives no guaranteed Freeze or sustained uptime.',
    'Contribution alone gives no guaranteed Shock or sustained uptime.',
    'Trigger interval still depends on hit cadence.',
  ];
  const grouped = groupCaveats(entries);
  assert.equal(grouped.length, 2);
  assert.match(grouped[0]!, /Freeze and Shock/);
  assert.equal(grouped[1], entries[2]);
  assert.equal(entries.length, 3);
});

test('saved class, skill, part and level bindings are checked against the exact available sources', () => {
  const classes = playableClasses(index, data);
  assert.equal(classes.length, sources.character.classes.length);
  assert.ok(!classes.some((row) => row.name === 'Templar' || row.name === 'Marauder'));
  const skill = data.skills!.gems!.find((g) => g.id === arrow.rawId)!;
  const def = skill.skillDefinitions.find((d) => d.primary)!,
    part = def.statSets[0]!;
  const options = {
    definition: def.id,
    part: part.id,
    skillLevel: String(part.levels[0]!.level),
    className: 'Ranger',
    ascendancy: 'Pathfinder',
    clause: arrow.clauses[0]!.id,
  };
  const initial = { ...emptyQuestion(), seeds: [arrow.id], options };
  assert.deepEqual(settingsToReview(initial, index, data), []);
  const altered = {
    ...initial,
    options: {
      ...options,
      part: 'no-longer-current',
      clause: 'old-modifier',
      ascendancy: 'Smith of Kitava',
    },
  };
  assert.deepEqual(
    settingsToReview(altered, index, data).map((row) => row.key),
    ['part', 'skillLevel', 'ascendancy', 'clause'],
  );
  const unavailable = { ...data, skills: undefined };
  assert.ok(
    settingsToReview(initial, index, unavailable).some(
      (row) => row.key === 'definition' && !row.choices,
    ),
  );
});

test('explicit playtest records remain inspectable and cannot be proposed as player skills', () => {
  const gem = index.entities.find((e) => e.name === 'Playtest Spell' && e.kind === 'skill');
  assert.ok(gem?.clauses.length);
  assert.equal(gem?.selectable, false);
  const plan = materializePlan({}, data, [gem!.rawId]);
  assert.ok(plan.rejected.some((r) => r.reason.includes('playtest')));
  const result = discover(index, { seeds: [bow.id], mode: 'forward' });
  assert.ok(result.results.every((row) => !row.pieces.includes(gem!.id)));
});

test('skill-specific mechanics appear before standalone delivery, with two independent trigger approaches', () => {
  const { base, query } = questionContext({ ...emptyQuestion(), seeds: [cyclone.id] }, {}, index);
  const results = discover(contextualIndex(index, data, base), query).results.slice(0, 5);
  assert.ok(results.every((c) => c.pieces.some((piece) => piece !== cyclone.id)));
  for (const key of ['trigger:eruption', 'trigger:fire'])
    assert.ok(
      results.some((c) => c.target === key),
      key,
    );
});

test('removal explains lost payoff and retained capabilities even with no lost guaranteed effect', () => {
  const { base, query } = questionContext(
    {
      ...emptyQuestion(),
      seeds: [bow.id, quiver.id, yoke.id],
      mode: 'remove',
      options: { remove: yoke.id },
    },
    {},
    index,
  );
  const result = discover(contextualIndex(index, data, base), query).results[0]!;
  assert.deepEqual(result.lost, []);
  assert.deepEqual(result.lostPossible, ['payoff:ailments']);
  assert.ok(['can:freeze', 'can:electrocute', 'can:shock'].every((f) => result.facts.includes(f)));
});

test('saved set 3 requires the actual Master at Arms allocation and never replays silently on set 1', () => {
  const q = { ...emptyQuestion(), seeds: [arrow.id], options: { set: '3' } };
  assert.equal(questionContext(q, {}, index).base.weaponSet, 3);
  assert.match(questionContext(q, {}, index).unavailableSet ?? '', /Manifold Master/);
  const current = { ...q, free: false };
  assert.match(
    questionContext(current, { className: 'Duelist', ascendancy: 'Master at Arms' }, index)
      .unavailableSet ?? '',
    /Manifold Master/,
  );
  const available = questionContext(
    current,
    { className: 'Duelist', ascendancy: 'Master at Arms', tree: { allocatedNodeIds: ['50042'] } },
    index,
  );
  assert.equal(available.unavailableSet, undefined);
  assert.equal(available.query.set, 3);
  assert.equal(available.base.weaponSet, 3);
});
test('trial configuration respects known free-query requirements through character setup', () => {
  const q = {
    seeds: [],
    set: 2,
    level: 20,
    className: 'Ranger',
    values: { 'attribute:dexterity': 20 },
  };
  const build = configuredTrial({}, q, {
    className: 'Ranger',
    level: '90',
    dexterity: '500',
    strength: '15',
  });
  assert.deepEqual(build, {
    weaponSet: 2,
    className: 'Ranger',
    level: 20,
    attributes: { dexterity: 20, strength: 15 },
  });
});
const item = (e: Entity) => ({
  itemId: e.rawId,
  variantId: e.id.endsWith('@unversioned') ? '' : e.id.split('@').pop(),
  variant: e.variant || 'Current',
  name: e.name,
});
function sample(seed: Entity | undefined, params: Partial<SavedQuery> = {}) {
  const state = { ...emptyQuestion(), ...params, seeds: seed ? [seed.id] : [] };
  const { base, query } = questionContext(state, {}, index);
  const results = discover(contextualIndex(index, data, base), query).results;
  const concept = results[0];
  assert.ok(concept, seed?.name);
  return { state, results, concept, query, base };
}

test('free exploration never inherits the equipped set, attributes, links, level or points', () => {
  const build = {
    className: 'Ranger',
    level: 80,
    weaponSet: 2,
    attributes: { dexterity: 180 },
    equipment: { amulet: item(yoke) },
    weaponSets: { 1: { 'main-hand': item(bow), 'off-hand': item(quiver) } },
    poe2Skills: [{ skillId: arrow.rawId, enabled: false, weaponSet: 1 }],
  };
  const copy = structuredClone(build);
  const blank = questionContext(emptyQuestion(), build, index);
  assert.deepEqual(blank.base, { weaponSet: 1 });
  assert.deepEqual(blank.query.active, []);
  assert.deepEqual(blank.query.values, {});
  const current = questionContext({ ...emptyQuestion(), free: false }, build, index);
  assert.equal(current.query.set, 2);
  assert.deepEqual(current.equipment, [yoke.id]);
  assert.equal(current.query.level, 80);
  assert.equal(current.query.values?.['attribute:dexterity'], 180);
  const one = questionContext(
    { ...emptyQuestion(), free: false, options: { set: '1', sockets: '0', spirit: '0' } },
    build,
    index,
  );
  assert.deepEqual(one.query.disabled, [arrow.id]);
  assert.equal(one.query.sockets, 0);
  assert.equal(one.query.values?.['resource:spirit:free'], 0);
  assert.equal(one.query.fixedSlots?.[quiver.id], 'off-hand');
  assert.ok(!one.query.openSlots?.includes('main-hand'));
  assert.deepEqual(build, copy);
});

test('unknown or historical equipped versions never acquire the current item clauses', () => {
  const current = { ...emptyQuestion(), free: false };
  for (const original of [
    { ...item(bow), variantId: '' },
    { ...item(bow), variantId: 'variant-1' },
    { ...item(bow), variant: 'Legacy' },
  ]) {
    const { query, warnings } = questionContext(
      current,
      { weaponSets: { 1: { 'main-hand': original } } },
      index,
    );
    assert.ok(!query.active?.includes(bow.id));
    assert.ok(!query.openSlots?.includes('main-hand'));
    assert.match(warnings.join(' '), /variant/);
  }
});

test('the exact proposed delivery, chosen alternative and saved proof survive replay without stale branch fields', () => {
  const { state, query, results, concept } = sample(bow);
  assert.ok(concept.pieces.includes(yoke.id) && concept.pieces.includes(quiver.id));
  const alternatives = deliveryChoices(index, concept, query, data);
  assert.equal(alternatives[0]?.entity.id, arrow.id);
  assert.ok(alternatives.every((r) => r.entity.acquisition === 'craftable'));
  assert.equal(weaponOptions(index, concept, arrow, query).length, 0);
  const other = results[1]!;
  const saved = saveSelection(state, other, alternatives[1]!.entity.id);
  assert.equal(selectedBranch(saved, results), 1);
  assert.equal(selectedBranch(saved, [concept]), -1);
  assert.deepEqual(withoutSelection(saved).options, {});
  assert.equal(state.options, undefined);
  assert.ok(
    !deliveryChoices(index, concept, { ...query, exclude: [arrow.id] }, data).some(
      (x) => x.entity.id === arrow.id,
    ),
  );
});

test('Fire trigger suggestions provide either a two-handed sword or two exact one-hand slots', () => {
  const { concept, query, base } = sample(cyclone, { goal: 'trigger:fire', mode: 'trigger' });
  const driver = deliveryChoices(index, concept, query, data)[0]!.entity;
  assert.equal(driver.id, cyclone.id);
  const options = weaponOptions(index, concept, driver, query);
  assert.deepEqual(
    options.map((o) => o.items.length),
    [1, 2],
  );
  assert.equal(options[1]!.items[0]!.name, 'Shortsword');
  for (const option of options) {
    const records = concept.pieces.map((id) => index.byId.get(id)!);
    const ids = stagedPieces(records, driver.id, option);
    const skill = data.skills!.gems!.find((s) => s.id === cyclone.rawId)!;
    assert.ok(ids.includes(cyclone.rawId));
    assert.ok(!ids.includes(source('Fireball', 'skill').rawId));
    const enriched = configuredTrial(base, query, {
      className: 'Warrior',
      ascendancy: 'Smith of Kitava',
      points: '90',
      ascPoints: '8',
      weaponPoints: '0',
    });
    const plan = materializePlan(enriched, data, ids, {
      skillId: driver.rawId,
      itemSlots: option.slots,
      grantKey: grantOptions(skill)[0]!.key,
      skillLevel: 1,
      skillQuality: 0,
    });
    assert.ok(plan.canStage, JSON.stringify(plan.rejected));
    assert.ok(!plan.complete && plan.warnings.length);
  }
  assert.equal(
    weaponOptions(index, concept, driver, { ...query, openSlots: ['main-hand'] }).length,
    1,
  );
  assert.equal(weaponOptions(index, concept, driver, { ...query, openSlots: [] }).length, 0);
  assert.deepEqual(base, { weaponSet: 1 });
});

test('goal-first Fire trigger can include both the source grant and payload, with an optional fifth weapon', () => {
  const params = { mode: 'trigger', goal: 'trigger:fire', options: { preferWeapon: 'yes' } };
  const auto = sample(undefined, params);
  assert.equal(auto.query.maxPieces, 5);
  assert.ok(auto.concept.steps.some((s) => s.rule.gives === 'skill:fire-spell-on-hit'));
  assert.ok(auto.concept.steps.some((s) => s.rule.gives === 'hit:melee'));
  assert.ok(auto.concept.steps.some((s) => s.rule.gives === 'payload:fire'));
  const manual = questionContext(
    { ...emptyQuestion(), ...params, options: { ...params.options, maxPieces: '2' } },
    {},
    index,
  );
  assert.equal(manual.query.maxPieces, 2);
});

test('an exact item-level check can prove the base pool without treating a potential modifier as rolled', () => {
  const affix = 'affix:Strength1',
    sword = source('Shortsword', 'base'),
    bow = source('Crude Bow', 'base');
  const { query } = questionContext(
    { ...emptyQuestion(), seeds: [sword.id, affix], mode: 'connect', options: { itemLevel: '1' } },
    {},
    index,
  );
  const concept = discover(index, query).results[0]!;
  assert.equal(concept.target, 'attribute:strength');
  assert.ok(concept.steps.some((s) => s.rule.entity === sword.id && s.state === 'established'));
  assert.ok(concept.missing.includes('affix:rolled:Strength1'));
  assert.ok(!concept.facts.includes('attribute:strength'));
  const assumed = 'affix:rolled:Strength1';
  assert.ok(canAssumeFor(assumed, query, index));
  assert.equal(canAssumeFor(assumed, { ...query, values: {} }, index), false);
  const roll = replay(index, query.seeds, { ...query, assume: [assumed] });
  assert.ok(
    [...roll.steps.values()].some(
      (step) => step.rule.gives === 'attribute:strength' && step.state === 'assumed',
    ),
  );
  assert.ok(!roll.facts.has('attribute:strength'));
  const other = { ...query, seeds: [bow.id, affix] };
  assert.match(replay(index, other.seeds, other).conflicts.join(' '), /no link/);
  assert.equal(discover(index, other).results.length, 0);
});

function socketItem(itemClass: string, ...ids: string[]) {
  const row = data.catalog!.bases!.find((b) => b.itemClass === itemClass && b.rarity === 'Normal')!;
  return {
    itemId: 'poe2-crafted-' + itemClass,
    baseId: row.id,
    crafted: true,
    rarity: 'Rare',
    itemClass,
    sockets: ids.map((id) => ({ id: 'Metadata/Items/SoulCores/' + id })),
  };
}
const withSockets = { ...emptyQuestion(), free: false };

test('socket evidence follows exact retained hosts, active set and occupants without borrowing a bonded effect', () => {
  const gloves = socketItem('Gloves', 'EmergentPossibility');
  const chest = socketItem('Body Armour', 'CarvedMajesty');
  const boots = socketItem('Boots', 'CarvedCunning');
  const weapon = socketItem('Bow', 'RuneAccuracy');
  const build = {
    level: 100,
    weaponSet: 1,
    equipment: { gloves, 'body-armour': chest, boots },
    weaponSets: { 1: { 'main-hand': weapon }, 2: {} },
  };
  const { query, warnings } = questionContext(withSockets, build, index, data);
  assert.ok(!warnings.some((w) => w.includes('unavailable')), warnings.join('\n'));
  const first = replay(index, query.locked!, query);
  const plan = planReferences(first.pieces, query);
  assert.equal(plan.changes.length, 0);
  assert.ok(plan.retained.some((e) => e.rawId === chest.baseId));
  assert.ok(plan.retained.some((e) => e.rawId.endsWith('/CarvedMajesty')));
  assert.ok(
    !first.facts.has('equipment:body-armour:normal'),
    'a crafted rare is not the Normal catalog exemplar',
  );
  assert.ok(first.facts.has('resource:spirit'));
  const bonded = 'augment:bonded:Gloves:Metadata/Items/SoulCores/EmergentPossibility';
  assert.equal(canAssumeFor(bonded, query, index), true);
  assert.equal(canAssumeFor(bonded, { ...query, socketHosts: [] }, index), false);
  const noHit = replay(index, query.locked!, { ...query, assume: [bonded] });
  assert.ok(
    [...noHit.steps.values()].some(
      (step) =>
        step.rule.gives === 'damage:elemental-increased' &&
        step.missing.some((key) => key.includes('hit:fire') && key.includes('hit:lightning')),
    ),
  );
  const tryBond = replay(index, query.locked!, {
    ...query,
    facts: [...(query.facts ?? []), 'hit:cold'],
    assume: [bonded],
  });
  assert.ok(
    [...tryBond.steps.values()].some(
      (step) => step.rule.gives === 'damage:elemental-increased' && step.state === 'assumed',
    ),
  );
  assert.ok(!tryBond.facts.has('damage:elemental-increased'));
  assert.match(
    first.rules.find((r) => r.gives === 'resource:spirit')!.summary,
    /2 socketed Idols give \+6 Spirit/,
  );
  assert.match(
    first.rules.find((r) => r.gives === 'damage:extra-random-element')!.summary,
    /2 socketed Runes/,
  );
  assert.ok(!first.facts.has('damage:extra-random-element'));
  assert.ok(!first.facts.has('damage:elemental-increased'));
  assert.ok(
    !first.rules.some(
      (r) => r.entity.endsWith('/EmergentPossibility') && r.scope?.slot === 'Body Armour',
    ),
  );
  const other = questionContext(
    { ...withSockets, options: { set: '2' } },
    build,
    index,
    data,
  ).query;
  assert.match(
    replay(index, other.locked!, other).rules.find(
      (r) => r.gives === 'damage:extra-random-element',
    )!.summary,
    /1 socketed Rune /,
  );
  const noChest = replay(
    index,
    query.locked!.filter((id) => id !== 'base:' + chest.baseId),
    query,
  );
  assert.ok(!noChest.facts.has('resource:spirit'));
  const unlocked = questionContext(
    { ...withSockets, options: { keep: 'no' } },
    build,
    index,
    data,
  ).query;
  assert.equal(unlocked.socketHosts, undefined);
  assert.equal(questionContext(emptyQuestion(), build, index, data).query.socketHosts, undefined);
});

test('incompatible, duplicate, stale and transformed socket states never grant occupant effects', () => {
  const chest = socketItem('Body Armour', 'CarvedMajesty', 'CarvedMischief');
  const bad = socketItem('Gloves', 'RuneSpecial13');
  const checked = questionContext(
    withSockets,
    { equipment: { 'body-armour': chest, gloves: bad } },
    index,
    data,
  );
  assert.equal(checked.query.socketHosts, undefined);
  assert.ok(checked.warnings.some((w) => w.includes('limit')));
  const stale = {
    ...socketItem('Gloves'),
    sockets: [{ id: 'Metadata/Items/SoulCores/EmergentPossibility', effects: ['made up'] }],
  };
  assert.equal(
    questionContext(withSockets, { equipment: { gloves: stale } }, index, data).query.socketHosts,
    undefined,
  );
  const change = {
    augmentSockets: 0,
    jewelSockets: 1,
    changedBy: 'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket',
  };
  const gloves = { ...socketItem('Gloves'), socketTopology: change };
  const { query } = questionContext(withSockets, { equipment: { gloves } }, index, data);
  const transformed = replay(index, query.locked!, query);
  assert.ok(transformed.facts.has('item:gloves:jewel-socket'));
  assert.ok(!transformed.facts.has('augment:socketed-rune'));
  assert.ok(!transformed.facts.has('item:gloves:augment-sockets'));
  const wrong = { ...socketItem('Boots'), socketTopology: change };
  assert.equal(
    questionContext(withSockets, { equipment: { boots: wrong } }, index, data).query.socketHosts,
    undefined,
  );
});

test('ordered instillation access is source evidence and cannot substitute for an allocation', () => {
  const recipes = index.entities.filter((e) => e.instillation);
  assert.equal(recipes.length, 959);
  for (const e of recipes)
    assert.equal(e.instillation!.clauses.length, sources.tree.nodes[e.rawId].stats.length);
  assert.equal(
    recipes.reduce((n, e) => n + e.instillation!.clauses.length, 0),
    1727,
  );
  const storm = index.byId.get('passive:43139')!;
  assert.deepEqual(storm.instillation?.emotions, [
    'Concentrated Liquid Isolation',
    'Liquid Despair',
    'Diluted Liquid Guilt',
  ]);
  assert.equal(storm.instillation?.id, 'elemental40');
  assert.ok(!index.rules.some((r) => r.gives.startsWith('instill:')));
  const access = index.instillations!;
  assert.equal(access.byRecipe.size, 959);
  assert.equal(access.byPassive.size, 959);
  assert.equal(
    [...access.byRecipe.values()].reduce((n, p) => n + p.installed.length, 0),
    1727,
  );
  const selected = access.byPassive.get(storm.id)!;
  assert.equal(selected.recipe.gives, 'instill:recipe:elemental40');
  assert.ok(
    selected.installed.every((r) => r.needs?.includes('item:instilled-notable:elemental40')),
  );
  assert.ok(!selected.installed.some((r) => r.gives === 'passive:43139'));
  assert.deepEqual(matchInstillations(access, selected.currencyIds), [selected]);
  const [a, b, c] = selected.currencyIds;
  assert.ok(!matchInstillations(access, [a, c, b]).includes(selected));
  assert.ok(matchInstillations(access, ['', b, '']).includes(selected));
  assert.deepEqual(matchInstillations(access, ['Ancient', b, c]), []);
  assert.ok(lookup(index, 'Stormbreaker instillation').some((row) => row.id === storm.id));
  const repeated = access.byRecipe.get('mana_leech19')!;
  assert.equal(repeated.currencyIds[0], repeated.currencyIds[1]);
  assert.deepEqual(matchInstillations(access, repeated.currencyIds), [repeated]);
});

test('forged target lists, duplicated positions and wrong fixed slots do not grant occupied socket evidence', () => {
  const gloves = socketItem('Gloves', 'EmergentPossibility');
  const head = socketItem('Helmet');
  const build = { level: 95, weaponSet: 1, equipment: { gloves } };
  const { query } = questionContext(withSockets, build, index, data);
  const host = query.socketHosts![0]!,
    occupant = host.occupants[0]!;
  const gate = 'augment:socket:Gloves:Metadata/Items/SoulCores/EmergentPossibility';
  assert.ok(replay(index, query.locked!, query).facts.has(gate));
  const helmet = 'base:' + head.baseId;
  const ids = query.locked!.map((id) => (id === host.host ? helmet : id));
  const forged = {
    ...query,
    fixedSlots: { [helmet]: 'helmet' },
    locked: ids,
    active: ids,
    socketHosts: [
      { ...host, host: helmet, slot: 'helmet', occupants: [{ ...occupant, targets: ['Gloves'] }] },
    ],
  };
  const wrong = replay(index, ids, forged);
  assert.ok(!wrong.facts.has(gate));
  assert.ok(!wrong.rules.some((r) => r.entity === occupant.id && r.scope?.slot === 'Gloves'));
  const changed = {
    ...forged,
    fixedSlots: { [helmet]: 'gloves' },
    socketHosts: [{ ...host, host: helmet }],
  };
  assert.ok(!replay(index, ids, changed).facts.has(gate));
  const duplicate = {
    ...query,
    socketHosts: [{ ...host, capacity: 2, occupants: [occupant, occupant] }],
  };
  assert.ok(!replay(index, query.locked!, duplicate).facts.has(gate));
});

test('Acrimonious checks its Jewel base, level, socket access and hypothetical roll independently', () => {
  const emerald = source('Emerald', 'base'),
    ruby = source('Ruby', 'base');
  const affix = 'affix:JewelAilmentEffect';
  const roll = 'affix:rolled:JewelAilmentEffect';
  const placement = 'jewel:socketed:JewelAilmentEffect';
  const ask = {
    ...emptyQuestion(),
    free: false,
    mode: 'connect',
    seeds: [emerald.id, affix],
    options: { itemLevel: '65' },
  };
  const tree = { allocatedNodeIds: ['26725'], nodeWeaponSets: { '26725': [1] } };
  const current = questionContext(ask, { weaponSet: 1, tree }, index, data).query;
  const other = questionContext(ask, { weaponSet: 2, tree }, index, data).query;
  assert.ok(current.locked?.includes('passive:26725'));
  assert.ok(!other.locked?.includes('passive:26725'));
  assert.ok(canAssumeFor(roll, current, index));
  assert.ok(canAssumeFor(placement, current, index));
  assert.equal(canAssumeFor(roll, { ...current, seeds: [ruby.id, affix] }, index), false);
  const selected = [...current.seeds, ...current.locked!];
  const before = replay(index, selected, current);
  assert.deepEqual(before.conflicts, []);
  assert.ok(before.facts.has('jewel:access'));
  assert.ok(!before.facts.has('ailment:magnitude'));
  const assume = [roll, placement];
  const staged = replay(index, selected, { ...current, assume });
  assert.ok(
    [...staged.steps.values()].some(
      (s) => s.rule.gives === 'ailment:magnitude' && s.state === 'assumed',
    ),
  );
  assert.ok(!staged.facts.has('ailment:magnitude'));
  const missing = replay(index, other.seeds, { ...other, assume });
  assert.ok(!missing.facts.has('jewel:access'));
  assert.ok(
    [...missing.steps.values()].some(
      (s) => s.rule.gives === 'ailment:magnitude' && s.missing.includes('jewel:access'),
    ),
  );
  const impossible = { ...current, seeds: [ruby.id, affix], assume };
  assert.match(replay(index, impossible.seeds, impossible).conflicts.join(' '), /no link/);
  for (const id of ['62152', '17788', '11184', '43398']) {
    assert.ok(!index.byEntity.get('passive:' + id)?.some((r) => r.gives === 'jewel:access'), id);
  }
  const rage = index.byEntity
    .get('affix:JewelRageonHit')
    ?.find((r) => r.gives === 'resource:rage:available');
  assert.ok(
    rage?.needs?.includes('jewel:access') && rage.needs.includes('jewel:socketed:JewelRageonHit'),
  );
});
