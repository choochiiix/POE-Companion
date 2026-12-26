import type {
  Concept,
  Entity,
  Index,
  Query,
  Step,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import { factLabel, titleCase } from '../../../../../calculation-engine/poe2/discovery/labels.ts';
import { unique } from '../../../../../calculation-engine/poe2/discovery/index.ts';
import { factName } from './explorer-model.ts';

const phrases: Record<string, string> = {
  'hit:attack': 'Attack hit',
  'hit:spell': 'Spell hit',
  'hit:melee': 'Melee hit',
  'hit:strike': 'Strike hit',
  'attack:final-strike-enabled': 'Final Strike access',
  'event:third-quick-use': 'Third quick use',
  'hit:triggered': 'Triggered hit',
  'used:self': 'Self-use',
  'hit:quarterstaff': 'Quarterstaff hit',
  'equipment:body-armour:normal': 'Normal body armour',
  'equipment:body-armour': 'Body armour',
  'damage:hit': 'Hit classification',
  'self:fire': 'Self Fire damage',
  'damage:dot': 'Damage over time',
  'hit:sand-disk-of-the-dunes': 'Sand Disk hit',
  'event:sand-disk-created': 'Sand Disk creation',
  'event:heavy-stun': 'Heavy Stun',
  'state:ignite': 'Ignite',
  'inflict:wind-blade': 'Wind Blade',
  'payoff:ailments': 'Enemy damage taken',
  'payoff:player-ailments': 'Your damage',
  'can:shock': 'Shock chance',
  'can:ignite': 'Ignite magnitude',
  'can:freeze': 'Freeze buildup',
  'can:electrocute': 'Electrocute buildup',
  'can:chill': 'Chill magnitude',
  'trigger:fire': 'Fire spell trigger',
  'trigger:eruption': 'Eruption trigger',
  'energy:fire-spell-on-hit': 'Energy gain',
  'energy:fire-spell-on-hit:filled': 'Energy threshold',
  'energy:fire-spell-on-hit:max': 'Maximum Energy',
  'payload:fire': 'Fire payload',
  'payload:fire:base-cast-time': 'Base cast time',
  'active:fire-spell-on-hit': 'Active trigger',
  'skill:fire-spell-on-hit': 'Granted trigger',
  'mitigation:fire:resistance': 'Fire resistance',
  'mitigation:fire:hit:armour': 'Armour against Fire hits',
  'mitigation:elemental:hit': 'Armour against elemental hits',
  'defence:resistance:fire': 'Fire resistance',
  'resource:sacrificial-flame:stack': 'Sacrificial Flame',
  'scale:attack-area-per-intelligence': 'Attack area',
  'scale:attack-speed-per-dexterity': 'Attack speed',
  'scale:weapon-damage-per-strength': 'Weapon damage',
  'attack:final-strike-repeat': 'Repeated Final Strike',
  'constraint:body-armour:normal-only': 'Normal chest only',
  'passive:connected-notable:allocated': 'Connected notable',
  'recovery:life:regen': 'Life regeneration',
  'recovery:life:event': 'Life recovery',
  'armour:base': 'Base Armour',
  'attack:final-strike': 'Final Strike',
  'passive:9988': 'Smith’s Masterwork allocation',
};
export function shortFact(key: string): string {
  if (Object.hasOwn(phrases, key)) return phrases[key]!;
  if (key.startsWith('weapon:')) return titleCase(key.slice(7).replaceAll('-', ' '));
  if (key.startsWith('state:')) return titleCase(key.slice(6));
  if (/^hit:(?:physical|cold|chaos|fire|lightning)$/.test(key))
    return titleCase(key.slice(4)) + ' hit';
  return factName(key);
}
export const terms = (items: string[]) =>
  new Intl.ListFormat('en', { style: 'long' }).format(unique(items));
export function traceEntities(index: Index, c: Concept) {
  return unique([...c.steps.map((s) => s.rule.entity), ...c.pieces]).flatMap(
    (id) => index.byId.get(id) ?? [],
  );
}
export function statusOf(c: Concept, query: Query) {
  if (c.conflicts.length) return 'Conflict';
  if (c.steps.some((s) => s.state === 'assumed') || query.assume?.length)
    return 'Assumption in use';
  if (c.steps.some((s) => s.state === 'conditional') || c.missing.length) return 'Conditional';
  if (c.gaps.length && c.steps.some((s) => s.rule.mapping === 'partial')) return 'Experimental';
  if (!c.steps.length) return 'Unknown';
  if (c.setupGaps?.length) return 'Check setup';
  return 'Rule verified';
}
export function roleOf(c: Concept, e: Entity) {
  const matches = c.steps.filter((s) => s.rule.entity === e.id);
  if (!matches.length) return 'Outside this proof';
  const roles = matches.filter((s) => !['requires', 'enables'].includes(s.rule.effect));
  return unique((roles.length ? roles : matches).map((s) => shortFact(s.rule.gives))).join(' · ');
}
export function highlight(c: Concept, q: Query, index: Index) {
  const all = traceEntities(index, c);
  const additions = all.filter((e) => !q.seeds.includes(e.id) && !q.locked?.includes(e.id));
  const candidates = additions.length ? additions : all;
  if (c.target === 'trigger:fire') {
    const driver = candidates.find((e) =>
      c.steps.some((s) => s.rule.entity === e.id && s.rule.gives === 'hit:melee'),
    );
    const spell = candidates.find((e) =>
      c.steps.some((s) => s.rule.entity === e.id && s.rule.gives === 'payload:fire'),
    );
    if (driver || spell) return driver ?? spell;
  }
  const bridge = candidates.find((e) =>
    c.steps.some(({ rule: r }) => r.entity === e.id && !r.origin && r.gives.startsWith('can:')),
  );
  return (
    bridge ??
    candidates.find((e) =>
      c.steps.some(({ rule: r }) => r.entity === e.id && r.gives === c.target),
    ) ??
    candidates[0]
  );
}
export function describe(index: Index, c: Concept, q: Query) {
  const root = [...c.steps].reverse().find((s) => s.rule.gives === c.target) ?? c.steps.at(-1);
  const name = (s: Step) => index.byId.get(s.rule.entity)?.name ?? s.rule.entity;
  const converts = c.steps.find((s) => s.rule.effect === 'converts');
  const states = c.steps
    .filter((s) => s.rule.gives.startsWith('can:'))
    .sort(
      (a, b) =>
        Number(b.rule.entity === converts?.rule.entity) -
        Number(a.rule.entity === converts?.rule.entity),
    );
  const types = unique(states.map((s) => s.rule.scope?.damage).filter((v): v is string => !!v));
  const ailments = unique(states.map((s) => titleCase(s.rule.gives.slice(4))));
  const attack =
    c.steps.find((s) => s.rule.gives === 'hit:melee') ??
    c.steps.find((s) => s.rule.gives === 'hit:strike');
  const payload = c.steps.find((s) => s.rule.gives === 'payload:fire');
  const equipment = c.steps.find(
    (s) => s.rule.family === 'drawback' && /^(?:self|loss):/.test(s.rule.gives),
  );
  const armoured = c.steps.some((s) => s.missing.includes('damage:hit'));
  let title = c.headline;
  let body = '';
  let caveat = c.missing[0]
    ? factName(c.missing[0])
    : (c.gaps[0] ?? 'Only a matching calculation can establish a numerical change.');
  if (q.mode === 'remove') {
    title = c.headline.split(' · ')[0]!;
    const stable = c.lost?.length
      ? 'Lost capabilities · ' + terms(c.lost.map(shortFact)) + '.'
      : '';
    const potential = c.lostPossible?.length
      ? 'Conditional paths lost · ' + terms(c.lostPossible.map(shortFact)) + '.'
      : '';
    body =
      [stable, potential].filter(Boolean).join(' ') ||
      'The remaining pieces still supply the established effects.';
    const others = c.surviving?.length
      ? 'Another source still supplies ' + terms(c.surviving.map(shortFact)) + '.'
      : '';
    const added = c.newMissing?.length
      ? 'Now required · ' + terms(c.newMissing.map(factName)) + '.'
      : '';
    const kept = c.facts.filter((f) => f.startsWith('can:'));
    caveat =
      [others, added, ...(c.newLimits ?? [])].filter(Boolean).join(' ') ||
      (kept.length
        ? 'Still available · ' +
          terms(kept.map(shortFact)) +
          '. Actual application remains conditional.'
        : 'The diagram below uses only the remaining pieces.');
  } else if (root?.rule.count && ailments.length > 1) {
    const type = types.length === 1 ? titleCase(types[0]!) : 'your';
    title = terms(ailments) + ' from ' + type + ' hits';
    const groups = unique(states.map((s) => s.rule.entity)).map((id) => {
      const supplying = states.filter((s) => s.rule.entity === id);
      const first = supplying[0]!;
      const source = name(first);
      const grant = terms(supplying.map((s) => shortFact(s.rule.gives)));
      const target = first.rule.scope?.damage;
      if (converts?.rule.entity === id && converts.rule.scope?.damage === target) {
        return (
          source +
          ' converts ' +
          (converts.rule.conversion ?? '') +
          '% of ' +
          titleCase(converts.rule.scope?.source ?? '') +
          ' damage to ' +
          titleCase(target ?? '') +
          ' and enables ' +
          grant +
          '.'
        );
      }
      if (supplying.every((s) => shortFact(s.rule.gives).endsWith(' buildup'))) {
        const damage = titleCase(target ?? '');
        return (
          source +
          ' lets ' +
          (damage ? damage + ' ' : '') +
          (first.rule.scope?.supported ? 'hits with the supported skill' : 'hits') +
          ' build ' +
          terms(supplying.map((s) => titleCase(s.rule.gives.slice(4)))) +
          '.'
        );
      }
      if (first.rule.origin)
        return (
          source +
          ' can build ' +
          terms(supplying.map((s) => titleCase(s.rule.gives.slice(4)))) +
          ' through ' +
          titleCase(target ?? '') +
          ' hits.'
        );
      return (
        source + ' adds ' + grant + (first.rule.scope?.supported ? ' on supported hits' : '') + '.'
      );
    });
    const payoff =
      root.rule.gives === 'payoff:ailments'
        ? ' makes the enemy take increased damage per type you inflict.'
        : ' increases your damage per type on the enemy.';
    const weapon = c.steps.find(
      (s) => s.rule.gives.startsWith('weapon:') && s.rule.gives !== 'weapon:off-hand',
    );
    const prerequisite =
      weapon &&
      converts &&
      weapon.rule.entity !== converts.rule.entity &&
      index.byId.get(converts.rule.entity)?.kind === 'skill'
        ? name(weapon) +
          ' supplies the ' +
          shortFact(weapon.rule.gives).toLowerCase() +
          ' for ' +
          name(converts) +
          '. '
        : '';
    body = prerequisite + groups.join(' ') + ' ' + name(root) + payoff;
    caveat =
      q.encounter === 'boss'
        ? 'Check the boss’s thresholds and overlapping durations. No uptime is guaranteed.'
        : 'Each ailment must land and overlap on the same enemy.';
  } else if (root?.rule.effect === 'mitigates' || (equipment && root?.rule.family === 'recovery')) {
    title = shortFact(c.target) + ' with ' + name(root!);
    const armour = c.steps.find((s) => s.rule.gives === 'equipment:body-armour:normal');
    const grant = c.steps.find(
      (s) =>
        s.rule.gives.startsWith('passive:') &&
        s.rule.effect === 'enables' &&
        s.rule.needs?.includes('constraint:body-armour:normal-only'),
    );
    body =
      (equipment ? name(equipment) + ' · ' + equipment.rule.summary.replace(/\.?$/, '. ') : '') +
      (grant && armour
        ? name(grant) + ' requires a Normal chest such as ' + name(armour) + '. '
        : '') +
      root!.rule.summary.replace(/\.?$/, '.');
    caveat = armoured
      ? 'The source does not establish a hit. Armour remains conditional.'
      : equipment?.rule.gives.startsWith('loss:')
        ? 'Resource loss cannot be reduced by Armour or resistances. Check the recovery rate and timing.'
        : root?.rule.gives === 'mitigation:chaos:over-time'
          ? 'Compare your Chaos Resistance with its cap. No reduction is assumed.'
          : 'Actual damage and sustainable recovery are unresolved.';
  } else if (root && ['event:sand-disk-created', 'hit:sand-disk-of-the-dunes'].includes(c.target)) {
    const event = c.steps.find((s) => s.rule.gives === 'event:heavy-stun');
    const grant = c.steps.find((s) => s.rule.gives === 'grant:triggered-sand-disk');
    title = event
      ? 'Trigger a Sand Disk with ' + name(event)
      : 'Find a Heavy Stun to trigger a Sand Disk';
    body = [
      event?.rule.summary,
      grant?.rule.summary,
      name(root) + ' creates a Sand Disk on Heavy Stun.',
    ]
      .filter(Boolean)
      .join(' ');
    caveat =
      'This disk cannot Stun. You need another Heavy Stun from an outside source for each activation.';
  } else if (root?.rule.effect === 'triggers') {
    title = factLabel(c.target) + (attack ? ' with ' + name(attack) : '');
    if (c.target === 'trigger:fire') {
      const grant = c.steps.find((s) => s.rule.gives === 'skill:fire-spell-on-hit');
      body =
        (grant
          ? name(grant) + ' grants ' + name(root) + '. '
          : 'Find a source of ' + name(root) + '. ') +
        (attack ? 'Melee hits with ' + name(attack) : 'A melee attack hit') +
        ' can build Energy. ' +
        (payload
          ? 'Socket ' + name(payload) + ' and reach maximum Energy to trigger it.'
          : 'Choose an eligible Fire spell to set the Energy threshold.');
      caveat =
        'One hit can fall short. Enemy Power and the hit’s share of the ailment threshold affect Energy gain.';
    } else if (c.target === 'trigger:eruption') {
      const setup = c.steps.find(
        (s) => s.rule.gives === 'state:ignite' && s.rule.effect === 'inflicts',
      );
      body =
        (setup
          ? name(setup) +
            ' can Ignite the target' +
            (setup.rule.scope?.event === 'presence' ? ' in your Presence. ' : '. ')
          : '') + root.rule.summary;
      caveat = 'Use the Strike yourself. The target must already be Ignited when the hit lands.';
    }
  } else if (c.steps.some((s) => s.rule.gives.startsWith('charge:')) && root) {
    const charge = c.steps.find(
      (s) => s.rule.effect === 'generates' && s.rule.gives.endsWith(':available'),
    );
    const spend = c.steps.find(
      (s) => s.rule.effect === 'consumes' && s.rule.gives.endsWith(':spent'),
    );
    if (charge && spend) {
      const kind = titleCase(charge.rule.gives.split(':')[1]!);
      title = name(charge) + ' supplies ' + kind + ' Charges for ' + name(spend);
      body = unique([charge.rule.summary, root.rule.summary])
        .map((text) => text.replace(/\s+/g, ' ').replace(/\.?$/, '.'))
        .join(' ');
      caveat =
        'The charge must be available at the time of use. Check generation, cost and cooldown before relying on repeats.';
    }
  } else if (q.mode === 'scaling') {
    const investments = unique(
      c.steps.flatMap((s) =>
        s.rule.threshold?.key.startsWith('attribute:') ? [s.rule.threshold.key] : [],
      ),
    );
    if (investments.length) {
      const paths = c.steps.filter(
        (s) => s.rule.threshold && investments.includes(s.rule.threshold.key),
      );
      title =
        'Scale ' +
        terms(paths.map((s) => shortFact(s.rule.gives).toLowerCase())) +
        ' with ' +
        terms(investments.map(factLabel));
      body = unique(
        paths.map(
          (s) =>
            (s.rule.summary.startsWith(name(s)) ? '' : name(s) + ' · ') +
            s.rule.summary.replace(/\.?$/, '.'),
        ),
      ).join(' ');
      const driver = c.steps.find((s) => s.rule.gives === 'hit:attack');
      const weapon = c.steps.find(
        (s) => s.rule.gives.startsWith('weapon:') && s.rule.effect === 'enables',
      );
      if (driver)
        body +=
          ' ' +
          name(driver) +
          (weapon
            ? ' attacks with the ' + shortFact(weapon.rule.gives).toLowerCase()
            : ' supplies the attack') +
          '.';
      caveat =
        'Each effect uses its own threshold. Check the next breakpoint before investing more.';
    }
  }
  if (!body) {
    const summaries = unique(
      c.steps
        .filter((s) => s.rule.effect !== 'requires' && s.rule.family !== 'delivery')
        .map((s) => s.rule.summary),
    );
    body =
      summaries
        .filter((s) => s.replace(/\.$/, '') !== title)
        .slice(-3)
        .join(' ') ||
      root?.rule.summary ||
      'The available evidence is incomplete.';
  }
  return {
    title,
    body,
    caveat,
    role:
      q.mode === 'remove'
        ? 'Capability changes'
        : root
          ? shortFact(c.target)
          : 'Capability changes',
  };
}

/** Keep the individual rule evidence intact. Combine identical warnings in
 * the overview so the player can see the remaining decisions at a glance. */
export function groupCaveats(warnings: string[]) {
  const names: string[] = [];
  const rest: string[] = [];
  for (const warning of unique(warnings)) {
    const match =
      /^Contribution alone gives no guaranteed (Ignite|Chill|Freeze|Shock|Electrocute) or sustained uptime\.$/.exec(
        warning,
      );
    if (match) names.push(match[1]!);
    else rest.push(warning);
  }
  if (names.length)
    rest.unshift(
      'A hit can contribute to ' +
        terms(names) +
        '. Infliction and uptime still depend on the target and damage dealt.',
    );
  return rest;
}
