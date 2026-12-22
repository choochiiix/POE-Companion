import test from 'node:test';
import assert from 'node:assert/strict';
import { componentFixture } from './poe2-component-fixture.ts';
import { normalizeComponent } from '../poe2/components/source.ts';
import { evaluateComponent, matchComponent } from '../poe2/components/registry.ts';
import { nonCalculationReason } from '../poe2/components/restrictions.ts';
import { amount, count, equation, evaluateEquation } from '../poe2/components/rule.ts';

type Line = { text: string; sourceIds: string[]; valuesById: Record<string, number> };
type SetData = {
  id: string;
  staticLines: Line[];
  qualityLines: Line[];
  alternateQualityLines: Line[];
  levels: {
    level: number;
    statLines: Line[];
    valuesById: Record<string, number>;
    cooldownMs?: number;
  }[];
};
type Gem = {
  id: string;
  name: string;
  tags: string[];
  grantIds: string[];
  selectable: boolean;
  skillDefinitions: { id: string; types: string[]; statSets: SetData[] }[];
};

const snipe = componentFixture(
  'SnipePlayer',
  'active_skill_damage_+%_final|perfect_timing_window_ms_+%',
);
const sacrifice = componentFixture(
  'SelfSacrificePlayer',
  'self_sacrifice_recover_%_of_sacrificed_life_as_energy_shield',
  1,
  13,
);

test('mutated tags, grant, type, repeated definitions or sets, and ambiguous levels fail closed', () => {
  const { gem, selection } = snipe;
  const mutations: ((g: Gem, s: SetData) => void)[] = [
    (g) => {
      g.selectable = false;
    },
    (g) => {
      g.tags.push('Another tag');
    },
    (g) => {
      g.grantIds.push(g.grantIds[0]!);
    },
    (g) => {
      g.skillDefinitions[0]!.types = ['Spell'];
    },
    (g) => {
      g.skillDefinitions.push(g.skillDefinitions[0]!);
    },
    (g, s) => {
      g.skillDefinitions[0]!.statSets.push(s);
    },
    (_, s) => {
      s.id = 'OtherPart';
    },
    (_, s) => {
      s.levels.push(s.levels[0]!);
    },
    (_, s) => {
      s.levels.shift();
    },
    (_, s) => {
      s.levels[0]!.cooldownMs = 12345;
    },
    (_, s) => {
      s.levels[0]!.valuesById.unknown = 12345;
    },
    (_, s) => {
      s.staticLines.reverse();
    },
    (_, s) => {
      s.staticLines[0]!.text += ' while moving';
    },
    (_, s) => {
      s.alternateQualityLines[0]!.sourceIds.reverse();
    },
    (_, s) => {
      s.alternateQualityLines.push(s.alternateQualityLines[0]!);
    },
    (_, s) => {
      s.qualityLines[0]!.valuesById = {};
    },
    (_, s) => {
      s.alternateQualityLines[0]!.valuesById['active_skill_damage_+%_final'] = 0;
    },
    (_, s) => {
      s.staticLines[0]!.sourceIds = Array(1);
    },
  ];
  for (const change of mutations) {
    const copy = structuredClone(gem) as Gem;
    const set = copy.skillDefinitions[0]!.statSets.find((s) => s.id === selection.setId)!;
    change(copy, set);
    assert.equal(normalizeComponent(copy, selection), undefined, String(change));
  }
  for (const changed of [
    { gemId: 'Snipe' },
    { setId: 'Snipe' },
    { definitionId: 'Snipe' },
    { level: 1.5 },
    { level: 99 },
    { quality: NaN },
    { quality: 1.5 },
    { quality: -1 },
    { quality: 1000 },
  ]) {
    assert.equal(normalizeComponent(gem, { ...selection, ...changed }), undefined);
  }
  const unrelated = { ...gem, id: 'other', name: 'Snipe' };
  assert.equal(normalizeComponent(unrelated, { ...selection, gemId: 'other' }), undefined);
});

test('quality sections are independent and a changed level selects its own columns', () => {
  const { source, selection, gem } = sacrifice;
  assert.deepEqual(source.raw, [1500]);
  assert.deepEqual(source.values, [19]);
  assert.equal(source.base[source.ids[0]!], 300);
  const next = normalizeComponent(gem, { ...selection, level: 30, quality: 0 });
  const term = next?.sources.find((s) => s.section === 'quality');
  assert.deepEqual(term?.values, [0]);
  assert.equal(term?.base[source.ids[0]!], 445);
  const noAdvanced = normalizeComponent(snipe.gem, { ...snipe.selection, additional: false });
  assert.ok(noAdvanced);
  assert.ok(noAdvanced.sources.some((s) => s.section === 'quality'));
  assert.equal(
    noAdvanced.sources.some((s) => s.section === 'alternate-quality'),
    false,
  );
  assert.deepEqual(snipe.source.values, [20, 20]);
  const corrupted = structuredClone(gem) as Gem;
  corrupted.skillDefinitions[0]!.statSets[0]!.levels[0]!.statLines[0]!.valuesById = {
    [source.ids[0]!]: 999,
  };
  assert.equal(normalizeComponent(corrupted, selection), undefined);
});

test('a rule needs the full tuple, valid parameters and an explicit positive condition', () => {
  const { source } = sacrifice;
  assert.equal(matchComponent({ ...source, raw: Array(1) }), undefined);
  assert.equal(matchComponent({ ...source, values: [NaN] }), undefined);
  assert.equal(matchComponent({ ...source, ids: ['not_an_effect'] }), undefined);
  assert.equal(
    matchComponent({
      ...source,
      ids: [...source.ids, ...source.ids],
      values: [19, 19],
      raw: [1500, 1500],
    }),
    undefined,
  );
  const formula = matchComponent(source);
  assert.ok(formula);
  assert.deepEqual(evaluateComponent(formula, undefined, [100]), { state: 'unconfirmed' });
  assert.deepEqual(evaluateComponent(formula, false, [100]), { state: 'inactive' });
  for (const values of [
    [],
    [NaN],
    [-1],
    Array(1),
    [Infinity],
    [Number.MAX_SAFE_INTEGER],
    [100, 0],
  ]) {
    assert.deepEqual(evaluateComponent(formula, true, values), { state: 'invalid' });
  }
  assert.deepEqual(evaluateComponent(formula, true, [100]), {
    state: 'calculated',
    values: [319, 319, 79.75],
  });
});

test('the input contract and all returned fields are checked even for sparse arrays', () => {
  for (const values of [[], Array(1), [NaN], [Infinity], [Number.MAX_SAFE_INTEGER + 1], [1, 2]]) {
    const rule = equation('test', 'test', 'test', [amount('amount')], ['total'], () => values);
    assert.equal(evaluateEquation(rule, [1]), undefined);
  }
  const rule = equation('test', 'test', 'test', [count('n', 1, 2)], ['n'], (n) => [n]);
  assert.equal(evaluateEquation(rule, [1.5]), undefined);
  assert.deepEqual(evaluateEquation(rule, [2]), [2]);
  assert.equal(evaluateEquation(rule, [3]), undefined);
});

test('display-only evidence cannot suppress a mechanical flag with a similar name', () => {
  const { source } = componentFixture('TameBeastPlayer', 'skill_can_see_monster_categories');
  assert.match(nonCalculationReason(source)!, /reveals monster categories/);
  assert.equal(nonCalculationReason({ ...source, setId: 'AnotherPlayer' }), undefined);
  assert.equal(nonCalculationReason({ ...source, raw: [0] }), undefined);
  const flag = componentFixture(
    'FreezingMarkPlayer',
    'active_skill_show_freeze_range_from_freezing_mark',
  );
  assert.equal(nonCalculationReason(flag.source), undefined);
  assert.equal(matchComponent(flag.source)?.equation.operation, 'mark-primed');
});
