import type { Build } from '../platform.ts';
import { availableEquipmentSlots, getEquippedItem, itemStableId } from '../character-model.ts';
import type { Poe2ReferenceData } from '../theory-data.ts';
import { analyzeSupports } from '../theory-lab/support-analysis.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import type { PoE2SkillGroup } from '../skills-types.ts';
import type { Poe2TreeData, TreeSnapshot } from '../tree-types.ts';
import { indexTree } from '../tree-model.ts';
import { planPassiveRoute } from './passive-route.ts';
import type { RouteFrontiers } from '../tree-planner/route-plan.ts';
import type { SavedQuery } from './concept-store.ts';
import { readSocketHost } from './socket-context.ts';
import { unique, affixPools } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import {
  affixHost,
  checkAffixEligibility,
} from '../../../../../calculation-engine/poe2/discovery/affixes.ts';
import { factLabel, weaponName } from '../../../../../calculation-engine/poe2/discovery/labels.ts';
import type {
  Concept,
  Entity,
  Index,
  Intent,
  Mode,
  Query,
  Validation,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';

export const modes: Record<Mode, string> = {
  forward: 'What can it enable?',
  backward: 'Work backward',
  connect: 'Connect pieces',
  missing: 'What’s missing?',
  solve: 'Solve a drawback',
  scaling: 'Find shared scaling',
  trigger: 'Explore triggers',
  remove: 'Remove a piece',
};
export const intents: Intent[] = [
  'Discover',
  'Complete',
  'Solve',
  'Experiment',
  'Budget',
  'Optimize',
];
export const goals: Record<string, string> = {
  '': 'Follow the strongest connection',
  'payoff:ailments': 'Use one damage type for several ailments',
  'payoff:player-ailments': 'Scale my damage per ailment',
  'trigger:fire': 'Trigger Fire spells from melee hits',
  'can:chill': 'Enable Chill magnitude',
  'state:ignite': 'Inflict Ignite on the target',
  'state:freeze': 'Freeze the target',
  'mitigation:fire:resistance': 'Increase Fire resistance against self-damage',
  'recovery:life:regen': 'Recover Life between uses',
  'trigger:eruption': 'Trigger an eruption on an Ignited target',
  'mitigation:elemental:hit': 'Apply Armour to elemental hits',
  'event:heavy-stun': 'Find a Heavy Stun source',
  'inflict:wind-blade': 'Inflict Wind Blade with Sand Disks',
  'can:shock': 'Enable Shock chance',
  'can:freeze': 'Enable Freeze buildup',
  'can:ignite': 'Enable Ignite contribution',
  'can:electrocute': 'Enable Electrocute buildup',
};
export const emptyQuestion = (): SavedQuery => ({
  seeds: [],
  exclude: [],
  assume: [],
  mode: 'forward',
  intent: 'Discover',
  goal: '',
  question: '',
  free: true,
});

export function modifyOptions(
  state: SavedQuery,
  fields: Record<string, string | undefined>,
): SavedQuery {
  const options = { ...state.options };
  for (const [name, value] of Object.entries(fields)) {
    if (value) options[name] = value;
    else delete options[name];
  }
  return { ...state, options };
}

export function changeScope(state: SavedQuery, free: boolean): SavedQuery {
  return modifyOptions(
    { ...state, free, skillId: undefined },
    {
      set: undefined,
      part: undefined,
      definition: undefined,
      skillLevel: undefined,
      className: undefined,
      ascendancy: undefined,
      points: undefined,
      level: undefined,
      ascPoints: undefined,
      weaponPoints: undefined,
      strength: undefined,
      dexterity: undefined,
      intelligence: undefined,
      sockets: undefined,
      energy: undefined,
      metaSockets: undefined,
      augmentSockets: undefined,
      power: undefined,
      endurance: undefined,
      frenzy: undefined,
      spirit: undefined,
      keep: undefined,
      normalChest: undefined,
      closedSlots: undefined,
    },
  );
}

export function withoutSelection(state: SavedQuery) {
  const options = Object.fromEntries(
    Object.entries(state.options ?? {}).filter(
      ([key]) => !/^(?:branch\d+|selectedTarget|chosenDelivery)$/.test(key),
    ),
  );
  return { ...state, options };
}
export function saveSelection(state: SavedQuery, concept?: Concept, delivery?: string): SavedQuery {
  const saved = withoutSelection(state);
  if (concept) {
    for (const [i, id] of concept.pieces.entries()) saved.options['branch' + i] = id;
    saved.options.selectedTarget = concept.target;
  }
  if (delivery) saved.options.chosenDelivery = delivery;
  return saved;
}
export function selectedBranch(state: SavedQuery, results: Concept[]) {
  const ids = Object.entries(state.options ?? {})
    .filter(([key]) => /^branch\d+$/.test(key))
    .map(([, v]) => v);
  if (!ids.length) return -1;
  return results.findIndex(
    (row) =>
      row.target === state.options?.selectedTarget &&
      row.pieces.length === ids.length &&
      ids.every((id) => row.pieces.includes(id)),
  );
}
export function currentEntity(index: Index, ref: string): Entity | undefined {
  return (
    index.byId.get(ref) ??
    index.entities.find(
      (e) =>
        (e.rawId === ref || e.kind + ':' + e.rawId === ref) &&
        e.selectable !== false &&
        !e.id.includes('passive:' + e.rawId + '@'),
    )
  );
}

const asText = (v: unknown) => (typeof v === 'string' ? v : '');
const integer = (v: unknown, max: number, min = 0) => {
  if (typeof v === 'string' && /^\d+$/.test(v)) v = Number(v);
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? v : undefined;
};
export function selectedGroup(build: Build, set: number, id?: string): PoE2SkillGroup | undefined {
  const groups = Array.isArray(build.poe2Skills) ? (build.poe2Skills as PoE2SkillGroup[]) : [];
  const rows = groups.filter((g) => (g.weaponSet ?? 1) === set && (!id || id === g.skillId));
  return rows.find((g) => g.selected) ?? rows[0];
}

export function trialBase(state: SavedQuery, build: Build): Build {
  const o = state.options ?? {};
  const set = integer(o.set, 3, 1);
  if (!state.free)
    return set && weaponSetsFor(build).includes(set as 1 | 2 | 3)
      ? { ...build, weaponSet: set }
      : build;
  // Preserve the question verbatim. questionContext blocks a third set
  // without the required character allocation before search or staging.
  const blank: Build = { weaponSet: set ?? 1 };
  if (o.className) blank.className = o.className;
  if (o.ascendancy) blank.ascendancy = o.ascendancy;
  const level = integer(o.level, 100, 1);
  if (level !== undefined) blank.level = level;
  const attributes = Object.fromEntries(
    ['strength', 'dexterity', 'intelligence'].flatMap((k) => {
      const n = integer(o[k], 100000);
      return n === undefined ? [] : [[k, n]];
    }),
  );
  if (Object.keys(attributes).length) blank.attributes = attributes;
  const points = integer(o.points, 500),
    asc = integer(o.ascPoints, 500),
    weapons = integer(o.weaponPoints, 500);
  if (o.className && points !== undefined && asc !== undefined && weapons !== undefined) {
    blank.tree = {
      schemaVersion: 1,
      allocationMode: 0,
      savedStates: {},
      className: o.className,
      ascendancy: o.ascendancy ?? '',
      allocatedNodeIds: [],
      nodeWeaponSets: {},
      variantSelections: {},
      attributeSelections: {},
      masterySelections: {},
      passivePointBudget: points,
      ascendancyPointBudget: asc,
      weaponSetPointBudgets: { 1: weapons, 2: weapons, 3: 0 },
      pointBudgetProvenance: 'manual',
    };
  }
  return blank;
}

// A trigger from an empty canvas needs a grant, meta skill, driver and
// socketed spell. A preferred weapon is an optional fifth component.
export function defaultPieces(state: SavedQuery) {
  if (state.goal === 'trigger:fire' && !state.seeds.length)
    return state.options?.preferWeapon === 'yes' ? 5 : 4;
  return 3;
}

export function questionContext(
  state: SavedQuery,
  build: Build,
  index: Index,
  data?: Poe2ReferenceData,
) {
  const base = trialBase(state, build);
  const set: 1 | 2 | 3 = base.weaponSet === 3 ? 3 : base.weaponSet === 2 ? 2 : 1;
  const o = state.options ?? {};
  const active: string[] = [],
    disabled: string[] = [],
    locked: string[] = [],
    facts: string[] = [],
    warnings: string[] = [];
  const values: Record<string, number> = {};
  const resources: Record<string, string> = {
    energy: 'energy:fire-spell-on-hit',
    metaSockets: 'socket:fire-spell-on-hit',
    enemyPower: 'enemy:power',
    spirit: 'resource:spirit:free',
    power: 'charge:power:available',
    frenzy: 'charge:frenzy:available',
    endurance: 'charge:endurance:available',
  };
  for (const [key, fact] of Object.entries(resources)) {
    const amount = integer(o[key], 100000);
    if (amount !== undefined) values[fact] = amount;
  }
  const equipment: string[] = [];
  const socketHosts: NonNullable<Query['socketHosts']> = [];
  const fixedSlots: Record<string, string> = {};
  const closed = new Set((o.closedSlots ?? '').split(','));
  const seeds = unique(state.seeds);
  const itemLevel = integer(o.itemLevel, 100, 1);
  if (itemLevel !== undefined && seeds.some((id) => index.byId.get(id)?.kind === 'base'))
    values['item:level'] = itemLevel;
  const skillPin = seeds
    .map((id) => index.byId.get(id))
    .find((e) => e?.kind === 'skill' && e.manual);
  const group = selectedGroup(
    base,
    set,
    (state.skillId && index.byId.get(state.skillId)?.rawId) || skillPin?.rawId,
  );
  const tree = base.tree as Partial<TreeSnapshot> | undefined;
  const className = asText(base.className),
    ascendancy = asText(base.ascendancy);
  const attr = base.attributes as Record<string, unknown> | undefined;
  for (const key of ['strength', 'dexterity', 'intelligence']) {
    const n = integer(attr?.[key], 100000);
    if (n !== undefined) values['attribute:' + key] = n;
  }
  if (ascendancy && ascendancy !== 'None') facts.push('ascendancy:' + weaponName(ascendancy));
  const slots = availableEquipmentSlots(state.free ? {} : base);
  if (!state.free) {
    for (const key of slots) {
      const item = getEquippedItem(base, key, set);
      if (!item) continue;
      const raw = itemStableId(item);
      const exact = asText(item.variantId);
      const direct = exact
        ? index.byId.get('unique:' + raw + '@' + exact)
        : currentEntity(index, raw);
      const crafted =
        !direct &&
        !exact &&
        item.crafted === true &&
        typeof item.baseId === 'string' &&
        ['rare', 'normal', 'magic'].includes(asText(item.rarity).toLowerCase())
          ? index.byId.get('base:' + item.baseId)
          : undefined;
      const match = direct ?? (crafted?.slot === item.itemClass ? crafted : undefined);
      const ambiguous = !exact && match?.kind === 'unique' && !match.id.endsWith('@unversioned');
      const wrongLabel =
        asText(item.variant) && asText(item.variant) !== (match?.variant || 'Current');
      const record = ambiguous || wrongLabel || match?.selectable === false ? undefined : match;
      if (record) {
        active.push(record.id);
        equipment.push(record.id);
        if (crafted)
          warnings.push(
            record.name +
              ' · using the crafted base and checked sockets. Rolled modifiers need their own verification.',
          );
        if (Array.isArray(item.unresolvedLines) && item.unresolvedLines.length)
          warnings.push(
            record.name +
              ' has unresolved item lines. This search covers its matched catalog record only.',
          );
      } else
        warnings.push(
          (item.name ?? raw) +
            ' has no matching active catalog variant. Its effects are unavailable.',
        );
      if (o.keep !== 'no') {
        closed.add(key);
        if (record) {
          if (locked.includes(record.id))
            warnings.push(
              record.name + ' occupies more than one slot. Identical effects are counted once.',
            );
          locked.push(record.id);
          fixedSlots[record.id] = key;
          const host = readSocketHost(record, item, key, set, index, data, warnings);
          if (host) socketHosts.push(host);
        }
        if (key === 'body-armour') {
          const rarity = asText(item.rarity).toLowerCase();
          facts.push('equipment:body-armour');
          if (['normal', 'magic', 'rare', 'unique'].includes(rarity))
            facts.push('equipment:body-armour:' + rarity);
        }
      }
    }
    if (tree && (!tree.className || tree.className === className)) {
      let needsJewelSocket = seeds.some((id) =>
        index.byId.get(id)?.allowedSlots?.includes('jewel'),
      );
      for (const raw of tree.allocatedNodeIds ?? []) {
        if (raw === '34785' && !slots.includes('ring-three')) continue;
        const sets = tree.nodeWeaponSets?.[raw];
        if (sets?.length && !sets.includes(set)) continue;
        const effect = tree.variantSelections?.[raw];
        const id = 'passive:' + raw + (effect != null ? '@' + effect : '');
        if (index.byId.has(id)) {
          active.push(id);
          const e = index.byId.get(id)!;
          if (
            needsJewelSocket &&
            index.byEntity.get(id)?.some((rule) => rule.gives === 'jewel:access')
          ) {
            // Cite the selected set's first ordinary socket. Occupancy stays unknown.
            locked.push(id);
            needsJewelSocket = false;
          }
          if (e.choice || e.tags?.includes('weapon mastery') || e.rawId === '9988') locked.push(id);
        }
        facts.push('passive:' + raw);
      }
    }
    if (group) {
      const id = 'skill:' + group.skillId;
      (group.enabled === false ? disabled : active).push(id);
      for (const raw of group.supports ?? []) {
        const support = 'support:' + raw;
        if (group.enabled === false || group.supportMetadata?.[raw]?.enabled === false)
          disabled.push(support);
        else if (index.byId.has(support)) active.push(support);
      }
      if (group.enabled === false)
        warnings.push(
          'The selected group is disabled. Its skill and links cannot supply this route.',
        );
    }
  }
  const skill =
    state.skillId ||
    skillPin?.id ||
    (group && group.enabled !== false ? 'skill:' + group.skillId : undefined);
  for (const host of socketHosts) {
    const ids = host.occupants.map((o) => o.id);
    if (host.transformedBy) ids.push(host.transformedBy);
    active.push(...ids);
    locked.push(...ids);
  }
  if (skill && index.byId.get(skill)?.kind === 'skill') locked.push(skill);
  if (group && skill === 'skill:' + group.skillId && group.enabled !== false) {
    for (const raw of group.supports ?? [])
      if (active.includes('support:' + raw)) locked.push('support:' + raw);
  }
  if (o.normalChest === 'yes' && !facts.includes('equipment:body-armour')) {
    facts.push('equipment:body-armour', 'equipment:body-armour:normal');
  }
  const mode: Mode = Object.hasOwn(modes, state.mode) ? (state.mode as Mode) : 'forward';
  const intent: Intent = intents.includes(state.intent as Intent)
    ? (state.intent as Intent)
    : 'Discover';
  const query: Query = {
    mode,
    intent,
    seeds,
    active: unique(active),
    locked: unique(locked),
    disabled,
    values,
    facts,
    exclude: state.exclude,
    assume: state.assume,
    forbid: (o.forbid ?? '').split(',').filter(Boolean),
    encounter: o.encounter === 'boss' ? 'boss' : 'clear',
    fixedSlots,
    openSlots: slots.filter((key) => !closed.has(key)),
    set,
    preferWeapon: o.preferWeapon === 'yes',
    maxPieces: integer(o.maxPieces, 7) ?? defaultPieces(state),
    limit: 12,
  };
  if (socketHosts.length) query.socketHosts = socketHosts;
  if (state.goal) query.goal = state.goal;
  if (state.goal === 'payoff:ailments') query.singleType = true;
  if (o.clause) query.clause = o.clause;
  if (o.remove) query.remove = o.remove;
  if (className) query.className = className;
  if (ascendancy && ascendancy !== 'None') query.ascendancy = ascendancy;
  if (typeof base.level === 'number') query.level = base.level;
  if (skill) query.skill = skill;
  if (group && skill === 'skill:' + group.skillId) {
    if (group.skillDefinitionId) query.definition = group.skillDefinitionId;
    if (group.statSetId) query.part = group.statSetId;
    if (group.level) query.skillLevel = group.level;
  }
  if (skill) {
    if (o.definition && o.definition !== query.definition) {
      query.definition = o.definition;
      delete query.part;
    }
    if (o.part) query.part = o.part;
    const level = integer(o.skillLevel, 100, 1);
    if (level !== undefined) query.skillLevel = level;
    if (o.clause) {
      const clause = index.byId.get(skill)?.clauses.find((c) => c.id === o.clause);
      if (clause?.definition) query.definition = clause.definition;
      if (clause?.part) query.part = clause.part;
      if (clause?.level !== undefined) query.skillLevel = clause.level;
    }
  }
  const augments = integer(o.augmentSockets, 40);
  if (augments !== undefined) query.augmentSockets = augments;
  const sockets = integer(o.sockets, 5),
    points = integer(o.points, 500);
  if (sockets !== undefined) query.sockets = sockets;
  if (points !== undefined) query.points = points;
  const ascPoints = integer(o.ascPoints, 500);
  if (ascPoints !== undefined) query.ascPoints = ascPoints;
  const payload = seeds.find(
    (id) =>
      id !== skill &&
      index.byId.get(id)?.kind === 'skill' &&
      !index.byId.get(id)?.types?.includes('Meta') &&
      index.byId.get(id)?.types?.includes('Spell'),
  );
  if (
    payload &&
    (query.goal === 'trigger:fire' ||
      seeds.some((id) => index.byEntity.get(id)?.some((r) => r.gives === 'trigger:fire')))
  )
    query.payload = payload;
  const cap = Math.max(0, 5 - (group?.supports?.length ?? 0));
  if (sockets !== undefined && cap < sockets) {
    query.sockets = cap;
    warnings.push('The existing links limit additional standard sockets to ' + cap + '.');
  }
  // Set 3 is a character unlock. An imported query can outlive the allocation
  // that made it legal, so never silently replay it against another set.
  const unavailableSet =
    o.set && (Number(o.set) !== set || !weaponSetsFor(base).includes(set))
      ? 'Weapon set ' +
        o.set +
        ' is unavailable. Set 3 requires Manifold Master on this character. Choose an available set in Goals & limits.'
      : undefined;
  return { query, base, group, equipment, warnings, unavailableSet };
}

type RouteCache = Map<string, Validation>;
const blankChecks = (): Validation => ({ conflicts: [], gaps: [], costs: [] });

/** Use the tree planner for reachability and point counts. Missing budgets
 * leave the route qualitative and are never written into a character. */
export function routeChecks(data: Poe2ReferenceData, build: Build) {
  const tree = data.tree as unknown as Poe2TreeData | undefined;
  const raw = build.tree as Partial<TreeSnapshot> | undefined;
  const routes: RouteCache = new Map();
  const frontiers: RouteFrontiers = new Map();
  const indexes = new Map<string, ReturnType<typeof indexTree>>();
  return (pieces: Entity[], q: Query) => {
    const passive = pieces.filter((e) => e.kind === 'passive' && !q.active?.includes(e.id));
    const result = blankChecks();
    if (!passive.length) return result;
    const cls = q.className ?? passive.find((e) => e.className)?.className;
    const asc = q.ascendancy ?? passive.find((e) => e.ascendancy)?.ascendancy ?? '';
    const info = tree?.classes?.find((c) => c.name === cls);
    if (!cls || !info || !tree?.nodes || !tree.classNodeOverrides) {
      result.gaps.push('Choose a starting class to price the passive route.');
      return result;
    }
    const key = JSON.stringify([
      cls,
      asc,
      q.points,
      q.ascPoints,
      q.set,
      ...passive.map((e) => e.id),
    ]);
    const cached = routes.get(key);
    if (cached) return cached;
    if (raw?.className && raw.className !== cls) {
      result.gaps.push('The saved tree belongs to a different class. Recheck its start.');
      return result;
    }
    const start = cls + '|' + asc;
    let nodes = indexes.get(start);
    if (!nodes) {
      nodes = indexTree(tree, cls, undefined, asc);
      indexes.set(start, nodes);
    }
    const snapshot: TreeSnapshot = {
      className: cls,
      ascendancy: asc,
      allocatedNodeIds: raw?.allocatedNodeIds ?? [],
      nodeWeaponSets: raw?.nodeWeaponSets ?? {},
      attributeSelections: raw?.attributeSelections ?? {},
      variantSelections: { ...raw?.variantSelections },
      masterySelections: raw?.masterySelections ?? {},
      passivePointBudget: raw?.passivePointBudget ?? 0,
      ascendancyPointBudget: raw?.ascendancyPointBudget ?? 0,
      weaponSetPointBudgets: raw?.weaponSetPointBudgets ?? { 1: 0, 2: 0, 3: 0 },
      pointBudgetProvenance: raw?.pointBudgetProvenance ?? 'unverified',
    };
    for (const p of passive) {
      const variant = p.id.split('@')[1];
      if (!variant) continue;
      const current = snapshot.variantSelections[p.rawId];
      if (current !== undefined && current !== Number(variant))
        result.conflicts.push(p.name + ' already uses a different choice.');
      snapshot.variantSelections[p.rawId] = Number(variant);
    }
    const plan = planPassiveRoute(
      tree,
      nodes,
      snapshot,
      info.treeIndex,
      unique(passive.map((e) => e.rawId)),
      frontiers,
      q.set === 2 || q.set === 3 ? q.set : 1,
    );
    for (const row of plan.rows)
      if (row.error) {
        const node = nodes.get(row.id);
        const message = (node?.name ?? row.id) + ' · ' + row.error;
        if (
          !node ||
          node.unlockConstraint ||
          node.type === 'masteryMarker' ||
          /manual unlock/.test(row.error)
        )
          result.gaps.push(message);
        else result.conflicts.push(message);
      }
    if (!plan.rows.some((row) => row.error)) {
      const p = plan.after.passive - plan.before.passive,
        a = plan.after.ascendancy - plan.before.ascendancy;
      const cost = (count: number, pool: string) =>
        count + ' ' + pool + (count === 1 ? ' point' : ' points');
      result.costs.push(
        cls +
          (asc ? ' · ' + asc : '') +
          (plan.alternateClass ? ' with ' + plan.alternateClass + ' start available' : ' start') +
          ' · ' +
          cost(p, 'passive') +
          ' and ' +
          cost(a, 'ascendancy') +
          ' along a connected route.',
      );
      if (q.points !== undefined && p > q.points)
        result.conflicts.push(
          'The route costs ' + cost(p, 'passive') + '. The limit is ' + q.points + '.',
        );
      if (q.ascPoints !== undefined && a > q.ascPoints)
        result.conflicts.push(
          'The route costs ' + cost(a, 'ascendancy') + '. The limit is ' + q.ascPoints + '.',
        );
      if (snapshot.pointBudgetProvenance === 'unverified') {
        result.gaps.push(
          'Confirm the passive and ascendancy point budgets before allocating this path.',
        );
        result.gaps.push(
          ...plan.errors.filter((error) => !error.includes('exceeds its point budget')),
        );
      } else result.conflicts.push(...plan.errors);
      if (
        plan.rows.some((r) =>
          r.path.some(
            (id) => nodes!.get(id)?.isGenericAttribute || nodes!.get(id)?.variantEffects?.length,
          ),
        )
      )
        result.gaps.push('Resolve attribute and variant choices along the connecting path.');
    }
    routes.set(key, result);
    return result;
  };
}

/** Recheck all enabled members against the exact grant, including the
 * previously linked members after any hypothetical addition. */
export function contextualIndex(index: Index, data: Poe2ReferenceData, base: Build): Index {
  const paths = routeChecks(data, base);
  const records = new Map((data.skills?.gems ?? []).map((g) => [g.id, g]));
  const cache = new Map<string, Validation>();
  return {
    ...index,
    validate: (pieces, q) => {
      const path = paths(pieces, q);
      const result = {
        conflicts: [...path.conflicts],
        gaps: [...path.gaps],
        costs: [...path.costs],
      };
      const supports = pieces.filter((e) => e.kind === 'support');
      const delivery =
        (q.skill ? index.byId.get(q.skill) : undefined) ??
        pieces.find((e) => e.kind === 'skill' && e.manual && e.types?.includes('Attack')) ??
        pieces.find((e) => e.kind === 'skill' && e.manual);
      if (!supports.length || !delivery) return result;
      const key = JSON.stringify([
        delivery.id,
        q.part,
        q.definition,
        q.skillLevel,
        q.set,
        supports.map((e) => e.id),
      ]);
      let links = cache.get(key);
      if (!links) {
        links = blankChecks();
        const skill = records.get(delivery.rawId);
        const group = selectedGroup(base, q.set ?? 1, delivery.rawId);
        const ids = unique([...(group?.supports ?? []), ...supports.map((e) => e.rawId)]);
        const gems = ids.flatMap((id) => records.get(id) ?? []);
        if (!skill || ids.length !== gems.length)
          links.gaps.push('Missing active gem or linked support definition.');
        if (ids.length > 5)
          links.conflicts.push(
            'The existing links leave too few standard sockets for this package.',
          );
        if (skill) {
          const def =
            skill.skillDefinitions.find(
              (d) => d.id === (q.definition ?? group?.skillDefinitionId),
            ) ?? skill.skillDefinitions.find((d) => d.primary);
          const part =
            q.part ??
            (!q.definition || q.definition === group?.skillDefinitionId
              ? group?.statSetId
              : undefined);
          const offset = def?.statSets.findIndex((s) => s.id === part) ?? -1;
          const rows = analyzeSupports(skill, gems, data.skills?.skillTypes ?? [], ids, {
            ...group,
            skillDefinitionId: q.definition ?? group?.skillDefinitionId,
            statSetId: part,
            skillPart: part && offset >= 0 ? offset + 1 : undefined,
          });
          for (const row of rows) {
            if (row.disabled) continue;
            if (row.state === 'ineligible') links.conflicts.push(...row.reasons);
            if (row.state === 'unverified') links.gaps.push(...row.reasons);
            if (row.costMultiplier !== undefined && row.costMultiplier !== 100)
              links.costs.push(
                row.support.name + ' · ' + row.costMultiplier + '% cost multiplier.',
              );
          }
        }
        cache.set(key, links);
      }
      result.conflicts.push(...links.conflicts);
      result.gaps.push(...links.gaps);
      result.costs.push(...links.costs);
      return result;
    },
  };
}

export function canAssume(fact: string) {
  return (
    !fact.includes(' | ') &&
    !fact.includes(' ≥ ') &&
    /^(?:test:|target:|enemy:|state:|damage:hit$|damage:dot$|hit:ailment-threshold|energy:[\w-]+:reached|condition:|event:|affix:rolled:|jewel:socketed:|augment:bonded:)/.test(
      fact,
    )
  );
}
/** A trial can assume an outcome, never the supporting source or an available slot. */
export function canAssumeFor(fact: string, query: Query, index: Index) {
  if (!canAssume(fact)) return false;
  if (fact.startsWith('augment:bonded:')) {
    const [, , target, ...raw] = fact.split(':');
    const id = 'augment:' + raw.join(':');
    return (
      !!target &&
      !!query.socketHosts?.some(
        (host) =>
          host.set === query.set &&
          query.locked?.includes(host.host) &&
          query.fixedSlots?.[host.host] === host.slot &&
          host.occupants.some((row) => row.id === id && row.targets.includes(target)),
      )
    );
  }
  if (!/^(affix:rolled|jewel:socketed):/.test(fact)) return true;
  const base = affixHost(
    query.seeds.flatMap((id) => index.byId.get(id) ?? []),
    query.seeds,
  );
  const raw = fact.split(':').slice(2).join(':');
  return (
    !!base &&
    (!fact.startsWith('jewel:') || !!base.allowedSlots?.includes('jewel')) &&
    checkAffixEligibility(affixPools(index), base.rawId, raw, query.values?.['item:level'])
      .status === 'eligible'
  );
}
export function factName(fact: string): string {
  if (fact.includes(' | ')) return fact.split(' | ').map(factName).join(' or ');
  const [path, min] = fact.split(' ≥ ');
  return factLabel(path!) + (min ? ' ≥ ' + min : '');
}
