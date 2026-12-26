import {
  emotionCurrencies,
  emotionInstillRecipes,
  findInstillRecipe,
} from '../../../crafting-engine/poe2/distillation.ts';
import type {
  Clause,
  Entity,
  InstillationAccess,
  InstillationPath,
  Mapper,
  Rule,
} from './types.ts';

export type InstillRecipe = {
  readonly id: string;
  readonly name: string;
  readonly emotions: readonly string[];
};
export type InstillTreeNode = { id?: unknown; sourceId?: unknown; name?: unknown; stats?: unknown };
export type InstillationBinding = {
  entityId: string;
  clauseId: string;
  sourceNodeId: string;
  recipe: InstillRecipe;
  firstClause: boolean;
};
export type InstillationJoin = { bindings: InstillationBinding[]; issues: string[] };

export { emotionInstillRecipes };

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const demark = (value: string): string =>
  value
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .trim();
const validRecipe = (recipe: InstillRecipe): boolean =>
  !!text(recipe.id) &&
  !!text(recipe.name) &&
  Array.isArray(recipe.emotions) &&
  recipe.emotions.length === 3 &&
  recipe.emotions.every((value) => !!text(value));

/** Join generated recipe IDs to public tree sourceIds and exact normalized passive clauses. */
export function normalizeInstillationBindings(
  recipes: readonly InstillRecipe[],
  treeNodes: readonly InstillTreeNode[],
  entities: readonly Entity[],
): InstillationJoin {
  const bindings: InstillationBinding[] = [];
  const issues: string[] = [];
  const recipeIds = new Set<string>();
  const passives = new Map<string, Entity[]>();
  for (const e of entities)
    if (e.kind === 'passive') passives.set(e.id, [...(passives.get(e.id) ?? []), e]);
  const nodeBySourceId = new Map<string, InstillTreeNode[]>();
  for (const node of treeNodes) {
    const sourceId = text(node.sourceId);
    if (sourceId) nodeBySourceId.set(sourceId, [...(nodeBySourceId.get(sourceId) ?? []), node]);
  }
  for (const recipe of recipes) {
    if (!validRecipe(recipe)) {
      issues.push('Malformed emotion recipe was skipped.');
      continue;
    }
    if (recipeIds.has(recipe.id)) {
      issues.push(`Duplicate emotion recipe ID skipped: ${recipe.id}`);
      continue;
    }
    recipeIds.add(recipe.id);
    const nodes = nodeBySourceId.get(recipe.id) ?? [];
    if (nodes.length !== 1) {
      issues.push(`${recipe.id}: expected one public tree sourceId match, found ${nodes.length}.`);
      continue;
    }
    const node = nodes[0]!;
    const nodeId = text(node.id);
    if (!nodeId || text(node.name) !== text(recipe.name)) {
      issues.push(`${recipe.id}: public tree node identity or name mismatch.`);
      continue;
    }
    const matches = (passives.get('passive:' + nodeId) ?? []).filter(
      (entity) => entity.rawId === nodeId && text(entity.name) === text(recipe.name),
    );
    if (matches.length !== 1) {
      issues.push(
        `${recipe.id}: expected one normalized base passive ${nodeId}, found ${matches.length}.`,
      );
      continue;
    }
    const entity = matches[0]!;
    const sourceStats = array(node.stats).map(text).filter(Boolean).map(demark);
    const clauseMatches = entity.clauses.filter(
      (clause) => clause.refs.includes(nodeId) && sourceStats.includes(demark(clause.text)),
    );
    if (!clauseMatches.length) {
      issues.push(`${recipe.id}: no normalized passive clause matches the public tree stat lines.`);
      continue;
    }
    const seen = new Set<string>();
    for (const clause of clauseMatches) {
      if (seen.has(clause.id)) continue;
      seen.add(clause.id);
      bindings.push({
        entityId: entity.id,
        clauseId: clause.id,
        sourceNodeId: recipe.id,
        recipe,
        firstClause: seen.size === 1,
      });
    }
  }
  bindings.sort(
    (a, b) => a.entityId.localeCompare(b.entityId) || a.clauseId.localeCompare(b.clauseId),
  );
  return { bindings, issues };
}

function makeMapper(bindings: readonly InstillationBinding[]): Mapper {
  const byClause = new Map(
    bindings.map((binding) => [`${binding.entityId}|${binding.clauseId}`, binding]),
  );
  return (entity, emit) => {
    if (entity.kind !== 'passive') return;
    for (const clause of entity.clauses) {
      const binding = byClause.get(`${entity.id}|${clause.id}`);
      if (!binding) continue;
      const recipeRef = `distillation-recipes.generated.ts#${binding.sourceNodeId}`;
      const evidenceClause: Clause = {
        ...clause,
        refs: [
          ...new Set([
            ...clause.refs,
            recipeRef,
            'crafting-engine/poe2/distillation.ts#canInstill',
          ]),
        ],
      };
      if (binding.firstClause) {
        emit(evidenceClause, {
          family: 'grant',
          effect: 'enables',
          gives: `instill:recipe:${binding.sourceNodeId}`,
          needs: ['item:amulet'],
          scope: { actor: 'player', slot: 'amulet' },
          mapping: 'reviewed',
          priority: 6,
          summary: `${binding.recipe.name} has an exact pinned Instilling recipe for an Amulet.`,
          costs: [
            `Consume three Liquid Emotions in this exact sequence: ${binding.recipe.emotions.join(' → ')}.`,
          ],
          gaps: [
            'This describes recipe access. It does not establish that the emotions are owned, the recipe was applied, the notable was allocated, or that the same notable is not already installed on the target amulet.',
            'No workshop handoff is performed by this discovery rule.',
          ],
          reason: `Generated recipe ID ${binding.sourceNodeId} joins by the public tree node sourceId, exact name, and matching passive stat clause. Amulet targeting follows the local crafting engine instill guard.`,
        });
      }
      emit(evidenceClause, {
        family: 'grant',
        effect: 'grants',
        gives: `passive:instilled-effect:${binding.sourceNodeId}:${clause.id}`,
        needs: ['item:amulet', `item:instilled-notable:${binding.sourceNodeId}`],
        scope: { actor: 'player', slot: 'amulet', stage: 'instilled notable' },
        mapping: 'reviewed',
        priority: 7,
        summary: `When ${binding.recipe.name} is actually instilled on an Amulet, this exact passive effect is granted by that item.`,
        gaps: [
          'Require an item instance whose installed notable ID matches this recipe. This effect does not establish ordinary passive allocation or any passive-point saving.',
          'No workshop handoff is performed by this discovery rule.',
        ],
        reason: `The recipe identifies the same passive node as the source clause. The crafting engine stores the instilled notable by exact recipe ID.`,
      });
    }
  };
}

/** Build the current-tree mapper after joining sourceIds to normalized numeric tree node IDs. */
export function instillationRulesForTree(
  recipes: readonly InstillRecipe[],
  treeNodes: readonly InstillTreeNode[],
  entities: readonly Entity[],
): { mapper: Mapper; bindings: InstillationJoin } {
  const bindings = normalizeInstillationBindings(recipes, treeNodes, entities);
  return { mapper: makeMapper(bindings.bindings), bindings };
}

/** Recipe access is separate from combat-effect rules. An indexed recipe
 * must never turn a notable into a free allocation during graph expansion. */
export function attachInstillationEvidence(
  treeNodes: InstillTreeNode[],
  entities: Entity[],
  issues: string[],
) {
  const nodeIds = new Set(treeNodes.map((n) => text(n.sourceId)));
  const recipes = emotionInstillRecipes.filter((recipe) => nodeIds.has(recipe.id));
  if (!recipes.length) return;
  const tokens = new Map(
    emotionCurrencies
      .filter((e) => e.target === 'both')
      .map((e) => [e.name.replaceAll(' ', ''), e]),
  );
  const { mapper, bindings } = instillationRulesForTree(recipes, treeNodes, entities);
  issues.push(...bindings.issues);
  const byId = new Map(entities.map((e) => [e.id, e]));
  for (const match of bindings.bindings) {
    const passive = byId.get(match.entityId)!;
    if (!match.firstClause) {
      passive.instillation?.clauses.push(match.clauseId);
      continue;
    }
    const [a, b, c] = match.recipe.emotions.map((t) => tokens.get(t));
    if (!a || !b || !c || findInstillRecipe([a.id, b.id, c.id])?.id !== match.recipe.id) {
      issues.push(passive.name + ' · unverified ordered instillation recipe.');
      continue;
    }
    mapper(passive, (clause, spec) => {
      if (spec.gives !== 'instill:recipe:' + match.recipe.id) return;
      passive.instillation = {
        id: match.recipe.id,
        emotions: [a.name, b.name, c.name],
        currencyIds: [a.id, b.id, c.id],
        clauses: [clause.id],
        refs: clause.refs,
      };
    });
  }
}

export const instillationCurrencies = emotionCurrencies.filter((row) => row.target === 'both');

/** Directions for crafting and obtaining the notable live alongside combat
 * rules. A recipe search must never allocate the notable or turn on its effect. */
export function* indexInstillations(
  entities: Entity[],
  issues: string[],
): Generator<void, InstillationAccess> {
  const access: InstillationAccess = {
    byRecipe: new Map(),
    byPassive: new Map(),
    byCurrency: new Map(),
  };
  const seen = new Set<string>();
  const ambiguous = new Set<string>();
  for (const e of entities)
    if (e.instillation) {
      if (seen.has(e.instillation.id)) ambiguous.add(e.instillation.id);
      seen.add(e.instillation.id);
    }
  let count = 0;
  for (const e of entities) {
    const installed = e.instillation;
    if (!installed) continue;
    if (++count % 64 === 0) yield;
    const [a, b, c] = installed.currencyIds;
    const recipe =
      a && b && c && installed.currencyIds.length === 3 ? findInstillRecipe([a, b, c]) : undefined;
    if (
      !recipe ||
      !a ||
      !b ||
      !c ||
      text(recipe.name) !== text(e.name) ||
      recipe.id !== installed.id ||
      ambiguous.has(recipe.id) ||
      e.kind !== 'passive' ||
      e.id !== 'passive:' + e.rawId ||
      !installed.clauses.length ||
      installed.emotions.length !== 3 ||
      installed.currencyIds.some(
        (id, i) =>
          !instillationCurrencies.some(
            (token) => token.id === id && token.name === installed.emotions[i],
          ),
      )
    ) {
      issues.push(e.id + ' · incompatible or ambiguous amulet recipe.');
      continue;
    }
    const mapper = makeMapper(
      installed.clauses.map((clauseId, i) => ({
        entityId: e.id,
        sourceNodeId: recipe.id,
        clauseId,
        firstClause: i === 0,
        recipe,
      })),
    );
    const rules: Rule[] = [];
    mapper(e, (clause, spec) => {
      if (!clause.refs.includes(e.rawId)) return;
      rules.push({ ...spec, entity: e.id, clause, id: [e.id, clause.id, spec.gives].join('|') });
    });
    const grant = rules.find((r) => r.gives === 'instill:recipe:' + recipe.id);
    const effects = rules.filter((r) => r.effect === 'grants');
    if (!grant || effects.length !== installed.clauses.length) {
      issues.push(e.id + ' · incomplete amulet recipe effects.');
      continue;
    }
    const path: InstillationPath = {
      passive: e,
      recipe: grant,
      installed: effects,
      currencyIds: [a, b, c],
    };
    access.byRecipe.set(recipe.id, path);
    access.byPassive.set(e.id, path);
    for (const id of new Set(path.currencyIds)) {
      const list = access.byCurrency.get(id) ?? [];
      list.push(path);
      access.byCurrency.set(id, list);
    }
  }
  return access;
}

/** Empty choices match any currency. Order and repeated tokens matter. */
export function matchInstillations(access: InstillationAccess, ordered: readonly string[]) {
  if (ordered.length !== 3) return [];
  const chosen = ordered.find(Boolean);
  const rows = chosen ? (access.byCurrency.get(chosen) ?? []) : [...access.byRecipe.values()];
  return rows
    .filter((path) => ordered.every((id, i) => !id || path.currencyIds[i] === id))
    .sort(
      (a, b) =>
        a.passive.name.localeCompare(b.passive.name, 'en') ||
        a.passive.id.localeCompare(b.passive.id, 'en'),
    );
}
