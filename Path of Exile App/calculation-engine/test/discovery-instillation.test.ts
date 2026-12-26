import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  emotionInstillRecipes,
  normalizeInstillationBindings,
  instillationRulesForTree,
} from '../poe2/discovery/instillation.ts';
import type { Clause, Entity, RuleSpec } from '../poe2/discovery/types.ts';

const tree = JSON.parse(
  readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'),
) as { nodes: Record<string, Record<string, any>> };
const sourceNodes = Object.values(tree.nodes);

function entityFor(node: Record<string, any>): Entity {
  const rawId = String(node.id);
  const clauses: Clause[] = (node.stats ?? []).map((line: string, index: number) => ({
    id: `${rawId}:${index}`,
    text: line.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1'),
    original: line,
    refs: [rawId],
    stats: {},
    statIds: [],
  }));
  return {
    id: `passive:${rawId}`,
    rawId,
    kind: 'passive',
    name: node.name,
    artifact: 'tree/tree.json',
    revision: 'fixture',
    clauses,
  };
}

function collect(
  entity: Entity,
  mapper: (entity: Entity, emit: (clause: Clause, spec: RuleSpec) => void) => void,
) {
  const rules: Array<{ clause: Clause; spec: RuleSpec }> = [];
  mapper(entity, (clause, spec) => rules.push({ clause, spec }));
  return rules;
}

test('joins exact recipe ID through public tree sourceId to one exact passive clause', () => {
  const recipe = emotionInstillRecipes.find((row) => row.id === 'accuracy16');
  const node = sourceNodes.find((row) => row.sourceId === 'accuracy16');
  assert.ok(recipe && node);
  assert.equal(node.name, recipe.name);
  const entity = entityFor(node);
  const joined = normalizeInstillationBindings([recipe], [node], [entity]);
  assert.deepEqual(joined.issues, []);
  assert.ok(
    joined.bindings.some(
      (binding) => binding.entityId === entity.id && binding.sourceNodeId === recipe.id,
    ),
  );
  const { mapper } = instillationRulesForTree([recipe], [node], [entity]);
  const rules = collect(entity, mapper);
  const recipeRule = rules.find((row) => row.spec.gives === `instill:recipe:${recipe.id}`);
  const effectRule = rules.find((row) =>
    row.spec.gives.startsWith(`passive:instilled-effect:${recipe.id}:`),
  );
  assert.ok(recipeRule && effectRule);
  assert.deepEqual(recipeRule.spec.needs, ['item:amulet']);
  assert.equal(
    recipeRule.spec.costs?.[0],
    `Consume three Liquid Emotions in this exact sequence: ${recipe.emotions.join(' → ')}.`,
  );
  assert.ok(effectRule.spec.needs?.includes(`item:instilled-notable:${recipe.id}`));
  assert.ok(!effectRule.spec.needs?.some((fact) => fact.includes('allocated')));
  assert.ok(effectRule.clause.refs.includes(`distillation-recipes.generated.ts#${recipe.id}`));
});

test('rejects name, source ID, and passive clause mismatches', () => {
  const recipe = emotionInstillRecipes.find((row) => row.id === 'accuracy16');
  const node = sourceNodes.find((row) => row.sourceId === 'accuracy16');
  assert.ok(recipe && node);
  const entity = entityFor(node);
  assert.equal(
    normalizeInstillationBindings([recipe], [{ ...node, name: 'Other Passive' }], [entity]).bindings
      .length,
    0,
  );
  assert.equal(
    normalizeInstillationBindings([recipe], [{ ...node, sourceId: 'wrong-id' }], [entity]).bindings
      .length,
    0,
  );
  const altered = {
    ...entity,
    clauses: [{ ...entity.clauses[0]!, text: 'A different passive effect' }],
  };
  assert.equal(normalizeInstillationBindings([recipe], [node], [altered]).bindings.length, 0);
});

test('keeps source recipe order and does not imply path savings or workshop handoff', () => {
  const recipe = emotionInstillRecipes.find((row) => row.id === 'accuracy17');
  assert.ok(recipe);
  assert.equal(recipe.emotions.length, 3);
  assert.notDeepEqual(
    recipe.emotions,
    [...recipe.emotions].sort(),
    'recipe positions are preserved as authored',
  );
  const node = sourceNodes.find((row) => row.sourceId === recipe.id);
  assert.ok(node);
  const { mapper } = instillationRulesForTree([recipe], [node], [entityFor(node)]);
  const rules = collect(entityFor(node), mapper);
  assert.ok(
    rules.every((row) =>
      row.spec.gaps?.some((gap) => /path|allocation|handoff|emotions are owned/i.test(gap)),
    ),
  );
});

test('fails closed for ambiguous sourceId or duplicate recipe IDs', () => {
  const recipe = emotionInstillRecipes.find((row) => row.id === 'accuracy16');
  const node = sourceNodes.find((row) => row.sourceId === 'accuracy16');
  assert.ok(recipe && node);
  const joined = normalizeInstillationBindings([recipe, recipe], [node, node], [entityFor(node)]);
  assert.equal(joined.bindings.length, 0);
  assert.ok(
    joined.issues.some((issue) => issue.includes('expected one public tree sourceId match')),
  );
  assert.ok(joined.issues.some((issue) => issue.includes('Duplicate emotion recipe ID')));
});

test('joins the full generated recipe set to current source IDs and stat clauses', () => {
  const sourceIds = new Set(emotionInstillRecipes.map((row) => row.id));
  const nodes = sourceNodes.filter((node) => sourceIds.has(node.sourceId));
  const entities = nodes.map(entityFor);
  const joined = normalizeInstillationBindings(emotionInstillRecipes, nodes, entities);
  assert.deepEqual(joined.issues, []);
  assert.equal(
    new Set(joined.bindings.map((binding) => binding.sourceNodeId)).size,
    emotionInstillRecipes.length,
  );
});
