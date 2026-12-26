import type { Catalog, Entity, Index, Mapper, Rule, Scope } from './types.ts';
import { affixCompatibilityFact, attributeAffixRules, buildAffixPoolIndex } from './affixes.ts';
import { damageRules, nativeAilments } from './damage.ts';
import { triggerRules } from './triggers.ts';
import { grantRules, accessKey } from './grants.ts';
import { chargeRules } from './charges.ts';
import { drawbackRules } from './drawbacks.ts';
import { responseRules } from './responses.ts';
import { defenceRules } from './defence.ts';
import { drain } from './work.ts';
import { indexInstillations } from './instillation.ts';
import {
  socketableRules,
  socketGate,
  bondGate,
  socketedJewel,
  rolledAffix,
} from './socketables.ts';
import { masteryRules } from './mastery.ts';

export const ruleVersion = 'discovery-1.9.1';
const pools = new WeakMap<Entity[], ReturnType<typeof buildAffixPoolIndex>>();
export function affixPools(index: Index) {
  let rows = pools.get(index.entities);
  if (!rows) {
    rows = buildAffixPoolIndex(index.entities);
    pools.set(index.entities, rows);
  }
  return rows;
}
export const compareId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
export const unique = <T>(list: T[]) => [...new Set(list)];
export const inputs = (r: Rule) =>
  unique([
    ...(r.needs ?? []),
    ...(r.any ?? []),
    ...(r.count?.facts ?? []),
    ...(r.threshold ? [r.threshold.key] : []),
  ]);
function add(table: Map<string, Rule[]>, key: string, rule: Rule) {
  const entries = table.get(key);
  if (entries) entries.push(rule);
  else table.set(key, [rule]);
}

function ruleScope(e: Entity, rule: Scope | undefined): Scope {
  const scope: Scope = { actor: 'player', ...rule };
  if (e.kind === 'support') scope.supported = true;
  if (e.kind === 'skill') scope.skill = e.id;
  return scope;
}

/** Join only normalized records. Competing variants retain different identities.
 * The optional mapper list is also used by mechanical, name-independent fixtures. */
export function buildIndex(catalog: Catalog, mappers?: Mapper[]): Index {
  return drain(indexing(catalog, mappers));
}

export function* indexing(
  catalog: Catalog,
  mappers: Mapper[] = [
    damageRules,
    triggerRules,
    defenceRules,
    drawbackRules,
    responseRules,
    masteryRules,
    chargeRules,
    grantRules,
    attributeAffixRules,
    socketableRules,
  ],
): Generator<void, Index> {
  let processed = 0;
  const entities = [...catalog.entities].sort(compareId);
  // Shared modifier parsers also recognize some Jewel-only affixes. Bind
  // these by the actual base pools, without relying on the modifier's name.
  const jewelMods = new Set<string>(),
    otherMods = new Set<string>();
  for (const base of entities)
    if (base.kind === 'base') {
      const pool = base.allowedSlots?.includes('jewel') ? jewelMods : otherMods;
      for (const link of base.modPoolLinks ?? []) pool.add(link.id);
    }
  const index: Index = {
    ...catalog,
    entities,
    revision: ruleVersion + '@' + catalog.revision,
    issues: [...catalog.issues],
    byId: new Map(),
    byEntity: new Map(),
    producers: new Map(),
    consumers: new Map(),
    conflicts: new Map(),
    bySource: new Map(),
    byScope: new Map(),
    rules: [],
  };
  for (const entity of entities) {
    if (++processed % 96 === 0) yield;
    if (index.byId.has(entity.id)) {
      index.issues.push('Duplicate source identity skipped · ' + entity.id);
      continue;
    }
    index.byId.set(entity.id, entity);
    const seen = new Set<string>();
    for (const map of mappers)
      map(entity, (clause, spec) => {
        // Quality text remains research material until a selected quality and
        // its scaling range can be resolved. Never promote its maximum by default.
        if (clause.quality) return;
        // Passive records may embed whole pages of a granted skill. A
        // generic passive parser cannot turn those page-local effects into
        // character-wide conversion, recovery, charge or support rules.
        if (
          entity.kind === 'passive' &&
          clause.definition?.startsWith('granted:') &&
          spec.scope?.definition !== clause.definition
        )
          return;
        const id = [entity.id, clause.id, spec.effect, spec.gives, ...(spec.needs ?? [])].join('|');
        if (seen.has(id)) return;
        seen.add(id);
        const scope = ruleScope(entity, spec.scope);
        if (entity.kind === 'skill' || entity.kind === 'support') {
          if (clause.definition) scope.definition = clause.definition;
          if (clause.part) scope.part = clause.part;
        }
        const gates: string[] = [];
        if (
          entity.kind === 'passive' &&
          spec.gives === 'passive:' + entity.rawId &&
          spec.needs?.length
        ) {
          const connected = entity.clauses.find((c) =>
            /^\+\d+ to Armour for each Connected Notable Passive Skill Allocated\.?$/i.test(c.text),
          );
          if (connected) {
            clause = { ...clause, refs: unique([...clause.refs, connected.id, ...connected.refs]) };
            spec = {
              ...spec,
              summary: spec.summary + ' ' + connected.text + '.',
              gaps: [
                ...(spec.gaps ?? []),
                'Only connected, allocated notables count. Check the route and available ascendancy points.',
              ],
            };
          }
        }
        if (
          entity.kind === 'skill' &&
          entity.acquisition === 'equipment' &&
          (spec.effect === 'enables' ||
            spec.gives.startsWith('payload:') ||
            !(spec.needs?.length || spec.any?.length))
        )
          gates.push(accessKey(entity.rawId));
        if (
          entity.kind === 'skill' &&
          entity.types?.includes('Persistent') &&
          spec.gives.startsWith('charge:') &&
          spec.effect === 'generates'
        ) {
          gates.push('condition:persistent-skill-active');
          spec = {
            ...spec,
            gaps: [
              ...(spec.gaps ?? []),
              'Activate the persistent skill and check available Spirit. A charge event alone cannot establish sustain.',
            ],
          };
        }
        if (entity.kind === 'passive' && entity.tags?.includes('weapon mastery'))
          gates.push('grant:weapon-mastery');
        if (entity.kind === 'augment' && clause.definition) {
          const [mode, target] = clause.definition.split(':');
          gates.push(socketGate(entity.rawId, target ?? ''));
          if (mode === 'bonded') gates.push(bondGate(entity.rawId, target ?? ''));
          if (target) scope.slot = target;
        }
        if (entity.kind === 'affix') {
          gates.push(affixCompatibilityFact(entity.rawId), rolledAffix(entity.rawId));
          if (jewelMods.has(entity.rawId) && !otherMods.has(entity.rawId)) {
            scope.slot = 'jewel';
            gates.push(socketedJewel(entity.rawId), 'jewel:access');
          }
        }
        if (entity.kind === 'unique' && entity.allowedSlots?.includes('jewel'))
          gates.push(socketedJewel(entity.rawId), 'jewel:access');
        const rule: Rule = {
          mapping: 'reviewed',
          reason: 'Reviewed complete source clause.',
          ...spec,
          entity: entity.id,
          id,
          clause,
          scope,
          ...(gates.length ? { needs: unique([...(spec.needs ?? []), ...gates]) } : {}),
        };
        index.rules.push(rule);
      });
  }
  if (entities.some((e) => e.instillation))
    index.instillations = yield* indexInstillations(entities, index.issues);
  // Join independently mapped keyword evidence with the source that grants
  // the resource. Do not require an encyclopedia term as an equipment choice.
  const limits = index.rules.filter(
    (r) =>
      r.family === 'resource' &&
      index.byId.get(r.entity)?.kind === 'term' &&
      /:(cap|expiry)$/.test(r.gives),
  );
  for (const rule of index.rules) {
    if (rule.effect !== 'generates' || rule.family !== 'resource' || !rule.gives.endsWith(':stack'))
      continue;
    const stem = rule.gives.slice(0, -5),
      matches = limits.filter((r) => r.gives.startsWith(stem)).sort(compareId);
    if (matches.length) {
      rule.summary += ' ' + matches.map((r) => r.summary).join(' ');
      rule.clause = {
        ...rule.clause,
        refs: unique([
          ...rule.clause.refs,
          ...matches.flatMap((r) => [r.clause.id, ...r.clause.refs]),
        ]),
      };
    }
  }
  if (mappers.includes(damageRules)) index.rules.push(...nativeAilments(index.byId, index.rules));
  // A hit which actually ignites is an event. An already burning enemy
  // supplies a target state only. Keep each event bound to its own source.
  const ignitions = index.rules.filter(
    (r) =>
      r.gives === 'state:ignite' &&
      r.effect === 'requires' &&
      r.scope?.owner === 'player' &&
      r.scope.actor === 'player' &&
      r.scope.event === 'hit',
  );
  for (const r of ignitions)
    index.rules.push({
      ...r,
      id: r.id + '|player-ignition',
      origin: r.id,
      needs: ['state:ignite'],
      gives: 'event:you-ignite',
      scope: { ...r.scope, event: 'you-ignite' },
      effect: 'inflicts',
      priority: -2,
      summary:
        'You Ignite this enemy with the hit. An existing Ignite alone cannot cause this event.',
      reason: 'The parent checks the hit contribution and successful application by this player.',
    });
  index.rules.sort(compareId);
  for (const rule of index.rules) {
    if (++processed % 256 === 0) yield;
    add(index.byEntity, rule.entity, rule);
    add(index.producers, rule.gives, rule);
    for (const key of inputs(rule)) add(index.consumers, key, rule);
    for (const key of rule.forbids ?? []) add(index.conflicts, key, rule);
    for (const key of unique([
      rule.clause.id,
      ...rule.clause.refs,
      ...(rule.levels?.map((c) => c.id) ?? []),
    ]))
      add(index.bySource, key, rule);
    for (const [k, v] of Object.entries(rule.scope ?? {})) add(index.byScope, k + '=' + v, rule);
  }
  return index;
}
