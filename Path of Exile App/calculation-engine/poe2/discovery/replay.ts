import { assess } from './legality.ts';
import { withSocketEvidence } from './socketables.ts';
import {
  affixCompatibilityFact,
  affixHost,
  explicitAffixHost,
  checkAffixEligibility,
} from './affixes.ts';
import { affixPools, compareId, unique } from './index.ts';
import { restrictionFit } from './weapons.ts';
import { factLabel, weaponName } from './labels.ts';
import type { Entity, Index, Query, Rule, Step, Validation } from './types.ts';

export type Replay = Validation & {
  pieces: Entity[];
  rules: Rule[];
  facts: Set<string>;
  assumed: Set<string>;
  blocked: Map<string, string>;
  invalid: Map<string, string>;
  steps: Map<string, Step>;
  cycle: Set<string>;
  offers: Map<string, Rule[]>;
  need: Map<string, string[]>;
  consumed: Set<string>;
};
const stage = (r: Rule) =>
  r.scope?.stage === 'intrinsic' ? 1 : r.scope?.stage === 'global' ? 2 : 0;
export function inScope(rule: Rule, q: Query, index: Index) {
  const s = rule.scope;
  if (q.disabled?.includes(rule.entity) || q.exclude?.includes(rule.entity)) return false;
  if (!s) return true;
  if (
    (s.set && q.set && s.set !== q.set) ||
    (s.encounter && q.encounter && s.encounter !== q.encounter)
  )
    return false;
  if (rule.entity === q.skill) {
    if (
      (s.part && q.part && s.part !== q.part) ||
      (s.definition && q.definition && s.definition !== q.definition)
    )
      return false;
    if (
      rule.levels &&
      q.skillLevel !== undefined &&
      !rule.levels.some((c) => c.level === q.skillLevel)
    )
      return false;
    if (
      !rule.levels &&
      rule.clause.level !== undefined &&
      q.skillLevel !== undefined &&
      rule.clause.level !== q.skillLevel
    )
      return false;
  }
  const record = index.byId.get(rule.entity);
  if (record?.kind === 'skill') {
    const selection =
      rule.entity === q.skill && q.definition ? q.definition : record.primaryDefinition;
    if (
      s.definition &&
      selection &&
      s.definition !== selection &&
      s.stage !== 'triggered-payload' &&
      rule.gives !== 'hit:triggered'
    )
      return false;
    // The meta skill accepts a payload's cast and type information. Its listed
    // damage is not a second, manually delivered hit from the driving attack.
    if (
      rule.entity === q.payload &&
      !['payload:fire', 'payload:fire:base-cast-time', 'hit:spell'].includes(rule.gives)
    )
      return false;
    if (
      rule.clause.level !== undefined &&
      !rule.levels &&
      !(rule.entity === q.skill && q.skillLevel !== undefined)
    ) {
      const first = record.definitions
        ?.find((d) => d.id === s.definition)
        ?.levels.find((l) => l.part === s.part)?.level;
      if (first !== undefined && rule.clause.level !== first) return false;
    }
    if (s.part && s.definition) {
      const definition = record.definitions?.find((x) => x.id === s.definition);
      const part = rule.entity === q.skill && q.part ? q.part : definition?.levels[0]?.part;
      if (part && part !== s.part) return false;
    }
    if (
      q.payload &&
      s.stage &&
      ['skill-payload', 'base-cast-time'].includes(s.stage) &&
      rule.entity !== q.payload
    )
      return false;
    if (
      q.skill &&
      s.skill !== q.skill &&
      (['hit:attack', 'hit:melee', 'hit:strike', 'used:self', 'used:attack'].includes(rule.gives) ||
        s.stage === 'intrinsic' ||
        (rule.family === 'delivery' && rule.effect === 'adds') ||
        (rule.gives === 'hit:spell' && rule.entity !== q.payload))
    )
      return false;
  }
  return true;
}
/** Bind imported observations before using any prerequisite. For a mixed
 * collection a caller must select an event. A local flat list is one event. */
export function bindEvent(q: Query): { query: Query; ignored: number } {
  if (!q.observations?.length) return { query: q, ignored: 0 };
  const { observations, ...query } = q;
  const focus = { ...q.event, set: q.set ?? q.event?.set };
  const fields = ['actorId', 'targetId', 'windowId', 'eventId', 'set'] as const;
  const ambiguous = new Set(
    fields.filter(
      (k) =>
        focus[k] === undefined &&
        new Set(observations.map((row) => row[k]).filter((v) => v !== undefined)).size > 1,
    ),
  );
  const matching = observations.filter((row) =>
    fields.every(
      (k) =>
        !ambiguous.has(k) &&
        (focus[k] === undefined || row[k] === focus[k] || (k === 'set' && row[k] === undefined)),
    ),
  );
  query.facts = unique([...(q.facts ?? []), ...matching.map((row) => row.fact)]);
  return { query, ignored: observations.length - matching.length };
}
function bindsOrigin(input: string) {
  return input.startsWith('hit:') || input.startsWith('can:') || input.startsWith('state:');
}
function available(
  input: string,
  receiver: Rule,
  donor: Rule | undefined,
  lost: Map<string, number>,
) {
  const stageNumber = stage(receiver);
  if (input.startsWith('hit:')) {
    if (stageNumber && donor && stage(donor) >= stageNumber) return false;
    if (
      (lost.get(input) ?? Infinity) < (stageNumber || 3) &&
      (!donor || stage(donor) < (lost.get(input) ?? Infinity))
    )
      return false;
  }
  if (!donor) return true;
  // An event cannot silently move to a different hand, actor, target or time window.
  const a = receiver.scope,
    b = donor.scope;
  if (a?.set && b?.set && a.set !== b.set) return false;
  if (a?.hand && b?.hand && a.hand !== b.hand) return false;
  if (a?.encounter && b?.encounter && a.encounter !== b.encounter) return false;
  if (input.startsWith('state:') && a?.window === 'before-hit' && b?.event === 'hit') return false;
  if (/^(?:state:|event:|target:|enemy:|hit:|can:)/.test(input)) {
    if (
      a?.target &&
      ['enemy', 'same enemy', 'target'].includes(a.target.toLowerCase()) &&
      b?.target &&
      !['enemy', 'same enemy', 'target', 'enemy in presence'].includes(b.target.toLowerCase())
    )
      return false;
    if (b?.window === 'expired' || (b?.window === 'after-hit' && a?.window === 'before-hit'))
      return false;
    if (
      a?.actor === 'player' &&
      b?.actor &&
      ['minion', 'proxy', 'totem', 'trap', 'ally'].includes(b.actor) &&
      (receiver.count || a.supported || input === 'event:heavy-stun')
    )
      return false;
  }
  if (input.startsWith('state:') && receiver.count) {
    if (
      b?.target &&
      !['enemy', 'same enemy', 'target', 'enemy in presence'].includes(b.target.toLowerCase())
    )
      return false;
    if (a?.owner === 'player' && b?.owner && b.owner !== 'player') return false;
    if (a?.window && b?.window && a.window !== b.window) return false;
  }
  if (input.startsWith('charge:') && input.endsWith(':spent') && a?.skill && a.skill !== b?.skill)
    return false;
  if (input === 'event:heavy-stun' && a?.event === 'rarity-grant' && a.skill !== b?.skill)
    return false;
  if (input.startsWith('payload:') && a?.stage === 'base-cast-time' && a.skill !== b?.skill)
    return false;
  if (
    (input === 'hit:melee' || input === 'hit:attack') &&
    receiver.effect === 'generates' &&
    (b?.event?.startsWith('triggered') || b?.stage === 'triggered-payload')
  )
    return false;
  if (
    input.startsWith('hit:') &&
    a?.actor === 'player' &&
    b?.actor &&
    ['minion', 'proxy', 'enemy', 'totem', 'trap'].includes(b.actor)
  )
    return false;
  if (input.startsWith('hit:') && a?.target === 'enemy' && b?.target === 'self') return false;
  if (
    input.startsWith('hit:') &&
    a?.skill &&
    b?.skill === a.skill &&
    ((a?.part && b?.part && a.part !== b.part) ||
      (a?.definition && b?.definition && a.definition !== b.definition))
  )
    return false;
  if (input.startsWith('hit:') && a?.supported && b?.event === 'triggered-hit') return false;
  if (
    input.startsWith('hit:') &&
    a?.skill &&
    b?.skill &&
    a.skill !== b.skill &&
    !(
      receiver.effect === 'generates' &&
      a.event === 'melee-attack-hit' &&
      (input === 'hit:attack' || input === 'hit:melee')
    )
  )
    return false;
  if (
    receiver.effect === 'requires' &&
    receiver.gives.startsWith('state:') &&
    input.startsWith('can:') &&
    receiver.entity !== donor.entity
  )
    return false;
  return true;
}
const statusValue = (s: Step | undefined) =>
  s?.state === 'established' ? 3 : s?.state === 'assumed' ? 2 : s ? 1 : 0;

/** A least fixed point establishes unconditional facts. A second, explicitly
 * conditional proof pass keeps missing prerequisites visible without adding
 * their effects to the established set. Every branch is replayed from scratch. */
export function replay(index: Index, ids: readonly string[], q: Query): Replay {
  if (q.observations?.length) {
    const bound = bindEvent(q);
    const result = replay(index, ids, bound.query);
    if (bound.ignored)
      result.gaps.push(
        'Observations from unrelated or ambiguous events were excluded. Confirm the actor, target and time window.',
      );
    return result;
  }
  // Resolve explicit negative guards against a complete round, independent of
  // source order. An unstable negative dependency stays unavailable.
  const excluded = new Map<string, string>();
  const vetoes = new Map<string, string>();
  for (let n = 0; ; n++) {
    const result = pass(index, ids, q, excluded, vetoes);
    let changed = false;
    for (const r of result.rules) {
      if (!r.forbids?.length) continue;
      const step = result.steps.get(r.id);
      if (r.effect === 'prevents') {
        if (step?.state !== 'established') continue;
        for (const key of r.forbids)
          if (!result.blocked.has(key) && !vetoes.has(key)) {
            vetoes.set(key, r.summary);
            changed = true;
          }
      } else if (
        !excluded.has(r.id) &&
        r.forbids.some((f) => result.facts.has(f) || result.assumed.has(f))
      ) {
        excluded.set(r.id, r.summary + ' An explicit exclusion applies.');
        changed = true;
      }
    }
    if (!changed) {
      for (const r of result.rules)
        if (
          excluded.has(r.id) &&
          r.forbids?.every((f) => !result.facts.has(f) && !result.assumed.has(f))
        )
          result.gaps.push(
            'Conflicting conditions form a loop. This effect cannot be established.',
          );
      return result;
    }
    if (n >= 24) {
      result.conflicts.push(
        'Too many interacting exclusions to establish a consistent activation.',
      );
      return result;
    }
  }
}

function pass(
  index: Index,
  ids: readonly string[],
  q: Query,
  excluded: Map<string, string>,
  vetoes: Map<string, string>,
): Replay {
  const pieces = unique([...ids])
    .flatMap((id) => index.byId.get(id) ?? [])
    .sort(compareId);
  if (q.socketHosts?.length) q = withSocketEvidence(index, pieces, q);
  if (
    !q.payload &&
    pieces.some((e) => index.byEntity.get(e.id)?.some((r) => r.gives === 'trigger:fire'))
  ) {
    const casts = pieces.filter(
      (e) => e.id !== q.skill && index.byEntity.get(e.id)?.some((r) => r.gives === 'payload:fire'),
    );
    if (casts.length === 1) q = { ...q, payload: casts[0]!.id };
  }
  const validation = assess(index, pieces, q);
  const main = pieces.find((e) => validation.placements?.[e.id] === 'main-hand');
  const off = pieces.find((e) => validation.placements?.[e.id] === 'off-hand');
  const mainType = main?.weapon && weaponName(main.weapon);
  const offType = off && (off.weapon || off.slot) ? weaponName(off.weapon ?? off.slot!) : undefined;
  const rolled = explicitAffixHost(pieces, q.seeds);
  const rules = pieces
    .flatMap((e) => index.byEntity.get(e.id) ?? [])
    .filter((r) => {
      if (!inScope(r, q, index)) return false;
      // The armour on a chest is real even without a physical drawback.
      // Only add the damage comparison edge for a relevant source or
      // an explicit reverse search for this defence.
      if (
        r.answers &&
        q.goal !== r.gives &&
        !(q.mode === 'backward' && q.seeds.includes(r.entity)) &&
        !r.answers.some(
          (key) =>
            q.facts?.includes(key) ||
            pieces.some((e) =>
              index.byEntity
                .get(e.id)
                ?.some((other) => other.gives === key && inScope(other, q, index)),
            ),
        )
      )
        return false;
      // A crafted rare retains its catalog base. The base's Normal identity
      // cannot satisfy a Normal-only requirement on this equipped instance.
      if (rolled?.id === r.entity && r.gives === 'equipment:body-armour:normal') return false;
      if (
        q.fixedSlots?.[r.entity] === 'body-armour' &&
        r.clause.id.endsWith(':armour') &&
        !q.facts?.includes('equipment:body-armour:normal')
      )
        return false;
      if (
        q.socketHosts?.length &&
        q.locked?.includes(r.entity) &&
        r.entity.startsWith('augment:') &&
        r.needs?.some((f) => f.startsWith('augment:socket:') && !q.facts?.includes(f))
      )
        return false;
      // Never use an off-hand weapon's local rolls as main-hand damage.
      if (r.entity === off?.id && r.scope?.local) {
        validation.gaps.push('Resolve the off-hand damage separately for this skill.');
        return false;
      }
      return true;
    })
    .map((r): Rule => {
      if (offType && r.entity === off?.id && r.gives === 'weapon:' + offType) {
        return {
          ...r,
          gives: 'weapon:off-hand:' + offType,
          scope: { ...r.scope, hand: 'off', slot: 'off-hand' },
        };
      }
      if (
        (r.gives === 'hit:attack' || r.gives === 'used:attack') &&
        r.any?.length &&
        (mainType || offType)
      ) {
        const match = r.any
          .filter((f) => f.startsWith('weapon:'))
          .map((f) => f.slice(7))
          .find((w) => restrictionFit([w], mainType, offType, true) === 'yes');
        if (match) {
          const needs = [...(r.needs ?? [])];
          if (
            (mainType && !match.endsWith('shield')) ||
            (mainType && match.startsWith('dagger-&-'))
          )
            needs.push('weapon:' + mainType);
          if (match.startsWith('dual-') || match.endsWith('shield'))
            needs.push('weapon:off-hand:' + offType);
          return { ...r, needs, any: [] };
        }
      }
      if (r.threshold?.key.startsWith('augment:socketed-')) {
        const n = q.values?.[r.threshold.key];
        if (n && r.needs?.some((f) => f.startsWith('augment:socket:') && q.facts?.includes(f))) {
          const result =
            r.gives === 'resource:spirit'
              ? n +
                ' socketed Idol' +
                (n === 1 ? '' : 's') +
                ' give +' +
                3 * n +
                ' Spirit before reservation checks.'
              : n +
                ' socketed Rune' +
                (n === 1 ? '' : 's') +
                ' give ' +
                n +
                '% as extra damage of a random element.';
          return { ...r, summary: r.summary + ' In this set, ' + result };
        }
      }
      if (!r.levels || q.skill !== r.entity || q.skillLevel === undefined) return r;
      return { ...r, clause: r.levels.find((c) => c.level === q.skillLevel)! };
    });
  // Resolve a base/affix pair against the pinned pool only when the base is
  // explicitly selected. Never treat a hypothetical roll as equipped.
  const affixes = pieces.filter((e) => e.kind === 'affix');
  if (affixes.length) {
    const base = affixHost(pieces, q.seeds);
    if (base) {
      const pool = base.clauses.find((c) => c.id === base.rawId + ':modifier-pool');
      const taken = new Set<string>();
      for (const affix of affixes) {
        const check = checkAffixEligibility(
          affixPools(index),
          base.rawId,
          affix.rawId,
          q.values?.['item:level'],
        );
        const message = affix.name + ' on ' + base.name + ' · ' + check.reason;
        if (
          [
            'not-in-base-pool',
            'source-weight-conflict',
            'item-level-too-low',
            'invalid-item-level',
          ].includes(check.status)
        ) {
          validation.conflicts.push(message);
          continue;
        }
        if (check.status !== 'eligible') validation.gaps.push(message);
        if (!pool || (check.status !== 'eligible' && check.status !== 'item-level-unverified'))
          continue;
        if (check.family && taken.has(check.family))
          validation.conflicts.push(
            'Two proposed modifiers share the ' + check.family + ' group on ' + base.name + '.',
          );
        if (check.family) taken.add(check.family);
        const min = check.requiredItemLevel;
        const gives = affixCompatibilityFact(affix.rawId);
        rules.push({
          id: base.id + '|' + pool.id + '|' + gives,
          entity: base.id,
          clause: pool,
          gives,
          effect: 'enables',
          family: 'grant',
          mapping: 'structured',
          ...(min == null ? {} : { threshold: { key: 'item:level', min } }),
          summary:
            base.name +
            ' can roll ' +
            affix.name +
            (min == null ? '' : ' from item level ' + min) +
            '.',
          reason:
            pool.refs[0] +
            ' · ' +
            affix.rawId +
            ' · ' +
            (check.matchingWeightTags.join(', ') || 'default weight'),
          scope: { actor: 'player', stage: 'modifier-pool', slot: base.slot ?? 'equipment' },
        });
      }
    } else validation.gaps.push('Pin one base to check this modifier against its item pool.');
  }
  const invalid = new Map(excluded);
  const blocked = new Map(vetoes),
    lost = new Map<string, number>(),
    consumed = new Set<string>();
  const cycle = new Set<string>();
  const offered = new Map<string, Rule[]>(),
    steps = new Map<string, Step>(),
    need = new Map<string, string[]>();
  const supplied = new Set(q.facts),
    assumed = new Set(q.assume);
  if (supplied.has('equipment:body-armour:normal')) supplied.add('equipment:body-armour');
  // A free Weapon Mastery also needs the source grant for the active set.
  if (q.facts?.includes('passive:50042')) supplied.add('grant:weapon-mastery');
  const declared = (key: string) => supplied.has(key) || assumed.has(key);
  if (declared('hit:triggered')) {
    blocked.set(
      'energy:fire-spell-on-hit',
      'Direct effects of triggered skills cannot generate Energy.',
    );
    blocked.set('used:self', 'A triggered hit is not a self-used Strike.');
    blocked.set('used:attack', 'A triggered hit does not establish a direct Attack use.');
  }
  if (declared('damage:dot') || declared('damage:cost'))
    blocked.set('damage:hit', 'This source is not a hit. Hit-only mitigation cannot apply.');
  if (declared('damage:hit'))
    blocked.set('damage:dot', 'This event is a hit. It cannot be damage over time.');
  if (declared('damage:cost'))
    blocked.set('damage:dot', 'Paying a resource cost does not create a damage-over-time event.');
  if (declared('target:not-ignited'))
    blocked.set('state:ignite', 'The target is not Ignited before this hit.');
  if (q.values?.['enemy:power'] === 0)
    blocked.set('enemy:power', 'The selected enemy provides no Power for Energy generation.');
  // Stored Energy is not an event that generates Energy. A positive amount
  // alone cannot prove that the configured maximum has been reached.
  if (q.values?.['energy:fire-spell-on-hit'] === 0)
    blocked.set(
      'energy:fire-spell-on-hit:reached',
      'No stored Energy is available to trigger a spell now.',
    );
  if (q.values?.['socket:fire-spell-on-hit'] === 0)
    blocked.set('socket:fire-spell-on-hit', 'No socket is available for the Fire spell.');
  if (q.forbid?.includes('state:ignite')) blocked.set('state:ignite', 'Ignite is excluded.');
  const totals = new Map<string, { key: string; stage: number; percent: number }>();
  for (const fact of q.forbid ?? []) {
    blocked.set(fact, 'Excluded by the question · ' + factLabel(fact));
    if (fact === 'state:ignite')
      blocked.set('event:you-ignite', 'You excluded Ignite from this plan.');
    if (fact.startsWith('state:'))
      blocked.set('can:' + fact.slice(6), 'The requested ailment is excluded.');
  }
  for (const r of rules) {
    if (r.effect === 'prevents' && !r.needs?.length && !r.any?.length && !r.threshold && !r.count) {
      for (const fact of r.forbids ?? []) blocked.set(fact, r.summary);
    }
    if (
      r.effect === 'converts' &&
      r.conversion &&
      r.needs?.length &&
      r.needs
        .slice(1)
        .every(
          (f) =>
            ['hit:attack', 'hit:spell'].includes(f) &&
            rules.some((g) => g.gives === f && g.entity === r.entity),
        ) &&
      !r.any?.length &&
      !r.threshold &&
      !r.count &&
      r.mapping !== 'partial' &&
      !blocked.has(r.gives)
    ) {
      const key = r.needs[0]!,
        id = key + '|' + stage(r);
      const total = totals.get(id) ?? { key, stage: stage(r), percent: 0 };
      total.percent += r.conversion;
      totals.set(id, total);
    }
  }
  for (const { key, stage: order, percent } of totals.values()) {
    if (percent < 100) continue;
    lost.set(key, Math.min(lost.get(key) ?? Infinity, order));
    consumed.add(key);
    if (percent > 100)
      validation.gaps.push(
        'Overlapping conversions require a normalized split. No numeric damage allocation is assumed.',
      );
  }
  // A consumed component can still be used by a simultaneous gain or by
  // its own converter. It cannot feed a later stage or a default ailment.
  const activeIds = new Set(rules.map((r) => r.id));
  for (const r of rules) {
    if (
      r.scope?.stage === 'intrinsic' &&
      r.needs?.some(
        (f) =>
          ['hit:attack', 'hit:spell'].includes(f) &&
          !rules.some((g) => g.gives === f && g.entity === r.entity),
      )
    )
      invalid.set(r.id, 'No direct delivery is established for this grant and part.');
    if (r.origin && !activeIds.has(r.origin))
      invalid.set(r.id, 'The source is unavailable on this part or level.');
    for (const f of r.needs ?? []) {
      if (!consumed.has(f) || available(f, r, undefined, lost)) continue;
      if (
        !rules.some(
          (prod) =>
            prod.gives === f && (!r.origin || r.origin === prod.id) && available(f, r, prod, lost),
        )
      ) {
        invalid.set(
          r.id,
          factLabel(f) +
            ' cannot supply this step because that component is fully converted earlier.',
        );
      }
    }
  }
  for (const r of rules)
    if (r.effect === 'requires' && r.gives.startsWith('state:')) {
      const permissions = rules.filter(
        (candidate) =>
          candidate.entity === r.entity &&
          candidate.effect === 'contributes' &&
          r.needs?.includes(candidate.gives),
      );
      if (permissions.length && permissions.every((p) => invalid.has(p.id)))
        invalid.set(r.id, invalid.get(permissions[0]!.id)!);
    }
  for (const fact of [...supplied, ...assumed])
    if (blocked.has(fact))
      validation.conflicts.push(blocked.get(fact)! + ' Conflicts with ' + factLabel(fact) + '.');
  for (const r of rules) {
    if (blocked.has(r.gives) || invalid.has(r.id)) continue;
    const list = offered.get(r.gives) ?? [];
    list.push(r);
    offered.set(r.gives, list);
  }
  for (const rows of offered.values())
    rows.sort(
      (a, b) =>
        Number(q.seeds.includes(b.entity)) - Number(q.seeds.includes(a.entity)) ||
        (b.priority ?? 0) - (a.priority ?? 0) ||
        compareId(a, b),
    );
  const computed = new Set<string>(),
    effective = new Set<string>();
  for (const [key, value] of Object.entries(q.values ?? {}))
    if (Number.isFinite(value) && value > 0 && key !== 'energy:fire-spell-on-hit')
      supplied.add(key);
  const origins = new Map<string, Set<string>>();
  function apply(r: Rule, conditional: boolean) {
    if (blocked.has(r.gives) || invalid.has(r.id)) return;
    const parents: string[] = [],
      missing: string[] = [],
      unrealized: string[] = [];
    let assumption = false;
    const inherited = new Set<string>();
    const add = (key: string) => {
      if (blocked.has(key)) return false;
      const boundInput = !!r.origin && bindsOrigin(key);
      if (!boundInput && available(key, r, undefined, lost)) {
        if (supplied.has(key)) return true;
        if (assumed.has(key)) {
          assumption = true;
          return true;
        }
      }
      let best: Step | undefined;
      const pinned: Step[] = [];
      for (const prod of offered.get(key) ?? []) {
        if ((boundInput && r.origin !== prod.id) || !available(key, r, prod, lost)) continue;
        if (prod.id === r.id || origins.get(prod.id)?.has(r.id)) {
          cycle.add(r.id);
          continue;
        }
        const step = steps.get(prod.id);
        if (
          step &&
          key.startsWith('hit:') &&
          stage(r) > 0 &&
          (q.seeds.includes(prod.entity) || q.skill === prod.entity) &&
          ['adds', 'converts', 'gains'].includes(prod.effect)
        )
          pinned.push(step);
        if (
          step &&
          (!best ||
            statusValue(step) > statusValue(best) ||
            (statusValue(step) === statusValue(best) && step.missing.length < best.missing.length))
        )
          best = step;
      }
      if (!best) return false;
      for (const step of pinned) {
        parents.push(step.rule.id);
        inherited.add(step.rule.id);
        origins.get(step.rule.id)?.forEach((id) => inherited.add(id));
      }
      parents.push(best.rule.id);
      inherited.add(best.rule.id);
      origins.get(best.rule.id)?.forEach((id) => inherited.add(id));
      if (best.state === 'assumed') assumption = true;
      if (best.state === 'conditional') unrealized.push(best.rule.id);
      return true;
    };
    for (const fact of r.needs ?? [])
      if (!add(fact)) {
        if (r.origin && bindsOrigin(fact)) return;
        missing.push(fact);
      }
    if (r.any?.length) {
      const choices = unique(r.any).sort(
        (a, b) =>
          Number(computed.has(b) || supplied.has(b)) - Number(computed.has(a) || supplied.has(a)),
      );
      if (!choices.some(add)) missing.push(choices.join(' | '));
    }
    if (r.count) {
      const found = unique(r.count.facts).filter(add);
      if (found.length < r.count.min) missing.push('distinct:' + r.count.min);
    }
    if (r.threshold) {
      const v = q.values?.[r.threshold.key];
      if (v === undefined || !Number.isFinite(v) || v < r.threshold.min) {
        if (conditional && r.threshold.key.startsWith('attribute:')) {
          const key = r.threshold.key;
          const cap = r.threshold.min;
          const potential = (offered.get(key) ?? []).find(
            (prod) =>
              prod.scope?.stage === 'potential-affix' &&
              (v === undefined || v + (prod.clause.ranges?.[0]?.[1] ?? 0) >= cap) &&
              !origins.get(prod.id)?.has(r.id),
          );
          if (potential && steps.has(potential.id)) {
            parents.push(potential.id);
            inherited.add(potential.id);
            origins.get(potential.id)?.forEach((id) => inherited.add(id));
          }
        }
        missing.push(r.threshold.key + ' ≥ ' + r.threshold.min);
      }
    }
    if (
      !conditional &&
      (missing.length || unrealized.length || assumption || r.mapping === 'partial')
    )
      return;
    const state: Step['state'] =
      missing.length || unrealized.length || r.mapping === 'partial'
        ? 'conditional'
        : assumption
          ? 'assumed'
          : 'established';
    if (state === 'established') {
      computed.add(r.gives);
      if (stage(r) > 0 && stage(r) >= (lost.get(r.gives) ?? Infinity)) effective.add(r.gives);
    }
    const step = { rule: r, parents: unique(parents), missing: unique(missing), state };
    return { step, inherited };
  }
  for (const conditional of [false, true]) {
    // In a partial proof choose a connected prerequisite over a bare gap, but
    // never make a back-edge an enabling event. Revisiting is bounded by rules.
    for (let depth = 0; depth <= Math.min(24, rules.length); depth++) {
      let changed = false;
      for (const r of rules) {
        const old = steps.get(r.id);
        if (
          old?.state === 'established' &&
          !r.count &&
          !(stage(r) > 0 && (q.seeds.length > 1 || q.skill))
        )
          continue;
        const result = apply(r, conditional);
        if (!result) continue;
        const { step, inherited } = result;
        if (old && statusValue(step) < statusValue(old)) continue;
        if (
          old &&
          old.state === step.state &&
          old.parents.join() === step.parents.join() &&
          old.missing.join() === step.missing.join()
        )
          continue;
        origins.set(r.id, inherited);
        steps.set(r.id, step);
        need.set(r.id, step.missing);
        changed = true;
      }
      if (!changed) break;
    }
  }
  const facts = new Set(
    [...supplied, ...computed].filter(
      (k) => !blocked.has(k) && (!consumed.has(k) || effective.has(k)),
    ),
  );
  for (const r of rules) {
    if (excluded.has(r.id) && !facts.has(r.gives) && !offered.has(r.gives))
      blocked.set(r.gives, excluded.get(r.id)!);
  }
  return {
    ...validation,
    pieces,
    rules,
    facts,
    assumed,
    blocked,
    invalid,
    cycle,
    steps,
    offers: offered,
    need,
    consumed,
  };
}

export function trace(state: Replay, root: Rule): Step[] {
  const seen = new Set<string>(),
    result: Step[] = [];
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const step = state.steps.get(id);
    if (!step) return;
    step.parents.forEach(visit);
    result.push(step);
  }
  visit(root.id);
  return result;
}
