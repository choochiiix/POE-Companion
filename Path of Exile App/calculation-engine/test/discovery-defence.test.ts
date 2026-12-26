import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Clause, Entity, RuleSpec, Sources } from '../poe2/discovery/types.ts';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { buildIndex } from '../poe2/discovery/index.ts';
import { replay } from '../poe2/discovery/replay.ts';
import { assess } from '../poe2/discovery/legality.ts';
import { discover } from '../poe2/discovery/search.ts';
import { responseRules } from '../poe2/discovery/responses.ts';
import { defenceRules } from '../poe2/discovery/defence.ts';

const clause = (text: string, id = 'fixture'): Clause => ({
  id,
  text,
  refs: [id],
  stats: {},
  statIds: [],
});
const entity = (name: string, kind: Entity['kind'], lines: string[]): Entity => ({
  id: `${kind}:fixture`,
  rawId: 'fixture',
  kind,
  name,
  artifact: 'fixture',
  revision: 'pinned',
  clauses: lines.map((line, i) => clause(line, `fixture:${i}`)),
});
const map = (input: Entity): RuleSpec[] => {
  const rules: RuleSpec[] = [];
  defenceRules(input, (_clause, spec) => rules.push(spec));
  return rules;
};

const read = (file: string) =>
  JSON.parse(readFileSync(new URL(`../../renderer/public/poe2/${file}`, import.meta.url), 'utf8'));
const realSources: Sources = {
  catalog: read('items/items.json'),
  skills: read('skills/data.json'),
  tree: read('tree/tree.json'),
  theory: read('theory/index.json'),
  augments: read('augments/index.json'),
  character: read('character/classes.json'),
};
let realCatalog: ReturnType<typeof normalizeCatalog> | undefined;
const realEntity = (rawId: string): Entity => {
  realCatalog ??= normalizeCatalog(realSources);
  const result = realCatalog.entities.find((candidate) => candidate.rawId === rawId);
  assert.ok(result, `real normalized catalog contains ${rawId}`);
  return result;
};
const mapped = (rawId: string) => map(realEntity(rawId));

test('Infernal Step self damage keeps gain-before-damage, amount, unknown hit status and stack dependency', () => {
  const rules = mapped('Metadata/Items/Gems/SkillGemInfernalStep');
  const selfDamage = rules.find(
    (rule) =>
      rule.gives === 'self:fire' && rule.needs?.includes('resource:sacrificial-flame:stack'),
  );
  assert.ok(selfDamage);
  assert.match(selfDamage.summary, /gain 1 Sacrificial Flame then take 400 Fire Damage/i);
  assert.deepEqual(selfDamage.needs, ['resource:sacrificial-flame:stack']);
  assert.equal(selfDamage.scope?.target, 'self');
  assert.ok(
    selfDamage.gaps?.some((gap) => gap.includes('400 Fire damage per Sacrificial Flame stack')),
  );
  assert.ok(
    selfDamage.gaps?.some((gap) =>
      gap.includes('does not establish whether this self-damage is a hit'),
    ),
  );
  assert.ok(rules.some((rule) => rule.gives === 'resource:sacrificial-flame:stack'));
});

test('real Infernal Step newline clauses map cap, expiry, scaling, repeated Strike and repeat speed', () => {
  const rules = mapped('Metadata/Items/Gems/SkillGemInfernalStep');
  const termRules = mapped('keyword:SacrificialFlame');
  const repeats = rules.find((rule) => rule.gives === 'delivery:repeat:strike');
  const repeatSpeed = rules.find((rule) => rule.gives === 'scaling:attack-speed:additional-strike');
  const damage = rules.find((rule) => rule.gives === 'scaling:damage:more:per-sacrificial-flame');
  assert.ok(
    termRules.some(
      (rule) => rule.gives === 'resource:sacrificial-flame:cap' && rule.threshold?.min === 3,
    ),
  );
  assert.ok(
    termRules.some(
      (rule) =>
        rule.gives === 'resource:sacrificial-flame:expiry' && rule.summary.includes('12 seconds'),
    ),
  );
  assert.ok(repeats, 'newline in the original stat text is normalized before matching');
  assert.deepEqual(repeatSpeed?.needs, ['delivery:repeat:strike']);
  assert.deepEqual(damage?.needs, ['resource:sacrificial-flame:stack']);
});

test('Smith Masterwork requires normal armour and allocatable notable state without generating the equipment fact', () => {
  const rules = mapped('9988');
  const restriction = rules.find((rule) => rule.gives === 'constraint:body-armour:normal-only');
  const armour = rules.find((rule) => rule.gives === 'defence:armour');
  assert.ok(restriction);
  assert.deepEqual(restriction.needs, ['equipment:body-armour:normal']);
  assert.ok(restriction.forbids?.includes('equipment:body-armour:rare'));
  assert.ok(!restriction.forbids?.includes('equipment:body-armour:normal'));
  assert.ok(!rules.some((rule) => rule.gives === 'equipment:body-armour:normal'));
  assert.deepEqual(armour?.needs, [
    'equipment:body-armour:normal',
    'passive:connected-notable:allocated',
  ]);
});

test('Flowing Metal, Tantalum Alloy, Leather Bindings and Heatproofing have real connected-body prerequisites', () => {
  const flowing = mapped('13772').find((rule) => rule.gives === 'mitigation:elemental:hit');
  const fireResistance = mapped('61039').find(
    (rule) => rule.gives === 'mitigation:fire:resistance',
  );
  const regen = mapped('8525').find((rule) => rule.gives === 'recovery:life:regen');
  const ailmentProtection = mapped('25438').find((rule) => rule.gives === 'prevention:ailment');
  for (const rule of [flowing, fireResistance, regen, ailmentProtection]) {
    assert.ok(rule, 'expected a supported real Smith of Kitava passive mapping');
    assert.ok(rule.needs?.includes('passive:9988'));
    assert.ok(rule.needs?.includes('equipment:body-armour'));
  }
  assert.ok(flowing?.needs?.includes('damage:hit'));
  assert.ok(flowing?.needs?.includes('self:fire'));
  assert.ok(fireResistance?.needs?.includes('self:fire'));
  assert.ok(regen?.needs?.includes('self:fire'));
  assert.ok(!ailmentProtection?.needs?.includes('self:fire'));
  assert.ok(
    ailmentProtection?.gaps?.some((gap) => gap.includes('does not mitigate direct self-damage')),
  );
});

test('direct Armour-to-Fire and generic resistance map only applicable hit or Fire damage', () => {
  const fireArmour = mapped('372').find((rule) => rule.gives === 'mitigation:fire:hit:armour');
  assert.ok(fireArmour?.needs?.includes('damage:hit'));
  assert.ok(fireArmour?.needs?.includes('self:fire'));
  const negative = map(entity('resistance loss', 'passive', ['-10% to Fire Resistance']));
  assert.ok(negative.some((rule) => rule.gives === 'defence:resistance:fire:loss'));
  assert.ok(!negative.some((rule) => rule.gives === 'mitigation:fire:resistance'));
});

test('Doryani Prototype maps Armour-to-Lightning hits and separates the Presence resistance effect', () => {
  const rules = mapped('unique:31');
  const armour = rules.find((rule) => rule.gives === 'defence:armour');
  const lightningArmour = rules.find((rule) => rule.gives === 'mitigation:lightning:hit:armour');
  const presence = rules.find(
    (rule) => rule.gives === 'enemy:resistance:lightning:equal-to-player',
  );
  const resistanceRestriction = rules.find(
    (rule) => rule.gives === 'mitigation:lightning:resistance:disabled',
  );
  assert.ok(armour, 'the unique increased Armour line is recognized');
  assert.ok(lightningArmour);
  assert.deepEqual(lightningArmour.needs, ['defence:armour', 'damage:hit', 'self:lightning']);
  assert.equal(lightningArmour.scope?.damage, 'hit');
  assert.ok(presence?.needs?.includes('enemy:in-presence'));
  assert.equal(presence?.scope?.target, 'enemy');
  assert.ok(presence?.gaps?.some((gap) => gap.includes('does not grant or increase the player')));
  assert.deepEqual(resistanceRestriction?.needs, ['self:lightning']);
  assert.ok(
    resistanceRestriction?.gaps?.some((gap) => gap.includes('Other defenses may still apply')),
  );
  assert.ok(!rules.some((rule) => rule.gives === 'mitigation:lightning:resistance'));
});

test('Armour-to-elemental and resistance-setting rules reject unsupported damage and scope', () => {
  const wrongType = map(
    entity('Wrong damage', 'unique', ['+100% of Armour also applies to Lightning Damage']),
  );
  assert.ok(wrongType.some((rule) => rule.gives === 'mitigation:lightning:hit:armour'));
  assert.ok(!wrongType.some((rule) => rule.needs?.includes('self:fire')));
  const wrongWording = map(
    entity('Wrong scope', 'unique', [
      'Enemies have Lightning Resistance equal to yours',
      'Lightning Resistance does not affect Lightning damage dealt',
      '+100% of Armour also applies to Lightning Damage over Time',
    ]),
  );
  assert.deepEqual(wrongWording, []);
});

test('life regeneration and hit mitigation stay distinct from ailment protection and resource costs', () => {
  const rules = map(
    entity('Defensive fixture', 'passive', [
      'Regenerate 2% of maximum Life per second',
      '30% less Damage taken from Hits',
      'Unaffected by Damaging Ailments',
      'Spend 5 Mana',
    ]),
  );
  assert.ok(rules.some((rule) => rule.gives === 'recovery:life:regen'));
  assert.ok(rules.some((rule) => rule.gives === 'mitigation:hit'));
  const prevention = rules.find((rule) => rule.gives === 'prevention:ailment');
  assert.ok(prevention?.gaps?.some((gap) => gap.includes('does not mitigate direct self-damage')));
  assert.ok(
    rules.some(
      (rule) =>
        rule.gives === 'resource:mana:spent' && rule.needs?.includes('resource:mana:available'),
    ),
  );
  assert.ok(!rules.some((rule) => rule.gives === 'self:fire'));
});

test('enemy damage, Fire costs and vague protection wording do not become self-damage mitigation', () => {
  const rules = map(
    entity('Negative controls', 'skill', [
      'Enemy takes 400 Fire Damage',
      'Spend 400 Fire Damage',
      'Take less damage from dangerous effects',
      'Unaffected by Ignite',
    ]),
  );
  assert.ok(!rules.some((rule) => rule.gives === 'self:fire'));
  assert.ok(!rules.some((rule) => rule.gives.startsWith('mitigation:')));
  assert.ok(rules.some((rule) => rule.gives === 'prevention:ailment'));
});

test('resource gain and resource spending join on an exact shared available fact', () => {
  const gain = mapped('ManaGainedFromEnemyDeath7').find(
    (rule) => rule.gives === 'resource:mana:available',
  );
  const spend = mapped('Metadata/Items/Gem/SupportGemAblation').find(
    (rule) => rule.gives === 'resource:life:spent',
  );
  const costScale = map(
    entity('Life cost modifier', 'passive', ['15% increased Life Cost of Skills']),
  ).find((rule) => rule.gives === 'resource:life:cost');
  assert.equal(gain?.scope?.event, 'kill');
  assert.deepEqual(spend?.needs, ['resource:life:available']);
  assert.ok(costScale);
});

test('conditional Armour and recovery keep their source conditions', () => {
  const armour = map(
    entity('Conditional defence', 'passive', ['20% increased Armour while stationary']),
  ).find((rule) => rule.gives === 'defence:armour');
  const recovery = map(
    entity('Conditional recovery', 'passive', [
      'Regenerate 0.5% of maximum Life per second if you have been Hit Recently',
    ]),
  ).find((rule) => rule.gives === 'recovery:life:regen');
  assert.ok(armour?.needs?.some((fact) => fact.includes('stationary')));
  assert.ok(recovery?.needs?.some((fact) => fact.includes('hit-recently')));
});

test('a prefix or suffix is incompatible with the Normal-only chest, but a roll on a different item is independent', () => {
  const chest = realEntity('Metadata/Items/Armours/BodyArmours/FourBodyStr1');
  const helm = realEntity('Metadata/Items/Armours/Helmets/FourHelmetStr1');
  const suffix = realEntity('ArmourAppliesToElementalDamage1'),
    strength = realEntity('Strength1');
  assert.equal(suffix.affixType, 'suffix');
  const trio = [chest, realEntity('9988'), realEntity('13772')];
  const index = buildIndex({ ...realCatalog!, entities: [...trio, suffix, helm, strength] });
  const ids = trio.map((row) => row.id);
  const seeds = [...ids, suffix.id];
  const original = replay(index, ids, { seeds: ids });
  assert.ok(original.facts.has('equipment:body-armour:normal'));
  const modded = replay(index, seeds, { seeds, values: { 'item:level': 87 } });
  assert.ok(!modded.facts.has('equipment:body-armour:normal'));
  assert.ok(modded.conflicts.some((reason) => reason.includes('non-Normal')));
  const supplied = assess(index, [...trio, suffix], {
    seeds,
    facts: ['equipment:body-armour:normal'],
  });
  assert.match(supplied.conflicts.join(' '), /non-Normal/);
  const other = replay(index, [...ids, helm.id, strength.id], {
    seeds: [helm.id, strength.id],
    values: { 'item:level': 87 },
  });
  assert.ok(other.facts.has('equipment:body-armour:normal'));
  assert.deepEqual(other.conflicts, []);
});

test('ring three is a legal destination only with the proven Unfurled Finger passive fact', () => {
  realCatalog ??= normalizeCatalog(realSources);
  const ring: Entity = { ...entity('Ruby Ring', 'base', []), id: 'base:ring-fixture', slot: 'ring',
    allowedSlots: ['ring-one', 'ring-two'], acquisition: 'equipment' };
  const index = buildIndex({ ...realCatalog, entities: [ring] });
  const withoutGrant = assess(index, [ring], { seeds: [ring.id], openSlots: ['ring-three'] });
  assert.ok(withoutGrant.conflicts.some(message => message.includes('No open ring-one or ring-two slot')));
  const withGrant = assess(index, [ring], {
    seeds: [ring.id], facts: ['passive:34785'], openSlots: ['ring-three'],
  });
  assert.deepEqual(withGrant.conflicts, []);
  assert.equal(withGrant.placements?.[ring.id], 'ring-three');
});

test('a granted skill page cannot make its conversions, recovery or charge rules global', () => {
  realCatalog ??= normalizeCatalog(realSources);
  const index = buildIndex(realCatalog);
  const expression = index.byId.get('passive:52448')!;
  assert.ok(
    expression.clauses.some(
      (c) => c.definition === 'granted:Elemental Expression' && /converted|converts/i.test(c.text),
    ),
  );
  assert.ok(!index.byEntity.get(expression.id)?.some((r) => r.effect === 'converts'));
  const nested = index.rules.filter((r) => r.clause.definition?.startsWith('granted:'));
  assert.ok(nested.every((r) => r.clause.definition === r.scope?.definition));
  assert.ok(nested.some((r) => r.gives === 'energy:fire-spell-on-hit:max'));
});

test('a personal Ignite event cannot come from a prior target state or an unowned Presence effect', () => {
  realCatalog ??= normalizeCatalog(realSources);
  const index = buildIndex(realCatalog);
  const current = (name: string) =>
    index.entities.find((e) => e.name === name && e.kind !== 'term' && e.selectable !== false)!.id;
  const item = current('Fireflower');
  const prior = replay(index, [item], { seeds: [item], facts: ['state:ignite'] });
  assert.ok(!prior.facts.has('self:fire'));
  const presence = current('Radiant Grief');
  const aura = replay(index, [item, presence], {
    seeds: [item, presence],
    facts: ['target:in-presence'],
  });
  assert.ok(aura.facts.has('state:ignite'));
  assert.ok(!aura.facts.has('event:you-ignite') && !aura.facts.has('self:fire'));
  const cast = current('Fireball');
  const flame = replay(index, [item, cast], {
    seeds: [item, cast],
    skill: cast,
    assume: ['test:ignite'],
  });
  assert.ok(
    [...flame.steps.values()].some(
      (s) => s.rule.gives === 'event:you-ignite' && s.state === 'assumed',
    ),
  );
  assert.ok(
    [...flame.steps.values()].some((s) => s.rule.gives === 'self:fire' && s.state === 'assumed'),
  );
  assert.ok(!flame.facts.has('self:fire'));
  const invalid = replay(index, [item], {
    seeds: [item],
    assume: ['event:you-ignite'],
    forbid: ['state:ignite'],
  });
  assert.match(invalid.conflicts.join(' '), /excluded Ignite/i);
  const both = replay(index, [item], { seeds: [item], assume: ['damage:hit', 'damage:dot'] });
  assert.ok(both.conflicts.length);
});

test('recovery, hit reduction and resistance answer different source events', () => {
  realCatalog ??= normalizeCatalog(realSources);
  const index = buildIndex(realCatalog);
  const id = (name: string) =>
    index.entities.find((e) => e.name === name && e.kind !== 'term' && e.selectable !== false)!.id;
  const mace = id('Nebuloch'),
    shield = id('Soul Tether'),
    sword = id('Hiltless'),
    chest = id('Rusted Cuirass');
  const mana = id('Necromantic Conduit');
  const lich = discover(index, { seeds: [mana], mode: 'solve' });
  assert.ok(
    lich.results.some(
      (c) => c.pieces.includes(id('Soulless Form')) && c.target === 'recovery:mana:offset',
    ),
  );
  const held = discover(index, {
    seeds: [mace],
    mode: 'solve',
    values: { 'charge:endurance:available': 2 },
  });
  assert.ok(held.results.some((c) => c.target === 'mitigation:chaos:over-time'));
  assert.ok(!held.results.some((c) => c.target === 'mitigation:physical:hit'));
  const none = replay(index, [mace], {
    seeds: [mace],
    values: { 'charge:endurance:available': 0 },
  });
  assert.ok(!none.facts.has('self:chaos-over-time'));
  const loss = discover(index, { seeds: [shield], mode: 'solve' });
  assert.ok(
    loss.results.some(
      (c) =>
        c.target === 'recovery:energy-shield:offset' &&
        c.missing.some((f) => f.startsWith('augment:bonded:')),
    ),
  );
  assert.ok(!loss.results.some((c) => c.steps.some((s) => s.rule.effect === 'mitigates')));
  const ids = [sword, chest, id('Cyclone')];
  const active = replay(index, ids, { seeds: ids, skill: id('Cyclone') });
  assert.ok(active.facts.has('used:attack'));
  assert.ok(
    [...active.steps.values()].some(
      (s) => s.rule.gives === 'mitigation:physical:hit' && s.missing.includes('damage:hit'),
    ),
  );
  const triggered = replay(index, ids, {
    seeds: ids,
    skill: id('Cyclone'),
    facts: ['hit:triggered'],
  });
  assert.ok(!triggered.facts.has('used:attack'));
  const near: RuleSpec[] = [];
  responseRules(
    entity('Not our recovery', 'unique', [
      'Minions Regenerate 2% of maximum Life per second',
      'Regenerate 4% of maximum Life per second while Stationary',
      '+(10-2)% to Chaos Resistance',
      '+0% to Chaos Resistance',
      'Enemies have +5% to Chaos Resistance',
    ]),
    (_, spec) => near.push(spec),
  );
  assert.deepEqual(near, []);
});
