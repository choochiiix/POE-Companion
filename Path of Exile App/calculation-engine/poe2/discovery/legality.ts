import type { Entity, Index, Query, Validation } from './types.ts';
import { accessKey, accessWarning } from './grants.ts';
import { explicitAffixHost } from './affixes.ts';
import { unique } from './index.ts';
import { restrictionFit } from './weapons.ts';
import { weaponName } from './labels.ts';

function equipmentSlots(e: Entity, q: Query) {
  const grantedThirdRing = q.facts?.includes('passive:34785') ?? false;
  const declared = e.allowedSlots?.length ? e.allowedSlots : undefined;
  const slot = weaponName(e.slot ?? '');
  const ring = slot === 'ring' || declared?.some(value => value === 'ring-one' || value === 'ring-two' || value === 'ring-three');
  if (ring) {
    const slots = declared?.filter(value => value !== 'ring-three') ?? ['ring-one', 'ring-two'];
    return grantedThirdRing ? [...slots, 'ring-three'] : slots;
  }
  if (declared) return declared;
  if (e.weapon) return ['main-hand'];
  if (['quiver', 'shield', 'focus', 'buckler'].includes(slot)) return ['off-hand'];
  return slot ? [slot] : [];
}

/** Reassign flexible occupants along an augmenting path. The order of the
 * input IDs cannot turn a feasible ring or weapon assignment into a collision. */
function place(
  occupied: Map<string, Entity>,
  allowed: Map<string, string[]>,
  e: Entity,
  seen = new Set<string>(),
): boolean {
  const slots = allowed.get(e.id) ?? [];
  for (const slot of slots)
    if (!seen.has(slot) && !occupied.has(slot)) {
      occupied.set(slot, e);
      return true;
    }
  for (const slot of slots) {
    if (seen.has(slot)) continue;
    seen.add(slot);
    const other = occupied.get(slot);
    if (other && place(occupied, allowed, other, seen)) {
      occupied.set(slot, e);
      return true;
    }
  }
  return false;
}

/** The graph checks source constraints before expansion. Build-specific validators
 * may reject additional cases. Absence of a proof of legality remains a gap. */
export function assess(index: Index, pieces: Entity[], q: Query): Validation {
  const conflicts: string[] = [],
    gaps: string[] = [],
    costs: string[] = [];
  const occupied = new Map<string, Entity>();
  const allowed = new Map<string, string[]>();
  const choices = new Map<string, Entity>();
  const supports = pieces.filter((e) => e.kind === 'support');
  const skills = pieces.filter((e) => e.kind === 'skill');
  const gear = pieces.filter((e) => e.kind === 'unique' || e.kind === 'base');
  const chosenClass = unique(
    [q.className, ...pieces.map((e) => e.className)].filter((x): x is string => !!x),
  );
  const asc = unique(
    [q.ascendancy, ...pieces.map((e) => e.ascendancy)].filter((x): x is string => !!x),
  );
  if (chosenClass.length > 1) conflicts.push('Incompatible classes · ' + chosenClass.join(' / '));
  if (asc.length > 1) conflicts.push('Only one ascendancy can be selected · ' + asc.join(' / '));
  for (const e of pieces) {
    if (e.issues?.length) gaps.push(...e.issues);
    if (e.selectable === false)
      gaps.push(
        e.name + ' is a historical or non-selectable source. It cannot be staged as current.',
      );
    if (
      e.kind === 'unique' &&
      !e.clauses.some((c) => !c.id.endsWith(':identity') && !c.noise) &&
      !e.grants?.length
    )
      gaps.push(
        e.name +
          ' has no delivered modifiers or granted skills. The source cannot prove a grant or interaction.',
      );
    if (
      e.kind === 'passive' &&
      pieces.some((p) => p.kind === 'passive' && p.id !== e.id && p.rawId === e.rawId)
    )
      conflicts.push('Choose one passive variant for ' + e.name + '.');
    if (q.disabled?.includes(e.id))
      conflicts.push(e.name + ' is disabled and cannot provide an effect.');
    if (q.exclude?.includes(e.id)) conflicts.push(e.name + ' is both required and excluded.');
    if (e.kind === 'unique' && pieces.some((p) => p.id !== e.id && p.rawId === e.rawId))
      conflicts.push('Choose one version of ' + e.name + '.');
    if (e.choice) {
      const other = choices.get(e.choice);
      if (other) conflicts.push(e.name + ' and ' + other.name + ' are mutually exclusive choices.');
      else choices.set(e.choice, e);
    }
    if (e.kind !== 'affix' && e.level && q.level !== undefined && e.level > q.level)
      conflicts.push(e.name + ' requires level ' + e.level + ' (available ' + q.level + ').');
    for (const [key, value] of Object.entries(e.requirements ?? {})) {
      if (!value) continue;
      const available = key === 'level' ? q.level : q.values?.['attribute:' + key];
      if (available === undefined)
        gaps.push(
          e.name +
            ' requires ' +
            (key === 'level'
              ? 'level ' + value
              : value + ' ' + key.charAt(0).toUpperCase() + key.slice(1)) +
            '.',
        );
      else if (available < value)
        conflicts.push(e.name + ' needs ' + value + ' ' + key + ' (available ' + available + ').');
    }
  }
  for (const e of gear.sort((a, b) => equipmentSlots(a, q).length - equipmentSlots(b, q).length)) {
    const slots = equipmentSlots(e, q);
    // A Jewel occupies a socket, outside the character's wearable slots.
    // Keep it in the hypothesis without promising an empty socket.
    if (slots.length === 1 && slots[0] === 'jewel') {
      costs.push(e.name + ' needs a compatible Jewel Socket.');
      gaps.push('Check that the Jewel Socket is available and which Jewel would be replaced.');
      continue;
    }
    if (!slots.length) {
      gaps.push('No verified slot for ' + e.name + '.');
      continue;
    }
    const locked = q.locked?.includes(e.id);
    const fixed = q.fixedSlots?.[e.id];
    const available = slots.filter(
      (s) => (!fixed || fixed === s) && (locked || !q.openSlots || q.openSlots.includes(s)),
    );
    allowed.set(e.id, available);
    if (!available.length) {
      conflicts.push('No open ' + slots.join(' or ') + ' slot for ' + e.name + '.');
      continue;
    }
    if (!place(occupied, allowed, e)) {
      conflicts.push(
        e.name +
          ' competes with ' +
          occupied.get(available[0]!)?.name +
          ' for ' +
          available.join(' or ') +
          '.',
      );
      continue;
    }
  }
  for (const [fit, e] of occupied) {
    if (!q.active?.includes(e.id))
      costs.push(e.name + ' occupies the ' + fit.replaceAll('-', ' ') + ' slot.');
    for (const c of e.clauses)
      if (
        /^(?:\d+|\(\d+-\d+\))% (?:reduced|less) (?:Attack Speed|Cast Speed|Movement Speed|Duration .+)$/.test(
          c.text,
        )
      )
        costs.push(c.text);
  }
  const main = occupied.get('main-hand'),
    off = occupied.get('off-hand');
  const body = occupied.get('body-armour');
  const augments = pieces.filter(
    (e) =>
      e.kind === 'augment' &&
      !q.facts?.some((f) => f.startsWith('augment:socket:') && f.endsWith(':' + e.rawId)),
  );
  const affixes = pieces.filter((e) => e.kind === 'affix');
  if (augments.length) {
    if (q.augmentSockets !== undefined && augments.length > q.augmentSockets)
      conflicts.push('There are too few open item sockets for the proposed augments.');
    costs.push(
      augments.length +
        ' compatible item socket' +
        (augments.length === 1 ? '' : 's') +
        ' required.',
    );
    gaps.push(
      'Verify each augment’s target item, socket and any bonded modifier before counting its effect.',
    );
  }
  for (const host of q.socketHosts ?? []) {
    if (!occupied.has(host.slot) || occupied.get(host.slot)?.id !== host.host || host.set !== q.set)
      continue;
    const occupants = host.occupants.filter((row) => pieces.some((e) => e.id === row.id));
    if (occupants.length)
      costs.push(
        occupied.get(host.slot)!.name +
          ' · ' +
          occupants.length +
          ' of ' +
          host.capacity +
          ' sockets used by ' +
          occupants.map((row) => index.byId.get(row.id)?.name).join(', ') +
          '.',
      );
  }
  if (affixes.length)
    gaps.push('Check available affix space, item level and mod group on an eligible item.');
  const restrictions = pieces.flatMap((e) => index.byEntity.get(e.id) ?? []);
  if (
    body &&
    body.kind === 'unique' &&
    restrictions.some((r) => r.forbids?.includes('equipment:body-armour:unique'))
  ) {
    conflicts.push(body.name + ' is Unique. The selected passive permits only Normal body armour.');
  }
  if (
    body &&
    affixes.length &&
    explicitAffixHost(pieces, q.seeds)?.id === body.id &&
    (q.facts?.includes('equipment:body-armour:normal') ||
      restrictions.some((r) => r.gives === 'constraint:body-armour:normal-only'))
  ) {
    conflicts.push(
      'Adding a prefix or suffix to ' +
        body.name +
        ' would make the body armour non-Normal. Keep it unmodified or drop the Normal-only requirement.',
    );
  }
  for (const rule of restrictions)
    if (rule.forbids?.some((f) => q.facts?.includes(f)))
      conflicts.push(rule.summary + ' The supplied condition conflicts with this effect.');
  if (
    pieces.filter(
      (e) =>
        e.kind === 'passive' &&
        e.ascendancy === 'Master at Arms' &&
        e.tags?.includes('weapon mastery'),
    ).length > 1
  )
    conflicts.push('Manifold Master allows only one free Weapon Mastery for this weapon set.');
  const mastery = pieces.find((e) => e.tags?.includes('weapon mastery'));
  if (mastery && !pieces.some((e) => e.rawId === '50042') && !q.facts?.includes('passive:50042'))
    gaps.push('Allocate Manifold Master and choose one free Weapon Mastery for this set.');
  const weapon = main?.weapon ? weaponName(main.weapon) : undefined;
  const quiver = off?.slot?.toLowerCase() === 'quiver' || off?.tags?.includes('quiver');
  if (quiver && !main) gaps.push('Equip a bow to use the quiver.');
  if (quiver && weapon && weapon !== 'bow')
    conflicts.push('A quiver needs a bow. ' + main!.name + ' is a ' + weapon + '.');
  if (
    !quiver &&
    off &&
    main &&
    (main.tags?.some((t) => /^two[ _-]?hand/.test(t)) ||
      weapon === 'bow' ||
      weapon === 'quarterstaff' ||
      weapon === 'crossbow' ||
      weapon === 'staff' ||
      weapon?.startsWith('two-hand-'))
  )
    conflicts.push(main.name + ' occupies both hands and cannot pair with ' + off.name + '.');
  const constrained = skills.filter(
    (e) => e.manual && e.types?.includes('Attack') && e.weapons?.length,
  );
  for (let i = 0; i < constrained.length; i++) {
    const current = constrained[i]!;
    for (const other of constrained.slice(i + 1)) {
      if (
        current.weapons!.every((w) => restrictionFit(other.weapons!, w) === 'no') &&
        other.weapons!.every((w) => restrictionFit(current.weapons!, w) === 'no')
      ) {
        conflicts.push(
          current.name +
            ' and ' +
            other.name +
            ' have incompatible weapon requirements for one active set.',
        );
      }
    }
  }
  let spiritTotal = 0;
  for (const skill of skills) {
    const def = skill.definitions?.find(
      (d) => d.id === ((skill.id === q.skill && q.definition) || skill.primaryDefinition),
    );
    const selectedLevel = skill.id === q.skill ? q.skillLevel : undefined;
    const selectedPart = skill.id === q.skill ? q.part : undefined;
    const rows =
      def?.levels.filter(
        (l) =>
          (!selectedPart || l.part === selectedPart) &&
          (selectedLevel === undefined || l.level === selectedLevel),
      ) ?? [];
    const uniform = (field: 'spirit' | 'mana' | 'cooldownMs') => {
      const first = rows[0]?.[field];
      return first !== undefined && rows.every((l) => l[field] === first) ? first : undefined;
    };
    const spirit = uniform('spirit'),
      mana = uniform('mana'),
      cooldown = uniform('cooldownMs');
    if (spirit !== undefined && spirit > 0) {
      if (!q.active?.includes(skill.id)) spiritTotal += spirit;
      costs.push(
        skill.name +
          ' · ' +
          spirit +
          ' base Spirit reservation. Verify modifiers and the other reservations.',
      );
    } else if (skill.types?.includes('HasReservation')) {
      gaps.push(
        'The exact reservation for ' +
          skill.name +
          ' is unavailable. Confirm it before activating the skill.',
      );
    }
    if (mana !== undefined && mana > 0 && skill.id !== q.payload) {
      costs.push(
        skill.name + ' · ' + mana + ' base Mana before support multipliers and reductions.',
      );
    }
    if (cooldown !== undefined && cooldown > 0)
      costs.push(skill.name + ' · ' + cooldown + ' ms base cooldown. No repeated rate is assumed.');
    const access = accessWarning(skill);
    if (
      access &&
      !restrictions.some((r) => r.gives === accessKey(skill.rawId)) &&
      !(index.byEntity.get(skill.id) ?? []).some((r) =>
        r.needs?.some((n) => n.startsWith('grant:')),
      )
    )
      gaps.push(access);
    if (skill.id === q.skill && q.skillLevel !== undefined && q.level !== undefined) {
      const row = def?.levels.find(
        (l) => l.level === q.skillLevel && (!q.part || l.part === q.part),
      );
      if (row?.requiredLevel !== undefined && row.requiredLevel > q.level)
        conflicts.push(
          skill.name +
            ' level ' +
            q.skillLevel +
            ' requires character level ' +
            row.requiredLevel +
            ' (available ' +
            q.level +
            ').',
        );
    }
    const eligible = (def?.weapons.length ? def.weapons : (skill.weapons ?? [])).map(weaponName);
    if (skill.id === q.skill && q.part && def && !def.levels.some((l) => l.part === q.part))
      conflicts.push(skill.name + ' does not have the selected part in this grant.');
    if (
      skill.id === q.skill &&
      q.skillLevel !== undefined &&
      def &&
      !def.levels.some((l) => l.level === q.skillLevel && (!q.part || l.part === q.part))
    )
      conflicts.push(skill.name + ' has no selected level for this part.');
    if (
      !main &&
      eligible.length &&
      !eligible.includes('unarmed') &&
      !eligible.includes('any') &&
      !eligible.includes('none') &&
      !q.facts?.some((f) => eligible.some((w) => f === 'weapon:' + w))
    )
      gaps.push(skill.name + ' requires ' + (skill.weapons ?? []).join(' or ') + '.');
    if (eligible.length && (weapon || off)) {
      const fit = restrictionFit(eligible, weapon, off?.weapon ?? off?.slot);
      if (fit === 'no')
        conflicts.push(
          skill.name +
            ' requires ' +
            (skill.weapons ?? eligible).join(' or ') +
            '. ' +
            [main?.name, off?.name].filter(Boolean).join(' and ') +
            ' cannot deliver it.',
        );
      else if (fit === 'unknown')
        gaps.push(
          'Confirm both hands and the required weapon class for ' +
            skill.name +
            ' · ' +
            (skill.weapons ?? eligible).join(' or ') +
            '.',
        );
    }
    if (skill.selectable === false)
      gaps.push('Confirm access to the grant for ' + skill.name + '.');
    if (
      skill.id === q.skill &&
      q.definition &&
      !skill.clauses.some((c) => c.definition === q.definition)
    )
      conflicts.push('The selected skill grant is absent from ' + skill.name + '.');
  }
  if (spiritTotal > 0) {
    const available = q.values?.['resource:spirit:free'];
    if (available === undefined)
      gaps.push('Confirm free Spirit for ' + spiritTotal + ' base reservation.');
    else if (available < spiritTotal)
      gaps.push(
        'The stated ' +
          available +
          ' free Spirit is below the base reservation of ' +
          spiritTotal +
          '. Supply a verified reduction or free Spirit.',
      );
  }
  if (q.payload) {
    const record = index.byId.get(q.payload);
    if (!record) gaps.push('The requested payload has no local definition.');
    else if (!(index.byEntity.get(q.payload) ?? []).some((r) => r.gives === 'payload:fire'))
      conflicts.push(record.name + ' must be a Triggerable Fire Spell without an inbuilt trigger.');
  }
  const driver =
    skills.find((s) => s.id === q.skill) ??
    skills.find((s) => s.manual && s.types?.includes('Attack'));
  if (
    driver &&
    supports.some((e) => index.byEntity.get(e.id)?.some((r) => r.gives === 'trigger:eruption'))
  ) {
    if (!driver.types?.includes('Strike'))
      conflicts.push(driver.name + ' lacks Strike. Volcanic Eruption requires a supported Strike.');
    if (
      driver.manual === false ||
      driver.types?.some((t) => ['Triggered', 'UsedByProxy', 'Persistent'].includes(t))
    )
      conflicts.push(driver.name + ' cannot provide a self-used Strike.');
  }
  if (!index.validate && supports.length && skills.length)
    gaps.push('Confirm this exact support group against the selected grant and part.');
  const added = supports.filter((e) => !q.active?.includes(e.id));
  if (added.length) {
    costs.push(added.length + ' additional support socket' + (added.length === 1 ? '' : 's') + '.');
    if (q.sockets === undefined)
      gaps.push('Confirm unoccupied sockets, cost multipliers and resource sustain.');
    if (added.length > (q.sockets ?? 5) || supports.length > 5)
      conflicts.push('Insufficient support sockets. Choose a replacement or free a socket.');
    if (!skills.length) gaps.push('Choose a compatible skill and confirm the support link.');
  }
  for (const a of supports)
    for (const b of supports) {
      if (
        a.id !== b.id &&
        (a.incompatible?.includes(b.rawId) || a.grants?.some((g) => b.grants?.includes(g)))
      )
        conflicts.push(a.name + ' cannot share a link group with ' + b.name + '.');
    }
  const nodes = pieces.filter((e) => e.kind === 'passive' && !q.active?.includes(e.id));
  if (nodes.length) {
    if (q.points !== undefined && nodes.filter((n) => !n.ascendancy && !n.free).length > q.points)
      conflicts.push('The selected nodes exceed the passive point budget.');
    if (
      q.ascPoints !== undefined &&
      nodes.filter((n) => n.ascendancy && !n.free).length > q.ascPoints
    )
      conflicts.push('The selected nodes exceed the ascendancy point budget.');
    if (!index.validate)
      gaps.push('Check the class start, route, choices and passive budget before allocating.');
  }
  if (!conflicts.length && index.validate) {
    const validation = index.validate(pieces, q);
    conflicts.push(...validation.conflicts);
    gaps.push(...validation.gaps);
    costs.push(...validation.costs);
  }
  return {
    conflicts: unique(conflicts),
    gaps: unique(gaps),
    costs: unique(costs),
    placements: Object.fromEntries([...occupied].map(([slot, e]) => [e.id, slot])),
  };
}
