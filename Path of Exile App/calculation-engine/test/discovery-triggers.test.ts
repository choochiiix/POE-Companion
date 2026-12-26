import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Clause, Entity, RuleSpec } from '../poe2/discovery/types.ts';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { buildIndex } from '../poe2/discovery/index.ts';
import { replay, trace } from '../poe2/discovery/replay.ts';
import { discover } from '../poe2/discovery/search.ts';
import { triggerRules, fireSpellMaximumEnergy } from '../poe2/discovery/triggers.ts';

function entity(
  name: string,
  kind: Entity['kind'],
  clauses: Clause[],
  extra: Partial<Entity> = {},
): Entity {
  const rawId = name.toLowerCase().replaceAll(' ', '-');
  return {
    id: `${kind}:${rawId}`,
    rawId,
    name,
    kind,
    artifact: 'fixture',
    revision: 'fixture-v1',
    clauses,
    ...extra,
  };
}
function clause(id: string, text: string, definition?: string, statIds: string[] = []): Clause {
  return {
    id,
    text,
    original: text,
    refs: [id],
    stats: {},
    statIds,
    ...(definition ? { definition } : {}),
  };
}
function rules(source: Entity): RuleSpec[] {
  const output: RuleSpec[] = [];
  triggerRules(source, (_clause, spec) => output.push(spec));
  return output;
}

test('delivery identities expose melee and Strike capabilities with attack prerequisites', () => {
  const source = entity('Cyclone', 'skill', [
    clause(
      'cyclone:identity',
      'Delivery definition: Attack, Hit, Melee, Strike, Channel, manually cast.',
    ),
  ]);
  const mapped = rules(source);
  assert.deepEqual(mapped.find((rule) => rule.gives === 'hit:melee')?.needs, ['hit:attack']);
  assert.deepEqual(mapped.find((rule) => rule.gives === 'hit:strike')?.needs, ['hit:attack']);
  assert.equal(mapped.find((rule) => rule.gives === 'used:self')?.scope?.skill, source.id);
  assert.equal(
    rules(
      entity('Rain of Arrows', 'skill', [
        clause('rain:identity', 'Delivery definition: Attack, Hit, Bow, manually cast.'),
      ]),
    ).some((rule) => rule.gives === 'hit:strike'),
    false,
  );
  for (const definition of [
    'Delivery definition: Attack, Hit, Melee, Strike, not manually cast.',
    'Delivery definition: Attack, Hit, Melee, Strike, Triggered, manually cast.',
    'Delivery definition: Attack, Hit, Melee, Strike, UsedByProxy, manually cast.',
  ]) {
    const excluded = rules(
      entity('Restricted delivery', 'skill', [clause('restricted:identity', definition)]),
    );
    assert.equal(
      excluded.some((rule) => rule.gives === 'hit:melee' || rule.gives === 'hit:strike'),
      false,
    );
  }
});

test('Fireball is a Fire spell payload while Fire Spell on Hit requires its distinct energy threshold', () => {
  const fireball = entity('Fireball', 'skill', [
    clause(
      'fireball:identity',
      'Delivery definition: Spell, Hit, Fire, Triggerable, manually cast.',
    ),
  ]);
  const payload = rules(fireball).find((rule) => rule.gives === 'payload:fire');
  assert.deepEqual(payload?.needs, ['hit:spell']);
  assert.equal(payload?.scope?.skill, fireball.id);

  const trigger = entity('Fire Spell on Hit', 'skill', [
    clause(
      'fire-on-hit:description',
      'While active, gains Energy when you Hit enemies with Melee Attacks and triggers socketed Fire spells on reaching maximum Energy.',
    ),
    {
      ...clause(
        'fire-on-hit:gain',
        "Gains 3 Energy per Power of enemies you Hit with Melee Attacks, modified by the percentage of the enemy's Ailment Threshold the Hit will deal.",
        'cast_fire_spell_on_hit',
        ['cast_fire_spell_on_hit_gain_X_centienergy_per_monster_power_on_hit'],
      ),
      stats: { cast_fire_spell_on_hit_gain_X_centienergy_per_monster_power_on_hit: 300 },
    },
    clause(
      'fire-on-hit:trigger',
      'Can only socket Fire Spells. Triggers all Socketed Spells and loses all Energy on reaching maximum Energy.',
      'cast_fire_spell_on_hit',
      ['generic_ongoing_trigger_triggers_at_maximum_energy'],
    ),
  ]);
  const mapped = rules(trigger);
  assert.equal(mapped.filter((rule) => rule.gives === 'energy:fire-spell-on-hit').length, 1);
  assert.deepEqual(mapped.find((rule) => rule.gives === 'energy:fire-spell-on-hit')?.needs, [
    'active:fire-spell-on-hit',
    'hit:attack',
    'hit:melee',
    'enemy:power',
    'hit:ailment-threshold-contribution',
  ]);
  const fireTrigger = mapped.find((rule) => rule.gives === 'trigger:fire');
  assert.deepEqual(fireTrigger?.needs, [
    'energy:fire-spell-on-hit:filled',
    'payload:fire',
    'socket:fire-spell-on-hit',
  ]);
  assert.ok(fireTrigger?.gaps?.some((gap) => gap.includes('maximum value')));
  assert.ok(
    mapped.some(
      (rule) => rule.gives === 'energy:fire-spell-on-hit:reset' && rule.effect === 'consumes',
    ),
  );
  assert.ok(
    mapped.find((rule) => rule.gives === 'energy:fire-spell-on-hit:filled')?.mapping === 'partial',
  );
});

test('Volcanic Eruption preserves the conjunction of self-used Strike hit and existing Ignite', () => {
  const source = entity('Example Support', 'support', [
    clause(
      've:support',
      'Supported Strikes trigger Volcanic Eruption on Hitting Ignited Enemies.',
      'SupportVolcanicEruptionPlayer',
      ['support_volcanic_eruption_%_chance_to_trigger_vs_ignited_enemies'],
    ),
  ]);
  const mapped = rules(source).find((rule) => rule.gives === 'trigger:eruption');
  assert.deepEqual(mapped?.needs, ['hit:attack', 'hit:strike', 'used:self', 'state:ignite']);
  assert.equal(mapped?.scope?.event, 'strike-hit');
  assert.equal(mapped?.scope?.stage, 'on-hit');
  assert.ok(mapped?.summary.includes('already Ignited'));

  const nearMiss = entity('Example Support', 'support', [
    clause(
      've:near-miss',
      'Supported Attacks trigger Volcanic Eruption on Hitting Ignited Enemies.',
    ),
  ]);
  assert.equal(
    rules(nearMiss).some((rule) => rule.gives === 'trigger:eruption'),
    false,
  );
});

test('an unsupported triggered-hit source remains a conditional diagnostic', () => {
  const source = entity(
    'Unresolved child',
    'skill',
    [
      clause(
        'child:identity',
        'Delivery definition: Attack, Hit, Triggered, InbuiltTrigger, not manually cast.',
        'unresolved_child',
      ),
    ],
    { primaryDefinition: 'unresolved_child' },
  );
  const mapped = rules(source);
  const childHit = mapped.find((rule) => rule.gives === 'hit:triggered');
  assert.equal(childHit?.mapping, 'partial');
  assert.deepEqual(childHit?.needs, ['event:trigger:unresolved_child']);
  assert.ok(childHit?.gaps?.some((gap) => gap.includes('remains unresolved')));
  assert.equal(
    mapped.some((rule) =>
      ['hit:attack', 'hit:melee', 'hit:strike', 'used:self'].includes(rule.gives),
    ),
    false,
  );
});

test('Radiant Grief accepts exact Presence Ignite clauses and keeps amount per selected variant', () => {
  const current = entity(
    'Different Item Name',
    'unique',
    [
      clause(
        'radiant:current',
        'Enemies in your Presence are Ignited as though dealt 200 Base Fire Damage.',
      ),
    ],
    { variant: 'Current' },
  );
  const legacy = entity(
    'Different Item Name',
    'unique',
    [
      clause(
        'radiant:legacy',
        'Enemies in your Presence are Ignited as though dealt 100 Base Fire Damage.',
      ),
    ],
    { variant: 'Pre 0.5.0' },
  );
  const currentRule = rules(current).find((rule) => rule.gives === 'state:ignite');
  const legacyRule = rules(legacy).find((rule) => rule.gives === 'state:ignite');
  assert.ok(currentRule?.summary.includes('200 Base Fire Damage'));
  assert.ok(legacyRule?.summary.includes('100 Base Fire Damage'));
  assert.deepEqual(currentRule?.needs, ['target:in-presence']);
  assert.equal(
    rules(
      entity('Different Item Name', 'unique', [
        clause('radiant:near-miss', 'Enemies in your Presence have 100% chance to Ignite.'),
      ]),
    ).some((rule) => rule.gives === 'state:ignite'),
    false,
  );
});

test('Heat of the Forge grants the skill only under its ascendancy prerequisite', () => {
  const source = entity(
    'Different Passive Name',
    'passive',
    [clause('heat:grant', 'Grants Skill: Fire Spell on Hit.')],
    { ascendancy: 'Smith of Kitava' },
  );
  const mapped = rules(source).find((rule) => rule.gives === 'skill:fire-spell-on-hit');
  assert.deepEqual(mapped?.needs, ['ascendancy:smith-of-kitava']);
  assert.ok(mapped?.gaps?.some((gap) => gap.includes('does not establish that it is active')));
});

test('pinned catalog maps the real trigger chain from delivery to distinct trigger facts', () => {
  const read = (relative: string): unknown =>
    JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8'));
  const catalog = normalizeCatalog({
    catalog: { items: read('../../renderer/public/poe2/items/items.json') },
    skills: read('../../renderer/public/poe2/skills/data.json'),
    tree: read('../../renderer/public/poe2/tree/tree.json'),
    theory: read('../../renderer/public/poe2/theory/index.json'),
  });
  const index = buildIndex(catalog);
  const mapped = new Map<string, RuleSpec[]>();
  for (const source of catalog.entities) {
    const output: RuleSpec[] = [];
    triggerRules(source, (_sourceClause, spec) => output.push(spec));
    if (output.length) mapped.set(source.id, output);
  }
  const cyclone = catalog.entities.find((source) => source.name === 'Cyclone');
  const fireSpellOnHit = catalog.entities.find(
    (source) => source.name === 'Fire Spell on Hit' && source.kind === 'skill',
  );
  const fireball = catalog.entities.find((source) => source.name === 'Fireball');
  const eruption = catalog.entities.find(
    (source) => source.name === 'Volcanic Eruption' && source.kind === 'support',
  );
  const heat = catalog.entities.find((source) => source.name === 'Heat of the Forge');
  const radiant = catalog.entities.find(
    (source) => source.name === 'Radiant Grief' && source.variant === 'Current',
  );
  const tasalio = catalog.entities.find((source) => source.name === "Tasalio's Charge");
  assert.ok(cyclone && fireSpellOnHit && fireball && eruption && heat && radiant && tasalio);
  assert.ok(mapped.get(cyclone.id)?.some((rule) => rule.gives === 'hit:melee'));
  assert.ok(mapped.get(cyclone.id)?.some((rule) => rule.gives === 'hit:strike'));
  assert.ok(
    mapped.get(fireSpellOnHit.id)?.some((rule) => rule.gives === 'energy:fire-spell-on-hit'),
  );
  assert.ok(mapped.get(fireSpellOnHit.id)?.some((rule) => rule.gives === 'trigger:fire'));
  assert.ok(index.producers.get('trigger:fire')?.some((rule) => rule.entity === fireSpellOnHit.id));
  assert.ok(mapped.get(fireball.id)?.some((rule) => rule.gives === 'payload:fire'));
  assert.ok(mapped.get(eruption.id)?.some((rule) => rule.gives === 'trigger:eruption'));
  assert.ok(index.producers.get('trigger:eruption')?.some((rule) => rule.entity === eruption.id));
  const eruptionRule = mapped.get(eruption.id)?.find((rule) => rule.gives === 'trigger:eruption');
  assert.ok(eruptionRule?.costs?.some((cost) => cost.includes('400 ms')));
  assert.ok(eruptionRule?.costs?.some((cost) => cost.includes('1 stored use')));
  assert.deepEqual(eruptionRule?.needs, ['hit:attack', 'hit:strike', 'used:self', 'state:ignite']);
  assert.ok(
    mapped
      .get(eruption.id)
      ?.some((rule) => rule.gives === 'hit:triggered' && rule.needs?.includes('trigger:eruption')),
  );
  assert.ok(mapped.get(heat.id)?.some((rule) => rule.gives === 'skill:fire-spell-on-hit'));
  assert.ok(
    mapped
      .get(heat.id)
      ?.some((rule) => rule.gives === 'energy:fire-spell-on-hit:max' && rule.mapping === 'partial'),
  );
  assert.ok(mapped.get(heat.id)?.some((rule) => rule.summary.includes('10 per 0.1 seconds')));
  assert.ok(mapped.get(radiant.id)?.some((rule) => rule.gives === 'state:ignite'));
  assert.ok(
    index.producers
      .get('cost:triggered-spell:zero')
      ?.some((rule) => rule.entity === fireSpellOnHit.id),
  );
  assert.ok(
    index.producers.get('payload:triggered')?.some((rule) => rule.entity === fireSpellOnHit.id),
  );
  assert.ok(index.rules.some((rule) => rule.gives === 'energy:gain:from-triggered:prohibited'));
  assert.ok(
    index.byEntity
      .get(fireball.id)
      ?.some(
        (rule) => rule.gives === 'payload:fire:base-cast-time' && rule.summary.includes('1200 ms'),
      ),
  );
  assert.ok(
    mapped
      .get(radiant.id)
      ?.some(
        (rule) => rule.gives === 'state:ignite' && rule.summary.includes('200 Base Fire Damage'),
      ),
  );
  assert.ok(
    !mapped
      .get(radiant.id)
      ?.some(
        (rule) => rule.gives === 'state:ignite' && rule.summary.includes('100 Base Fire Damage'),
      ),
  );
  assert.ok(tasalio.tags?.includes('melee'));
  assert.ok(mapped.get(tasalio.id)?.some((rule) => rule.gives === 'hit:melee'));
  assert.ok(mapped.get(tasalio.id)?.some((rule) => rule.gives === 'hit:strike'));

  const tasalioState = replay(index, [tasalio.id, eruption.id, radiant.id], {
    seeds: [tasalio.id, eruption.id, radiant.id],
    facts: ['weapon:spear', 'target:in-presence'],
  });
  const eruptionRuleInState = tasalioState.rules.find((rule) => rule.gives === 'trigger:eruption');
  assert.ok(eruptionRuleInState);
  assert.equal(
    tasalioState.steps.get(eruptionRuleInState.id)?.missing.includes('hit:melee'),
    false,
  );

  const selected = [cyclone, heat, fireSpellOnHit, fireball].map((source) => source.id);
  const state = replay(index, selected, {
    seeds: selected,
    className: 'Warrior',
    points: 20,
    facts: ['weapon:two-hand-sword', 'ascendancy:smith-of-kitava', 'socket:fire-spell-on-hit'],
  });
  const trigger = state.rules.find((rule) => rule.gives === 'trigger:fire');
  assert.ok(trigger);
  const proof = trace(state, trigger);
  assert.ok(
    proof.some((step) => step.rule.gives === 'hit:attack' && step.rule.entity === cyclone.id),
  );
  assert.ok(
    proof.some(
      (step) =>
        step.rule.gives === 'energy:fire-spell-on-hit' && step.rule.entity === fireSpellOnHit.id,
    ),
  );
  assert.ok(
    proof.some(
      (step) => step.rule.gives === 'energy:fire-spell-on-hit:max' && step.rule.entity === heat.id,
    ),
  );
  assert.ok(
    proof.some(
      (step) =>
        step.rule.gives === 'payload:fire:base-cast-time' && step.rule.entity === fireball.id,
    ),
  );
  assert.equal(state.steps.get(trigger.id)?.state, 'conditional');
  assert.ok(
    state.steps.get(trigger.id)?.missing.length === 0,
    'the chain reaches the trigger, with threshold filling represented as an explicitly conditional rule',
  );
  const energyGain = proof.find((step) => step.rule.gives === 'energy:fire-spell-on-hit');
  assert.ok(energyGain?.missing.includes('enemy:power'));
  assert.ok(energyGain?.missing.includes('hit:ailment-threshold-contribution'));

  const report = discover(index, {
    seeds: [cyclone.id],
    locked: [heat.id, fireSpellOnHit.id, fireball.id],
    facts: ['weapon:two-hand-sword', 'ascendancy:smith-of-kitava', 'socket:fire-spell-on-hit'],
    goal: 'trigger:fire',
    mode: 'trigger',
    className: 'Warrior',
    points: 20,
    limit: 3,
  });
  assert.equal(report.results.length, 1);
  assert.equal(report.results[0]?.conflicts.length, 0);
  assert.equal(report.results[0]?.redundant?.length ?? 0, 0);
  assert.ok(
    report.results[0]?.steps.some(
      (step) =>
        step.rule.gives === 'energy:fire-spell-on-hit:filled' && step.state === 'conditional',
    ),
  );
  assert.ok(
    report.results[0]?.steps.some(
      (step) => step.rule.gives === 'trigger:fire' && step.state === 'conditional',
    ),
  );
});

test('maximum Energy requires exact base time and the whole socketed spell formula', () => {
  const line = 'Has 10 maximum Energy per 0.1 seconds of base cast time of Socketed [Spell|Spells]';
  assert.equal(fireSpellMaximumEnergy(line, 1200), 120);
  assert.equal(fireSpellMaximumEnergy(line, 750), 75);
  for (const time of [undefined, 0, -200, NaN, Infinity, 1.2, 743])
    assert.equal(fireSpellMaximumEnergy(line, time), undefined);
  for (const other of [
    undefined,
    line.replace('base', 'modified'),
    line.replace('10', '15'),
    line + ' while moving',
  ])
    assert.equal(fireSpellMaximumEnergy(other, 1200), undefined);
});
