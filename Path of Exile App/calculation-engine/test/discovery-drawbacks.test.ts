import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Clause, Entity, RuleSpec, Sources } from '../poe2/discovery/types.ts';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { buildIndex } from '../poe2/discovery/index.ts';
import { drawbackRules } from '../poe2/discovery/drawbacks.ts';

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
  drawbackRules(input, (_clause, spec) => rules.push(spec));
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

test('Fireflower requires the player-caused ignite event and leaves damage delivery unclassified', () => {
  const rules = mapped('unique:154');
  const fire = rules.find((rule) => rule.gives === 'self:fire');
  assert.ok(fire);
  assert.deepEqual(fire.needs, ['event:you-ignite']);
  assert.equal(fire.scope?.actor, 'player');
  assert.equal(fire.scope?.owner, 'player');
  assert.equal(fire.scope?.event, 'you-ignite');
  assert.ok(
    fire.gaps?.some((gap) => gap.includes('does not classify it as a hit or damage over time')),
  );
  assert.ok(!fire.needs?.includes('state:ignite'));
  const variableAmount = map(
    entity('Explicit ignite cost', 'unique', [
      'Take (90-110) Fire Damage when you Ignite an Enemy',
    ]),
  ).find((rule) => rule.gives === 'self:fire');
  assert.ok(variableAmount);
  assert.ok(
    !map(
      entity('Invalid ranges', 'unique', [
        'Take (110-90) Fire Damage when you Ignite an Enemy',
        'Take 0 Fire Damage when you Ignite an Enemy',
      ]),
    ).some((rule) => rule.gives === 'self:fire'),
  );
  assert.ok(
    !map(
      entity('Support scope', 'support', ['Take 100 Fire Damage when you Ignite an Enemy']),
    ).some((rule) => rule.gives === 'self:fire'),
  );
});

test('Hiltless physical self-damage requires a direct player-used attack context', () => {
  const rules = mapped('unique:456');
  const physical = rules.find((rule) => rule.gives === 'self:physical');
  assert.ok(physical);
  assert.deepEqual(physical.needs, ['used:attack']);
  assert.equal(physical.scope?.event, 'attack-use');
  assert.ok(
    physical.gaps?.some((gap) => gap.includes('does not classify it as a hit or damage over time')),
  );
  const wrongScope = map(
    entity('Proxy attack', 'unique', [
      'Your Minion takes Physical Damage equal to 8% of your maximum Life when it uses an Attack',
    ]),
  );
  assert.deepEqual(wrongScope, []);
  assert.ok(
    !map(
      entity('Support attack', 'support', [
        'Take Physical Damage equal to 8% of your maximum Life when you use an Attack',
      ]),
    ).some((rule) => rule.gives === 'self:physical'),
  );
});

test('Nebuloch recurring Chaos damage is a damage-over-time fact gated by a held Endurance Charge', () => {
  const rules = mapped('unique:330');
  const drain = rules.find((rule) => rule.gives === 'self:chaos-over-time');
  assert.ok(drain);
  assert.deepEqual(drain.needs, ['charge:endurance:available']);
  assert.deepEqual(drain.threshold, { key: 'charge:endurance:available', min: 1 });
  assert.equal(drain.scope?.damage, 'chaos');
  assert.equal(drain.scope?.event, 'ongoing');
  assert.ok(!drain.needs?.includes('damage:hit'));
  assert.ok(drain.gaps?.some((gap) => gap.includes('current Endurance Charge count')));
  realCatalog ??= normalizeCatalog(realSources);
  const index = buildIndex(realCatalog);
  const realChargeProducer = index.producers
    .get('charge:endurance:available')
    ?.some(
      (rule) => index.byId.get(rule.entity)?.rawId === 'Metadata/Items/Gems/SkillGemBoneshatter',
    );
  assert.equal(
    realChargeProducer,
    true,
    'the required held-charge fact has a real source producer',
  );
  const nearMiss = map(
    entity('Wrong charge and type', 'unique', [
      'Take 100 Chaos damage per second per Power Charge',
      'Take 100 Fire damage per second per Endurance Charge',
      'Take 100 Chaos damage each second per Endurance Charge',
    ]),
  );
  assert.deepEqual(nearMiss, []);
});

test('real Life, Mana and Energy Shield drains remain resource losses, with ongoing and kill triggers', () => {
  const gnashing = mapped('unique:361').find((rule) => rule.gives === 'loss:life');
  const arvil = mapped('unique:125');
  const soulTether = mapped('unique:185').find((rule) => rule.gives === 'loss:energy-shield');
  const necromantic = mapped('26085').find((rule) => rule.gives === 'loss:mana');
  assert.equal(gnashing?.scope?.event, 'ongoing');
  assert.equal(gnashing?.scope?.window, 'per-second');
  assert.ok(arvil.some((rule) => rule.gives === 'loss:life' && rule.needs?.includes('event:kill')));
  assert.ok(arvil.some((rule) => rule.gives === 'loss:mana' && rule.needs?.includes('event:kill')));
  assert.equal(soulTether?.scope?.window, 'per-second');
  assert.equal(necromantic?.scope?.window, 'per-second');
  assert.ok(![gnashing, soulTether, necromantic].some((rule) => rule?.gives.startsWith('self:')));
});

test('conditional drains preserve their condition and use-triggered resource losses do not become damage', () => {
  const conditional = mapped('unique:282').find((rule) => rule.gives === 'loss:life');
  const sprinting = mapped('Metadata/Items/SoulCores/ThesisOfBlood').find(
    (rule) => rule.gives === 'loss:life',
  );
  const crown = mapped('unique:55').find((rule) => rule.gives === 'loss:life');
  const cursecarver = mapped('unique:328').find((rule) => rule.gives === 'loss:life');
  const eventHorizon = mapped('52191');
  assert.ok(conditional?.needs?.includes('condition:have-a-soul'));
  assert.equal(conditional?.scope?.local, true);
  assert.ok(sprinting?.needs?.includes('condition:sprinting'));
  assert.ok(crown?.needs?.includes('event:skill-use'));
  assert.ok(cursecarver?.needs?.includes('event:kill'));
  assert.ok(
    eventHorizon.some(
      (rule) => rule.gives === 'loss:life' && rule.needs?.includes('event:chaos-skill-use'),
    ),
  );
  assert.ok(
    eventHorizon.some(
      (rule) =>
        rule.gives === 'loss:energy-shield' && rule.needs?.includes('event:chaos-skill-use'),
    ),
  );
  const mixed = map(
    entity('Contradictory wording', 'unique', [
      'Sacrifice 10% of maximum Life to gain that much Guard when you Dodge Roll',
      'Spend 10 Mana when you use a Skill',
      'Enemy loses 5% of maximum Life per second',
      'Lose 5% of maximum Life per second while Sprinting and restore 10% of maximum Mana',
      'Lose 5% of maximum Mana per second if enemies have a Soul',
      'Lose 5% of maximum Life per second while you have a Soul or a Minion',
      'Lose (6-2)% of maximum Life per second while Sprinting',
      'Take Physical Damage when you use an Attack',
      'Take Fire Damage if an Enemy is Ignited',
      'Take 100 Fire Damage if an Enemy is Ignited',
    ]),
  );
  assert.deepEqual(mixed, []);
});
