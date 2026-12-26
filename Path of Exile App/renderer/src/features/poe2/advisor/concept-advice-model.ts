import type { SkillRecord } from '../theory-data.ts';
import type { Encounter, Fact, LinkCheck, Profile } from './types.ts';
import { checkLink, resolvedLink } from './links.ts';
import { inspectSupport } from './recommend.ts';
import { supportRows, clean, type ConceptEvidence } from './concept-sources.ts';
import {
  cap,
  distinct,
  supportContext,
  type Constraints,
  type SupportContext,
  type SupportGoal,
} from './support-context.ts';
export {
  conceptPieces,
  sourceLines,
  supportSourceLines,
  unresolvedPieceIds,
} from './concept-sources.ts';
export { inferSupportGoal, goalLabels, type SupportGoal } from './support-context.ts';

export const roleLabels = {
  enabler: 'Build enablers',
  amplifier: 'Mechanic amplifiers',
  damage: 'Direct damage',
  delivery: 'Delivery and clear',
  sustain: 'Sustain and defence',
  experiment: 'Experiments',
  conflict: 'Concept conflicts',
  other: 'No demonstrated gain',
} as const;
export type ConceptSupportRole = keyof typeof roleLabels;
export type ConceptSupport = {
  support: SkillRecord;
  role: ConceptSupportRole;
  link: LinkCheck;
  status: 'linked' | 'disabled' | 'occupied' | 'eligible' | 'blocked' | 'unverified';
  evidence: string[];
  conflicts: string[];
  tradeoffs: string[];
  conditional: string[];
  lines: string[];
  needs: string[];
  supplies: string[];
  outcome: string;
  inactive: string[];
  relevance: number;
  multiplier?: number;
};

function focusFor(benefits: Fact[], context: SupportContext) {
  const goal = context.goal;
  const wanted =
    goal === 'direct-lightning'
      ? 'damage'
      : context.multi
        ? 'control'
        : goal === 'trigger'
          ? 'clear'
          : goal;
  const pool = benefits.filter((fact) => fact.goal === wanted);
  return (
    pool.find((fact) => !fact.condition) ??
    pool[0] ??
    benefits.find((fact) => !fact.condition) ??
    benefits[0]
  );
}

/** Compare each independent source clause after resolving the full active context.
 * A missing component does not erase a separate enabling permission. */
export function assessSupport(
  support: SkillRecord,
  link: LinkCheck,
  context: SupportContext,
): ConceptSupport {
  // Do not run the full fact classifier for an impossible socket. Source
  // clauses remain readable in the browser even for incompatible grants.
  const inspected = link.state === 'eligible' ? inspectSupport(support, context) : undefined;
  const { profile, goal, multi } = context;
  const linked = profile.group.supports?.includes(support.id);
  const metadata = profile.group.supportMetadata?.[support.id];
  const lines = linked
    ? supportRows(support, metadata?.level, metadata?.statSetId, metadata?.quality).map((row) =>
        clean(row.text),
      )
    : (inspected?.lines ?? supportRows(support).map((row) => clean(row.text)));
  const linkedVerified = !!resolvedLink(support, metadata);
  const status = linked
    ? metadata?.enabled === false
      ? 'disabled'
      : linkedVerified
        ? 'linked'
        : 'unverified'
    : link.state === 'unverified' || (link.state === 'eligible' && !inspected)
      ? 'unverified'
      : link.state === 'eligible' && link.next
        ? 'eligible'
        : link.reasons.some((text) => /five sockets are occupied/i.test(text))
          ? 'occupied'
          : 'blocked';
  const mechanism = inspected?.mechanism;
  const focus = focusFor(inspected?.benefits ?? [], context);
  const inactive = mechanism?.inactive.slice() ?? [];
  const conflicts: string[] = [];
  const conditional = distinct([...(inspected?.prerequisites ?? []), focus?.condition ?? '']);
  const evidence: string[] = focus ? [focus.line] : [];
  let role: ConceptSupportRole = 'other';
  let outcome = focus?.why ?? '';
  let relevance = inspected?.relevance ?? 0;
  for (const reason of inspected?.blocked ?? []) {
    if (
      /selected damage components do not contain|No matching player hit damage component|not positive|not establish|does not establish/.test(
        reason,
      ) &&
      !mechanism?.conflicts.includes(reason)
    )
      inactive.push(reason);
    else conflicts.push(reason);
  }
  if (focus) {
    if (mechanism?.unlocks.length && multi) {
      role = 'enabler';
      const grant = mechanism.grants[0]!;
      outcome =
        grant.input +
        ' hits can now contribute to ' +
        (grant.state === 'ignite'
          ? 'Flammability and Ignite magnitude'
          : grant.state === 'shock'
            ? 'Shock chance'
            : cap(grant.state) + ' buildup') +
        '.';
      if (context.permission.has(grant.state))
        outcome +=
          ' ' +
          context.permission.get(grant.state) +
          ' can already contribute. ' +
          cap(grant.state) +
          ' counts once.';
      else if (context.permission.size)
        outcome += ' ' + cap(grant.state) + ' could count as another type on the same enemy.';
      const provision =
        context.missingInput && mechanism.supplies.includes('hit:Chaos')
          ? lines.find((line) => / as extra Chaos Damage$/i.test(line))
          : undefined;
      if (provision) outcome = 'Adds Chaos to this hit. ' + outcome;
      evidence.splice(
        0,
        evidence.length,
        ...(provision ? [provision] : []),
        ...mechanism.grants.map((g) => g.line),
      );
    } else if (mechanism?.scales.length && multi) {
      role = 'amplifier';
      outcome =
        'Improves ' +
        mechanism.scales.map(cap).join(' and ') +
        ' from ' +
        distinct(mechanism.scales.map((effect) => context.route.get(effect) ?? '')).join(', ') +
        '.';
    } else {
      role =
        focus.goal === 'damage'
          ? 'damage'
          : focus.goal === 'control'
            ? 'amplifier'
            : focus.goal === 'clear' || focus.goal === 'speed'
              ? 'delivery'
              : 'sustain';
      if (goal === focus.goal || (goal === 'trigger' && role === 'delivery')) relevance += 2;
      if (goal === 'direct-lightning' && focus.goal === 'damage' && relevance >= 3) {
        outcome = 'Improves the Lightning component of this hit.';
        if (/ as extra Lightning Damage/i.test(focus.line))
          outcome = 'Adds a Lightning component from the hit before global conversion.';
      }
      if (multi && role === 'amplifier' && !relevance) role = 'experiment';
      if (multi && mechanism?.supplies.includes('hit:Chaos') && !profile.components.has('Chaos')) {
        role = 'enabler';
        relevance = 3;
        outcome = 'Supplies a Chaos hit component. Add a permission that uses it for an ailment.';
      }
      if (
        goal === 'trigger' &&
        lines.some((line) => /^Supported Skill Triggers .+ on dealing \w+ Damage Hits$/i.test(line))
      )
        role = 'experiment';
      if (focus.condition && relevance < 2 && role !== 'sustain') role = 'experiment';
    }
  }
  if (context.missingInput && role !== 'enabler')
    conditional.push('This option still needs a Chaos hit source for your goal.');
  if (
    multi &&
    context.limits.encounter === 'boss' &&
    (mechanism?.grants.length || mechanism?.scales.length)
  )
    conditional.push(
      'Check application against the boss threshold and overlap with your other ailments.',
    );
  if (
    multi &&
    lines.some((line) => /^Supported Skills Consume (?:all )?(?:Freeze|Shock|Ignite)/i.test(line))
  ) {
    conditional.push('Consuming an ailment shortens the overlap that this concept needs.');
    if (focus) role = 'experiment';
    relevance = 0;
  }
  if (
    !multi &&
    goal === 'direct-lightning' &&
    role !== 'damage' &&
    relevance === 0 &&
    role === 'amplifier'
  )
    role = 'experiment';
  if (conflicts.length) {
    role = 'conflict';
    outcome = conflicts[0]!;
  }
  const tradeoffs = distinct([
    ...(inspected?.tradeoffs ?? []),
    ...lines.filter((line) =>
      /\b(?:reflect(?:ed)? back|cooldown of|sacrifice|cannot|less chance|less .*duration)\b/i.test(
        line,
      ),
    ),
  ]).filter(
    (line) =>
      !inactive.includes(line) &&
      !/^Cost multiplier /.test(line) &&
      !inactive.some((other) => other.endsWith(line.split(' · ')[0]!)),
  );
  return {
    support,
    link,
    role,
    status,
    evidence,
    conflicts: distinct(conflicts),
    conditional: distinct(conditional),
    lines,
    inactive: distinct(inactive),
    outcome,
    tradeoffs,
    supplies: mechanism?.supplies ?? [],
    needs: mechanism?.needs ?? [],
    relevance,
    multiplier: inspected?.multiplier,
  };
}

export type AdviceOptions = {
  pieces?: ConceptEvidence[];
  requested?: SupportGoal;
  replaceId?: string;
  limits?: Constraints;
};

export function rankConceptSupports(
  profile: Profile,
  supports: SkillRecord[],
  types: string[],
  encounter: Encounter,
  options: AdviceOptions = {},
) {
  const { replaceId, requested = 'infer', pieces, limits = {} } = options;
  const group = profile.group;
  const linked = supports.filter(
    (row) =>
      row.id !== replaceId &&
      group.supports?.includes(row.id) &&
      group.supportMetadata?.[row.id]?.enabled !== false,
  );
  const context = supportContext(profile, linked, encounter, requested, pieces, limits);
  const unresolved = (group.supports ?? []).flatMap((id) => {
    const meta = group.supportMetadata?.[id];
    if (id === replaceId || meta?.enabled === false) return [];
    const gem = linked.find((row) => row.id === id);
    return resolvedLink(gem, meta) ? [] : [{ id, name: gem?.name ?? id, missing: !gem }];
  });
  const rows = supports
    .filter((row) => row.kind === 'support')
    .map((support) => {
      const link: LinkCheck =
        !replaceId && limits.sockets === 0
          ? {
              state: 'ineligible',
              reasons: ['No additional support sockets allowed by your limits.'],
            }
          : checkLink(profile, support, supports, types, replaceId);
      return assessSupport(support, link, context);
    });
  const order = Object.keys(roleLabels);
  rows.sort(
    (a, b) =>
      Number(a.status !== 'eligible') - Number(b.status !== 'eligible') ||
      Number(a.role === 'conflict') - Number(b.role === 'conflict') ||
      b.relevance - a.relevance ||
      order.indexOf(a.role) - order.indexOf(b.role) ||
      a.conditional.length - b.conditional.length ||
      a.tradeoffs.length - b.tradeoffs.length ||
      (a.multiplier ?? 999) - (b.multiplier ?? 999) ||
      a.support.name.localeCompare(b.support.name, 'en') ||
      a.support.id.localeCompare(b.support.id, 'en'),
  );
  const actionable = rows.filter(
    (row) => row.status === 'eligible' && row.role !== 'other' && row.role !== 'conflict',
  );
  const families = new Set<string>(),
    primary: ConceptSupport[] = [],
    variants: ConceptSupport[] = [];
  for (const row of actionable) {
    const family = row.support.name.replace(/ (?:I|II|III|IV|V)$/, '');
    (families.has(family) ? variants : primary).push(row);
    families.add(family);
  }
  return { context, rows, unresolved, actionable: [...primary, ...variants] };
}
