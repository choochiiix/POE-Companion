import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeCatalog } from '../poe2/discovery/catalog.ts';
import { buildIndex } from '../poe2/discovery/index.ts';
import { chargeRules } from '../poe2/discovery/charges.ts';
import { defenceRules } from '../poe2/discovery/defence.ts';
import { masteryRules } from '../poe2/discovery/mastery.ts';
import type { Catalog, Clause, Entity, RuleSpec, Sources } from '../poe2/discovery/types.ts';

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
  revision: 'fixture',
  clauses: lines.map((line, index) => clause(line, `fixture:${index}`)),
});
const map = (source: Entity): RuleSpec[] => {
  const rules: RuleSpec[] = [];
  chargeRules(source, (_clause, rule) => rules.push(rule));
  return rules;
};

const read = (file: string) =>
  JSON.parse(readFileSync(new URL(`../../renderer/public/poe2/${file}`, import.meta.url), 'utf8'));
const sources: Sources = {
  catalog: read('items/items.json'),
  skills: read('skills/data.json'),
  tree: read('tree/tree.json'),
  theory: read('theory/index.json'),
  augments: read('augments/index.json'),
  character: read('character/classes.json'),
};
let catalog: Catalog | undefined;
let index: ReturnType<typeof buildIndex> | undefined;
function fullIndex() {
  catalog ??= normalizeCatalog(sources);
  index ??= buildIndex(catalog, [chargeRules]);
  return index;
}
function realRules(rawId: string) {
  const entity = fullIndex().entities.find((candidate) => candidate.rawId === rawId);
  assert.ok(entity, `pinned catalog has ${rawId}`);
  return fullIndex().byEntity.get(entity.id) ?? [];
}

test('Combat Frenzy produces a scoped Frenzy charge behind alternate ailment events and its cooldown', () => {
  const rules = realRules('Metadata/Items/Gem/SkillGemCombatFrenzy');
  const producer = rules.find(
    (rule) => rule.gives === 'charge:frenzy:available' && rule.scope?.window === 'cooldown:8s',
  );
  assert.ok(producer);
  assert.deepEqual(producer.any, ['event:freeze', 'event:electrocute', 'event:pin']);
  assert.ok(producer.gaps?.some((gap) => gap.includes('once every 8 seconds')));
});

test('Barrage charge use connects to charge-scaled repeat, using resource facts only', () => {
  const rules = realRules('Metadata/Items/Gems/SkillGemBarrage');
  const consume = rules.find((rule) => rule.gives === 'charge:frenzy:spent');
  const repeat = rules.find((rule) => rule.gives === 'delivery:repeat:attack');
  assert.deepEqual(consume?.needs, ['charge:frenzy:available']);
  assert.deepEqual(repeat?.needs, ['charge:frenzy:spent']);
  assert.match(repeat?.summary ?? '', /Repeat \+2 times.*\+1 time per Frenzy Charge consumed/i);
});

test('Power-charge generation and consumption connect across independent Profane Ritual and Charged Staff records', () => {
  const generator = realRules('Metadata/Items/Gem/SkillGemProfaneRitual').find(
    (rule) => rule.gives === 'charge:power:available',
  );
  const consumer = realRules('Metadata/Items/Gems/SkillGemChargedStaff').find(
    (rule) => rule.gives === 'charge:power:spent',
  );
  const benefit = realRules('Metadata/Items/Gems/SkillGemChargedStaff').find(
    (rule) => rule.gives === 'charge:benefit:power:buff-duration-is-6-seconds:per-consumed',
  );
  assert.ok(generator?.needs?.includes('event:corpse-consumed'));
  assert.deepEqual(consumer?.needs, ['charge:power:available']);
  assert.deepEqual(benefit?.needs, ['charge:power:spent']);
});

test('kill-based Frenzy grants preserve enemy rarity amounts as separate trigger branches', () => {
  const rules = realRules('Metadata/Items/Gem/SkillGemCullTheWeak');
  const rare = rules.find(
    (rule) => rule.gives === 'charge:frenzy:available' && rule.needs?.includes('enemy:rarity:rare'),
  );
  const unique = rules.find(
    (rule) =>
      rule.gives === 'charge:frenzy:available' && rule.needs?.includes('enemy:rarity:unique'),
  );
  assert.ok(rare?.needs?.includes('event:kill'));
  assert.ok(unique?.needs?.includes('event:kill'));
  assert.match(rare?.summary ?? '', /Rare monsters grant 2 Frenzy Charges/i);
  assert.match(unique?.summary ?? '', /Unique monsters grant 3 Frenzy Charges/i);
});

test('a Power Charge source on Cull retains its chance and trigger context', () => {
  const rules = realRules('Metadata/Items/Gems/SkillGemPowerSiphon');
  const source = rules.find(
    (rule) => rule.gives === 'charge:power:available' && rule.needs?.includes('event:cull'),
  );
  assert.ok(source);
  assert.equal(source.mapping, 'partial');
  assert.ok(source.gaps?.some((gap) => gap.includes('does not guarantee a charge')));
});

test('an Endurance Charge producer connects to a conditional cooldown-bypass consumer', () => {
  const producer = realRules('Metadata/Items/SoulCores/EmergentProtection').find(
    (rule) => rule.gives === 'charge:endurance:available',
  );
  const consumer = realRules('Metadata/Items/Gem/SkillGemFortifyingCry').find(
    (rule) => rule.gives === 'charge:endurance:spent',
  );
  assert.ok(producer?.needs?.includes('condition:low-life'));
  assert.equal(producer?.scope?.window, 'cooldown:2s');
  assert.ok(consumer?.needs?.includes('charge:endurance:available'));
  assert.equal(consumer?.scope?.event, 'cooldown-bypass');
  assert.ok(
    consumer?.gaps?.some((gap) => gap.includes('conditional on choosing a cooldown bypass')),
  );
});

test('Endurance, Frenzy and Power charge benefits require a held charge', () => {
  const rules = realRules('Metadata/Items/Gem/SkillGemChargeInfusion');
  assert.ok(
    rules.some(
      (rule) =>
        rule.gives === 'charge:benefit:endurance:15-more-armour-evasion-and-energy-shield' &&
        rule.needs?.includes('charge:endurance:available'),
    ),
  );
  assert.ok(
    rules.some(
      (rule) =>
        rule.gives === 'charge:benefit:power:20-increased-critical-hit-chance' &&
        rule.needs?.includes('charge:power:available'),
    ),
  );
  assert.ok(
    rules.some(
      (rule) =>
        rule.gives === 'charge:benefit:frenzy:15-increased-skill-speed' &&
        rule.needs?.includes('charge:frenzy:available'),
    ),
  );
});

test('a charge restriction blocks new gains while keeping independent existing-charge consumption visible', () => {
  const rules = realRules('Metadata/Items/Gem/SkillGemAscendancyHollowForm');
  const blocked = rules.find((rule) => rule.gives === 'charge:power:gain-blocked');
  const consume = rules.find((rule) => rule.gives === 'charge:power:spent');
  assert.ok(blocked?.forbids?.includes('charge:power:gained'));
  assert.ok(
    blocked?.gaps?.some((gap) =>
      gap.includes('does not establish that existing charges are consumed'),
    ),
  );
  assert.deepEqual(consume?.needs, ['charge:power:available']);
});

test('real chance, conditional-gain and charge-cap records remain probabilistic and trigger-scoped', () => {
  const bonus = realRules('AssassinCoinAvidiy1').find(
    (rule) => rule.gives === 'charge:frenzy:bonus-on-gain',
  );
  const defensive = realRules('AssassinCoinDefensiveStyles1').find(
    (rule) => rule.gives === 'charge:frenzy:available',
  );
  const max = realRules('Metadata/Items/SoulCores/IdolSpecial4').find(
    (rule) => rule.gives === 'charge:endurance:maximum',
  );
  assert.ok(bonus?.needs?.includes('charge:frenzy:gained'));
  assert.equal(bonus?.mapping, 'partial');
  assert.ok(defensive?.needs?.includes('event:deflect'));
  assert.ok(defensive?.needs?.includes('condition:not-deflected-recently'));
  assert.ok(max);
});

test('wrong actor, wrong charge identity and vague charge wording are not promoted to player rules', () => {
  const monster = map(entity('Monster modifier', 'affix', ['Monsters gain a Power Charge on Hit']));
  const vague = map(entity('Unclear line', 'unique', ['Charges improve your power']));
  const redirect = map(
    entity('Charge redirect', 'augment', [
      'If you would gain an Endurance Charge, Allies in your Presence gain that Charge instead',
    ]),
  );
  assert.equal(monster.length, 0);
  assert.equal(vague.length, 0);
  assert.ok(redirect.some((rule) => rule.gives === 'charge:endurance:redirected-to-allies'));
  assert.ok(!redirect.some((rule) => rule.gives === 'charge:endurance:available'));
});

test('threshold, duration, additional generation and cooldown wording are preserved', () => {
  const rules = map(
    entity('Charge rules', 'augment', [
      '+1 to Maximum Endurance Charges',
      '15% chance when you gain a Power Charge to gain an additional Power Charge',
      'Requires 3 Endurance Charges to use this Skill',
      '25% increased Endurance, Frenzy and Power Charge Duration',
      'Gain an Endurance Charge on reaching Low Life, only once every 2 seconds',
    ]),
  );
  assert.ok(rules.some((rule) => rule.gives === 'charge:endurance:maximum'));
  assert.ok(
    rules.some(
      (rule) =>
        rule.gives === 'charge:power:bonus-on-gain' && rule.needs?.includes('charge:power:gained'),
    ),
  );
  assert.ok(
    rules.some(
      (rule) => rule.threshold?.key === 'charge:endurance:available' && rule.threshold.min === 3,
    ),
  );
  assert.ok(rules.filter((rule) => rule.gives.endsWith(':duration')).length >= 3);
  assert.ok(
    rules.some(
      (rule) => rule.gives === 'charge:endurance:available' && rule.scope?.window === 'cooldown:2s',
    ),
  );
});

test('the full pinned catalog builds a charge-only index with generation and consumption bridges', () => {
  const result = fullIndex();
  assert.ok(result.entities.length > 1000);
  assert.ok(result.rules.length > 100);
  assert.ok(result.producers.get('charge:frenzy:available')?.length);
  assert.ok(result.consumers.get('charge:frenzy:available')?.length);
  assert.ok(result.producers.get('charge:power:available')?.length);
  assert.ok(result.consumers.get('charge:power:available')?.length);
  assert.ok(result.producers.get('charge:endurance:maximum')?.length);
  assert.equal(result.issues.length, 0);
});

test('charge facts stay isolated from defence and mastery rule families in a combined index', () => {
  const source = catalog ?? normalizeCatalog(sources);
  const chargeOnly = fullIndex();
  const combined = buildIndex(source, [chargeRules, defenceRules, masteryRules]);
  const isChargeRule = (rule: { gives: string }) => rule.gives.startsWith('charge:');
  assert.equal(
    combined.rules.filter(isChargeRule).length,
    chargeOnly.rules.filter(isChargeRule).length,
  );
});
