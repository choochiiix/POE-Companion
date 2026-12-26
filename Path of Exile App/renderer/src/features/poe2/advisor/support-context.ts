import {
  contributionOf,
  elements,
} from '../../../../../calculation-engine/poe2/discovery/damage.ts';
import { clean, equippedPieces, supportRows, type ConceptEvidence } from './concept-sources.ts';
import { resolvedLink } from './links.ts';
import { controlRule, prevention } from './control.ts';
import type { DamageType, Encounter, Profile } from './types.ts';
import type { SkillRecord } from '../theory-data.ts';

export const goalLabels = {
  infer: 'Follow this setup',
  damage: 'Hit or sustained damage',
  'direct-lightning': 'Direct Lightning hit',
  'chaos-ailments': 'Chaos hits · several ailments',
  ailments: 'Several elemental ailments',
  clear: 'Delivery and clear',
  speed: 'Action speed',
  resource: 'Sustain and cost',
  defence: 'Defence',
  control: 'Control',
  trigger: 'Trigger and delivery',
} as const;
export type SupportGoal = keyof typeof goalLabels;
export type Aim = Exclude<SupportGoal, 'infer'>;
export const cap = (term: string) => term.charAt(0).toUpperCase() + term.slice(1).toLowerCase();
export const distinct = (values: string[]) => [...new Set(values.filter(Boolean))];
const types: DamageType[] = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'];
const elemental = ['Fire', 'Cold', 'Lightning'];
const type = (value: string) => types.find((t) => t === cap(value));
const payoff =
  /^Enemies take .+% increased Damage for each Elemental Ailment type among your Ailments on them$/i;
const extra =
  /^(Supported Skills |Attacks )?Gain (?:\d+|\(\d+-\d+\))% of (?:(Physical|Fire|Lightning|Cold|Chaos) )?Damage as extra (Physical|Fire|Lightning|Cold|Chaos) Damage$/i;
const converts =
  /^([1-9]\d?|100)% of (Physical|Fire|Lightning|Cold|Elemental|Chaos) Damage Converted to (Physical|Fire|Lightning|Cold|Chaos) Damage$/i;

export type Constraints = {
  encounter?: 'boss' | 'clear';
  forbid?: string[];
  exclude?: string[];
  sockets?: number;
};
export function inferSupportGoal(pieces: ConceptEvidence[], profile?: Profile): Aim {
  const lines = pieces.flatMap((piece) => piece.lines);
  const chaos =
    lines.some((line) =>
      /^(?:100% of Lightning Damage Converted to Chaos Damage|Chaos Damage from Hits also Contributes to )/i.test(
        line,
      ),
    ) || profile?.components.has('Chaos');
  if (lines.some((line) => payoff.test(line))) return chaos ? 'chaos-ailments' : 'ailments';
  if (chaos && lines.some((line) => contributionOf(line, false)?.input === 'chaos'))
    return 'chaos-ailments';
  if (profile?.components.has('Lightning') && profile.hit) return 'direct-lightning';
  if (profile?.types.has('Trigger') || profile?.types.has('Meta')) return 'trigger';
  return profile?.hit || profile?.dot || profile?.minion ? 'damage' : 'resource';
}

export function extraFrom(line: string) {
  const match = extra.exec(line);
  if (match)
    return {
      attack: !!match[1] && /^Attacks/i.test(match[1]),
      input: match[2] ? type(match[2]) : undefined,
      output: type(match[3]!)!,
    };
}

function suppressDamage(components: Set<DamageType>, line: string) {
  const no =
    /^Supported Skills deal no (Elemental|Physical|Fire|Cold|Lightning|Chaos) Damage$/i.exec(line);
  if (no)
    for (const component of components)
      if (
        type(no[1]!) === component ||
        (cap(no[1]!) === 'Elemental' && elemental.includes(component))
      )
        components.delete(component);
}

/** A qualitative projection, never a numeric replacement for the engine. The skill
 * profile already resolved intrinsic splits. All global gains read the same inputs. */
export function supportContext(
  base: Profile,
  linked: SkillRecord[],
  encounter: Encounter,
  requested: SupportGoal = 'infer',
  pieces: ConceptEvidence[] = equippedPieces(base.draft),
  limits: Constraints = {},
) {
  const level = base.statSet?.levels.find((row) => row.level === base.group.level);
  const active = {
    id: base.skill.id,
    name: base.skill.name,
    kind: 'skill' as const,
    lines: [...(base.statSet?.staticLines ?? []), ...(level?.statLines ?? [])].map((row) =>
      clean(row.text),
    ),
  };
  const exact = linked.flatMap((row) => {
    const m = base.group.supportMetadata?.[row.id];
    if (!m || !resolvedLink(row, m)) return [];
    return [
      {
        id: row.id,
        kind: 'skill' as const,
        name: row.name,
        lines: supportRows(row, m.level, m.statSetId, m.quality).map((v) => clean(v.text)),
      },
    ];
  });
  // A pin represents an intended source. It cannot activate an unlinked support
  // or grant a second skill's effects to this exact part.
  const gear = pieces.filter((p) => p.kind === 'item');
  const passives = pieces.filter((p) => p.kind === 'passive');
  const sources = [...gear, ...passives, active, ...exact];
  const lines = sources.flatMap((piece) => piece.lines.map((line) => ({ line, piece })));
  const goal =
    requested === 'infer' ? inferSupportGoal([...gear, ...passives, ...exact], base) : requested;
  const multi = goal === 'chaos-ailments' || goal === 'ailments';
  const inputs = new Set(base.components),
    components = new Set(inputs);
  const out = new Map<DamageType, number>(),
    gains = new Set<DamageType>();
  const facts: string[] = [],
    blocked: string[] = [],
    warnings: string[] = distinct(pieces.map((piece) => piece.warning ?? ''));
  // Preserve all capable damage types. An ordinary Lightning hit may Shock, but
  // it does not give a Chaos hit the same permission, or add a second Shock.
  const permission = new Map<string, string>();
  const byInput = new Map<DamageType, Map<string, string>>();
  const permit = (input: DamageType, state: string, source: string) => {
    if (bans.has(state) || !components.has(input)) return;
    const entries = byInput.get(input) ?? new Map<string, string>();
    if (!entries.has(state)) entries.set(state, source);
    byInput.set(input, entries);
    if (!permission.has(state)) permission.set(state, source);
  };
  const bans = new Map<string, string>();
  const playerHit =
    base.hit &&
    !base.minion &&
    !base.dot &&
    !['Totem', 'Trap', 'Mine', 'Proxy', 'UsedByProxy'].some((key) => base.types.has(key));
  if (playerHit)
    for (const { line, piece } of lines) {
      const convert = converts.exec(line);
      if (convert && (piece.kind === 'item' || piece.kind === 'passive')) {
        const dest = type(convert[3]!)!;
        for (const input of inputs) {
          if (
            input === dest ||
            !(convert[2] === input || (convert[2] === 'Elemental' && elemental.includes(input)))
          )
            continue;
          out.set(input, (out.get(input) ?? 0) + Number(convert[1]));
          gains.add(dest);
          facts.push(
            piece.name +
              ' converts ' +
              convert[1] +
              '% of ' +
              input +
              ' hit damage to ' +
              dest +
              '.',
          );
        }
      }
      const add = extraFrom(line);
      if (
        add &&
        inputs.size &&
        (!add.attack || base.attack) &&
        (!add.input || inputs.has(add.input))
      )
        gains.add(add.output);
    }
  for (const [from, total] of out) {
    if (total >= 100) components.delete(from);
    if (total > 100)
      warnings.push(
        'Overlapping conversions of ' + from + ' require a separate split calculation.',
      );
  }
  for (const to of gains) components.add(to);
  for (const { piece, line } of lines) {
    suppressDamage(components, line);
    for (const state of prevention(line.toLowerCase())) bans.set(state, piece.name);
  }
  for (const key of limits.forbid ?? [])
    bans.set(key.split(':').at(-1)!.toLowerCase(), 'Your limits');
  if (playerHit) {
    permit('Fire', 'ignite', 'Fire hit');
    permit('Cold', 'chill', 'Cold hit');
    permit('Cold', 'freeze', 'Cold hit');
    permit('Lightning', 'shock', 'Lightning hit');
    for (const { piece, line } of lines) {
      const grant = contributionOf(line, piece.kind === 'skill' && piece.id !== active.id);
      if (grant) permit(type(grant.input)!, grant.state, piece.name);
    }
  }
  const route =
    goal === 'chaos-ailments' ? (byInput.get('Chaos') ?? new Map<string, string>()) : permission;
  const missingInput = goal === 'chaos-ailments' && !components.has('Chaos');
  const profile: Profile = {
    ...base,
    components,
    gainInputs: inputs,
    permissions: new Set(permission.keys()),
  };
  const reward = lines.find((row) => payoff.test(row.line));
  if (multi) {
    if (!playerHit)
      warnings.push('Resolve a player hit for this exact part before counting ailments.');
    if (missingInput) warnings.push('A Chaos hit still needs a source.');
    if (goal === 'chaos-ailments' && route.size)
      facts.push(
        'From Chaos · ' +
          [...route].map(([state, from]) => cap(state) + ' via ' + from).join(' · ') +
          '.',
      );
    if (
      permission.size &&
      (route === permission ||
        [...permission].some(([state, source]) => route.get(state) !== source))
    )
      facts.push(
        [...permission].map(([state, from]) => cap(state) + ' via ' + from).join(' · ') + '.',
      );
    if (reward)
      facts.push(
        reward.piece.name +
          ' rewards distinct elemental ailments you inflict on the same enemy. They must overlap.',
      );
    if (elements.every((state) => bans.has(state)))
      blocked.push(
        'All elemental ailments are blocked by ' + distinct([...bans.values()]).join(', ') + '.',
      );
    if (limits.encounter === 'boss')
      warnings.push(
        'Boss thresholds, application and overlap remain unproven. Check duration and reapplication.',
      );
  }
  if (goal === 'direct-lightning' && !components.has('Lightning')) {
    const converted = (out.get('Lightning') ?? 0) >= 100;
    const message = converted
      ? 'All source Lightning is converted. Direct Lightning scaling needs a remaining Lightning hit.'
      : 'No Lightning hit has been established for this part.';
    (converted ? blocked : warnings).push(message);
  }
  return {
    base,
    profile,
    pieces,
    sources,
    permission,
    byInput,
    route,
    missingInput,
    bans,
    linked,
    encounter,
    goal,
    multi,
    limits,
    playerHit,
    facts: distinct(facts),
    blocked,
    warnings,
  };
}
export type SupportContext = ReturnType<typeof supportContext>;

/** Describe what has to change for a candidate and what a second gem could supply.
 * Match complete primary clauses, excluding charges, unrelated casts and beneficiaries. */
export function supportMechanisms(support: SkillRecord, context: SupportContext) {
  const { profile, route: permission, bans, multi, goal, limits } = context;
  const unlocks: string[] = [],
    scales: string[] = [],
    needs: string[] = [],
    supplies: string[] = [];
  const inactive: string[] = [],
    conflicts: string[] = [],
    conditions: string[] = [];
  const grants: { line: string; state: string; input: DamageType }[] = [];
  const rows = supportRows(support);
  const available = new Set(profile.components);
  const inputs = profile.gainInputs ?? available;
  for (const row of rows) {
    const gain = extraFrom(clean(row.text));
    if (gain && context.playerHit && (!gain.attack || profile.attack)) {
      if (gain.input && !inputs.has(gain.input))
        inactive.push(
          'Requires ' + gain.input + ' damage before global conversion. ' + clean(row.text),
        );
      else if (inputs.size && !available.has(gain.output)) {
        available.add(gain.output);
      }
    }
  }
  // Apply the same post-gain restrictions as a linked support.
  for (const row of rows) suppressDamage(available, clean(row.text));
  for (const damage of available)
    if (!profile.components.has(damage)) supplies.push('hit:' + damage);
  const surviving = new Map<string, string>();
  for (const [input, states] of context.byInput)
    if (available.has(input) && (goal !== 'chaos-ailments' || input === 'Chaos'))
      for (const [state, source] of states) surviving.set(state, source);
  if (limits.exclude?.includes('support:' + support.id))
    conflicts.push('Excluded from this concept.');
  for (const row of rows) {
    const line = clean(row.text);
    const prevented = prevention(line.toLowerCase()).filter((e) =>
      elements.some((state) => state === e),
    );
    if (multi && prevented.length) {
      const lost = prevented.filter((effect) => surviving.has(effect));
      if (prevented.length === elements.length || (lost.length && surviving.size - lost.length < 2))
        conflicts.push('Breaks this ailment route. ' + line);
      else if (lost.length)
        conditions.push('Loses ' + lost.map(cap).join(' and ') + '. Check the remaining overlap.');
    }
    if (goal === 'chaos-ailments' && /^Supported Skills deal no Chaos Damage$/i.test(line))
      conflicts.push('Removes the required Chaos hit. ' + line);
    if (
      goal === 'direct-lightning' &&
      /^Supported Skills deal no (Lightning|Elemental) Damage$/i.test(line)
    )
      conflicts.push('Removes the required Lightning hit. ' + line);
  }
  for (const row of rows) {
    const line = clean(row.text);
    const grant = contributionOf(line, true, row.sourceIds, row.valuesById);
    if (grant && context.playerHit) {
      const input = type(grant.input)!;
      const state = grant.state;
      if (goal === 'chaos-ailments' && input !== 'Chaos') {
        inactive.push(line + ' This uses ' + input + ' damage. The selected goal requires Chaos.');
        continue;
      }
      if (bans.has(state)) {
        conflicts.push(bans.get(state) + ' prevents ' + cap(state) + '.');
        continue;
      }
      if (!available.has(input)) {
        needs.push('hit:' + input);
        inactive.push(cap(state) + ' requires a ' + input + ' hit.');
        continue;
      }
      if (surviving.has(state)) {
        inactive.push(
          cap(state) +
            ' is already supplied by ' +
            surviving.get(state) +
            '. It cannot count twice.',
        );
        continue;
      }
      grants.push({ line, state, input });
      supplies.push('can:' + state);
      unlocks.push(state);
      continue;
    }
    const effect = controlRule(line.toLowerCase());
    if (
      effect?.kind === 'scale' &&
      !effect.negative &&
      elements.some((key) => key === effect.effect)
    ) {
      if (bans.has(effect.effect))
        inactive.push(cap(effect.effect) + ' is blocked by ' + bans.get(effect.effect) + '.');
      else if (surviving.has(effect.effect)) scales.push(effect.effect);
      else needs.push('can:' + effect.effect);
    }
  }
  if (goal === 'ailments' && permission.size && !surviving.size && !grants.length)
    conflicts.push('Removes every damage component that can inflict an ailment for this goal.');
  return {
    grants,
    unlocks,
    scales: distinct(scales),
    needs: distinct(needs),
    supplies: distinct(supplies),
    inactive: distinct(inactive),
    conflicts: distinct(conflicts),
    conditions: distinct(conditions),
  };
}
