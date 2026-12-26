import type { Candidate, DamageType, Fact, Finding, Profile } from './types.ts';

type Effect = 'freeze' | 'chill' | 'ignite' | 'shock' | 'poison' | 'bleed' | 'stun' | 'pin' | 'curse' |
  'exposure' | 'electrocute' | 'daze' | 'maim' | 'blind' | 'hinder' | 'knockback' | 'slow' | 'wither' | 'ailments' | 'damaging ailments' | 'armour break';
type Rule = { effect: Effect; kind: 'grant' | 'scale' | 'conversion' | 'trigger'; component?: 'Cold' | 'Fire' | 'Lightning' | 'Chaos' | 'Physical'; require?: Effect; condition?: string; negative?: boolean };
const aliases: Record<string, Effect> = {
  freeze: 'freeze', freezes: 'freeze', chill: 'chill', ignite: 'ignite', ignites: 'ignite', flammability: 'ignite',
  shock: 'shock', shocks: 'shock', poison: 'poison', poisons: 'poison', bleed: 'bleed', bleeding: 'bleed',
  stun: 'stun', pin: 'pin', pinned: 'pin', curse: 'curse', curses: 'curse', exposure: 'exposure',
  electrocute: 'electrocute', electrocution: 'electrocute', daze: 'daze', maim: 'maim', blind: 'blind',
  hinder: 'hinder', knockback: 'knockback', slow: 'slow', wither: 'wither', withered: 'wither',
  ailments: 'ailments', 'damaging ailments': 'damaging ailments', 'armour break': 'armour break',
};
const elemental: Effect[] = ['ignite', 'freeze', 'chill', 'shock', 'electrocute'];
const damageAilments: Effect[] = ['ignite', 'poison', 'bleed'];
const ailmentEffects: Effect[] = [...elemental, 'poison', 'bleed'];
const words = Object.keys(aliases).sort((a, b) => b.length - a.length).join('|');
const subject = '(?:supported (?:skills?|attacks?|spells?|minions?) (?:have|gain|cause|deal) )?';
const magnitude = '(\\d+(?:\\.\\d+)?)%';
const modifier = '(more|increased|less|reduced)';
const signed = (value: string, delta: string) => Number(value) > 0 ? /less|reduced/.test(delta) : undefined;
const clean = (line: string) => line.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim().toLowerCase();

function scoped(line: string, profile: Profile) {
  if (/\bsupported attacks?\b/.test(line) && !profile.attack) return false;
  if (/\bsupported spells?\b/.test(line) && !profile.spell) return false;
  if (/\b(?:supported minions?|minions from supported skills)\b/.test(line) && !profile.minion) return false;
  if (/\b(?:every (?:fifth|third|second) use|while using|while channelling|on use)\b/.test(line) && !profile.manual) return false;
  return true;
}

/** Only recognize complete, attributable prevention wording. Bare trigger subskill
 * lines are drawbacks, but are unsuitable as proof of a global support conflict. */
export function prevention(line: string): Effect[] {
  const match = /^supported (?:skills?|attacks?|spells?|minions?) cannot (?:cause |inflict )?(.+?)(?: buildup)?[.]?$/.exec(line);
  if (!match) return [];
  const text = match[1].replace(/ buildup$/, '');
  if (text === 'elemental ailments') return elemental;
  if (text === 'ailments') return ailmentEffects;
  if (text === 'damaging ailments') return damageAilments;
  return text.split(/, | and | or /).map(value => aliases[value.trim()]).filter(Boolean);
}

export function controlRule(line: string): Rule | undefined {
  // Chance clauses distinguish direct probability from a multiplier on existing chance.
  const chance = new RegExp('^' + subject + magnitude + ' (?:(more|increased|less|reduced|surpassing) )?chance to (?:inflict )?(' + words + ')(?: on hit)?(?: against (.+))?$').exec(line);
  if (chance && Number(chance[1]) > 0) {
    const effect = aliases[chance[3]];
    const delta = chance[2];
    return { effect, kind: delta && delta !== 'surpassing' ? 'scale' : 'grant',
      negative: !!delta && /less|reduced/.test(delta), condition: chance[4] ? 'Target condition: ' + chance[4] : undefined };
  }
  // Modifier magnitude, duration, buildup, and effect are scoped to the supported source.
  let scale = new RegExp('^' + subject + magnitude + ' ' + modifier + ' (' + words + ') (?:magnitude|duration|buildup|effect|distance)(?: on enemies)?(?: against (.+))?$').exec(line);
  if (scale && signed(scale[1], scale[2]) !== undefined) return { effect: aliases[scale[3]], kind: 'scale', negative: signed(scale[1], scale[2]), condition: scale[4] ? 'Target condition: ' + scale[4] : undefined };
  scale = new RegExp('^' + magnitude + ' ' + modifier + ' magnitude of (' + words + ') inflicted (?:with|by|on (?:frozen|shocked) targets with) supported skills(?: against (.+)| per (.+))?$').exec(line);
  if (scale && signed(scale[1], scale[2]) !== undefined) return { effect: aliases[scale[3]], kind: 'scale', negative: signed(scale[1], scale[2]), condition: scale[4] || scale[5] || (/on frozen targets/.test(line) ? 'Target must be Frozen.' : undefined) };
  const applied = new RegExp('^(' + words + ') (?:inflicted|applied|caused) (?:with|by) supported skills has ' + magnitude + ' ' + modifier + ' (?:effect|magnitude|duration)$').exec(line);
  if (applied && signed(applied[2], applied[3]) !== undefined) return { effect: aliases[applied[1]], kind: 'scale', negative: signed(applied[2], applied[3]) };
  const buildup = new RegExp('^hits with supported skills cause ' + magnitude + ' ' + modifier + ' (stun|pin|freeze) buildup$').exec(line);
  if (buildup && Number(buildup[1]) > 0) return { effect: aliases[buildup[3]], kind: 'scale', negative: /less|reduced/.test(buildup[2]) };
  if (/^every fifth use of supported attacks causes \d+(?:\.\d+)?% more stun buildup$/.test(line)) return { effect: 'stun', kind: 'scale', condition: 'Every fifth use only.' };
  if (/^supported curses have \d+(?:\.\d+)?% increased magnitudes$/.test(line)) return { effect: 'curse', kind: 'scale' };
  if (/^curse zones from supported skills erupt after \d+(?:\.\d+)?% (less|more) delay$/.test(line)) return { effect: 'curse', kind: 'scale', negative: line.includes('more delay') };
  if (/^curses inflicted by supported skills ignore curse limit$/.test(line)) return { effect: 'curse', kind: 'scale' };
  if (/^targets can be affected by \+[1-9]\d* poisons from supported skills at the same time$/.test(line)) return { effect: 'poison', kind: 'scale' };

  // Explicit contribution grants may qualify a non-default damage component.
  if (/^lightning damage from supported skills contributes to electrocution buildup$/.test(line))
    return { effect: 'electrocute', kind: 'conversion', component: 'Lightning' };
  const contribution = /^(cold|fire|lightning|chaos|physical) damage from hits(?: with supported skills)? also contributes to (freeze buildup|shock chance|flammability and ignite magnitudes)$/.exec(line);
  if (contribution) return {
    effect: contribution[2] === 'freeze buildup' ? 'freeze' : contribution[2] === 'shock chance' ? 'shock' : 'ignite',
    kind: 'conversion', component: (contribution[1][0].toUpperCase() + contribution[1].slice(1)) as Rule['component'],
  };
  if (/^physical damage from supported skill is pinning$/.test(line)) return { effect: 'pin', kind: 'grant', component: 'Physical' };
  if (/^chaos damage over time inflicted by supported skills also hinders enemies$/.test(line)) return { effect: 'hinder', kind: 'grant', component: 'Chaos' };
  if (/^(?:supported attacks? always )?maim on hit$/.test(line)) return { effect: 'maim', kind: 'grant' };
  if (/^supported skills blind (?:full life )?enemies on hit$/.test(line)) return { effect: 'blind', kind: 'grant', condition: line.includes('full life') ? 'Target must be at full Life.' : undefined };
  if (/^supported skills electrocute primed enemies on hit$/.test(line)) return { effect: 'electrocute', kind: 'grant', condition: 'Enemy must be Primed for Electrocution.' };
  if (/^supported skills have \d+(?:\.\d+)?% chance to inflict withered on hit for every \d+(?:\.\d+)?% of enemy ailment threshold dealt as chaos damage$/.test(line)) return { effect: 'wither', kind: 'grant', component: 'Chaos', condition: 'Chance depends on Chaos damage relative to enemy Ailment Threshold.' };
  if (/^(?:supported skills )?(?:knockback on hit|knock back enemies on hit)$/.test(line)) return { effect: 'knockback', kind: 'grant' };
  if (/^debuffs inflicted with supported skills have \d+(?:\.\d+)?% increased slow magnitude$/.test(line)) return { effect: 'slow', kind: 'scale' };
  if (/^supported skills fully break armour when inflicting a heavy stun$/.test(line)) return { effect: 'armour break', kind: 'trigger', require: 'stun', condition: 'A Heavy Stun must actually be inflicted.' };
  if (/^poison applied by supported skills also breaks armour equal to \d+(?:\.\d+)?% of poison damage$/.test(line)) return { effect: 'armour break', kind: 'trigger', require: 'poison', condition: 'Poison must first be applied by the supported skill.' };
  if (/^supported skills daze enemies$/.test(line)) return { effect: 'daze', kind: 'grant' };
  if (/^supported skills apply daze when fully breaking armour$/.test(line)) return { effect: 'daze', kind: 'trigger', condition: 'A full Armour Break is required.' };
  if (/^supported skills apply exposure on hit for \d+(?:\.\d+)? seconds$/.test(line)) return { effect: 'exposure', kind: 'grant', condition: 'Exposure element and enemy state must match the source effect.' };
  const exposure = /^supported skills inflict exposure for \d+(?:\.\d+)? seconds on (inflicting freeze|igniting a target|shocking a target)$/.exec(line);
  if (exposure) return { effect: 'exposure', kind: 'trigger', require: exposure[1] === 'inflicting freeze' ? 'freeze' : exposure[1] === 'igniting a target' ? 'ignite' : 'shock', condition: 'The required ailment must first be inflicted.' };
  if (/^supported skills chill enemies in \d+(?:\.\d+)? metre radius when freezing an enemy$/.test(line) ||
      /^supported skills create chilled ground for \d+(?:\.\d+)? seconds when they freeze an enemy$/.test(line)) return { effect: 'chill', kind: 'trigger', require: 'freeze', condition: 'A Freeze must first be inflicted.' };
  if (/^freezes consumed by supported skills chill the target$/.test(line)) return { effect: 'chill', kind: 'trigger', condition: 'Another source must supply Freeze for the supported consumption.' };
  if (/^ignites inflicted by supported skills spread to other enemies that stay within \d+(?:\.\d+)? metres for \d+(?:\.\d+)? seconds$/.test(line)) return { effect: 'ignite', kind: 'scale', condition: 'An Ignited enemy and the required nearby enemy duration are needed.' };
  if (/^curses from supported skills spread to enemies within \d+(?:\.\d+)? metres when a cursed enemy dies$/.test(line)) return { effect: 'curse', kind: 'scale', condition: 'A Cursed enemy must die near other enemies.' };
  if (/^supported skills create cursed ground enemies on the cursed ground from a supported skill are cursed while within it$/.test(line)) return { effect: 'curse', kind: 'scale', condition: 'The enemy must remain within the Cursed Ground.' };
  return undefined;
}

function sourceLines(profile: Profile) {
  const set = profile.statSet;
  const level = set?.levels.find(row => row.level === profile.group.level) ?? (set?.levels.length === 1 ? set.levels[0] : undefined);
  return [...(set?.staticLines ?? []), ...(level?.statLines ?? [])].map(line => clean(line.text));
}
function linkedLines(input: Candidate) {
  return input.linked.flatMap(support => {
    const metadata = input.profile.group.supportMetadata?.[support.id];
    if (metadata?.enabled === false || metadata?.verified === false) return [];
    const definitions = support.skillDefinitions?.filter(definition => !!definition.supportRules) ?? [];
    if (definitions.length !== 1) return [];
    const sets = definitions[0].statSets;
    const set = metadata?.statSetId ? sets.find(set => set.id === metadata.statSetId) : sets.length === 1 ? sets[0] : undefined;
    if (!set) return [];
    const level = metadata?.level === undefined ? set.levels.length === 1 ? set.levels[0] : undefined : set.levels.find(level => level.level === metadata.level);
    return [...(set.staticLines ?? []), ...(level?.statLines ?? [])].map(line => ({ support, line: clean(line.text) }));
  });
}
function expands(effect: Effect): Effect[] {
  return effect === 'ailments' ? ailmentEffects : effect === 'damaging ailments' ? damageAilments : [effect];
}
function hit(profile: Profile) {
  return profile.hit && profile.components.size > 0;
}

function componentFor(profile: Profile, type: DamageType, delivery: 'hit' | 'dot' = 'hit') {
  if (!profile.components.has(type) || (delivery === 'hit' ? !profile.hit : !profile.dot)) return false;
  if (!profile.hit || !profile.dot) return true;
  // The profile combines evidenced damage types from both components. For a
  // mixed skill, require the exact selected source line for the relevant delivery.
  const name = type.toLowerCase();
  return sourceLines(profile).some(line => {
    if (delivery === 'hit') {
      const match = new RegExp('^deals ([\\d.]+) to ([\\d.]+) ' + name + ' damage$').exec(line);
      return !!match && Number(match[1]) >= 0 && Number(match[2]) >= Number(match[1]) && Number(match[2]) > 0;
    }
    const match = new RegExp('^(?:[a-z ]+ )?deals ([\\d.]+) ' + name + ' damage per second$').exec(line);
    return !!match && Number(match[1]) > 0;
  });
}

function applicable(effect: Effect, profile: Profile, grants: Set<Effect>, direct = false): boolean {
  if (effect === 'ailments' || effect === 'damaging ailments') return expands(effect).some(e => applicable(e, profile, grants));
  if (effect === 'curse') return profile.types.has('AppliesCurse') || grants.has('curse');
  if (effect === 'hinder') return componentFor(profile, 'Chaos', 'dot');
  if (effect === 'freeze' || effect === 'chill') return componentFor(profile, 'Cold') || grants.has(effect);
  if (effect === 'ignite') return componentFor(profile, 'Fire') || grants.has(effect);
  if (effect === 'shock') return componentFor(profile, 'Lightning') || grants.has(effect);
  if (effect === 'poison') return (componentFor(profile, 'Physical') || componentFor(profile, 'Chaos')) && (direct || grants.has(effect));
  if (effect === 'bleed') return componentFor(profile, 'Physical') && (direct || grants.has(effect));
  if (effect === 'pin') return componentFor(profile, 'Physical') && (direct || grants.has(effect));
  if (effect === 'stun') return hit(profile);
  if (effect === 'exposure') return grants.has(effect) || direct && hit(profile) &&
    (componentFor(profile, 'Fire') || componentFor(profile, 'Cold') || componentFor(profile, 'Lightning'));
  if (effect === 'daze') return grants.has(effect) || direct && (hit(profile) || profile.types.has('Warcry'));
  if (effect === 'slow') return grants.has('slow') || applicable('chill', profile, grants) || applicable('hinder', profile, grants) && grants.has('hinder');
  if (effect === 'electrocute') return (componentFor(profile, 'Lightning') && direct) || grants.has(effect);
  if (effect === 'wither') return componentFor(profile, 'Chaos') && (direct || grants.has(effect));
  return (hit(profile) && direct) || grants.has(effect);
}

export function controlFacts(input: Candidate): Finding {
  const { profile } = input;
  const benefits: Fact[] = [], tradeoffs: string[] = [], blocked: string[] = [];
  const parsed = input.lines.map(line => ({ line, normalized: clean(line) })).filter(row => scoped(row.normalized, profile));
  const linked = linkedLines(input).filter(row => scoped(row.line, profile));
  const inherited = [...sourceLines(profile), ...linked.map(row => row.line)];
  const grants = new Set<Effect>(elemental.filter(effect => profile.permissions?.has(effect)));

  // A flat chance or explicit application may establish a prerequisite. A chance
  // multiplier, magnitude line, and a mere damage tag cannot establish it.
  for (const line of [...inherited, ...parsed.map(row => row.normalized)]) {
    const rule = controlRule(line);
    if (!rule || rule.negative || rule.kind === 'scale' || rule.kind === 'trigger') continue;
    if (rule.component ? componentFor(profile, rule.component, rule.effect === 'hinder' ? 'dot' : 'hit')
      : applicable(rule.effect, profile, grants, true)) grants.add(rule.effect);
  }

  const candidatePrevention = parsed.flatMap(row => prevention(row.normalized));
  const linkedPrevention = linked.flatMap(row => prevention(row.line));
  for (const row of parsed) {
    const prevents = prevention(row.normalized);
    if (prevents.length) tradeoffs.push(row.line);
    else if (/^(?:cannot (?:cause |inflict )?(?:freeze|shock|ignite|bleeding|pin buildup|stun buildup)|stun buildup caused by supported skills cannot reach 100%)/.test(row.normalized)) tradeoffs.push(row.line);
    if (/\b(?:less duration of supported skills and damaging ailments they inflict|reflected back to you|enemies you inflict bleeding on .* have \d+(?:\.\d+)?% increased (?:attack|movement) speed|blocked \d+ hits|consume \d+(?:\.\d+)?% of your maximum life flask charges)\b/.test(row.normalized))
      tradeoffs.push(row.line);
    if (/^hits with supported skills treat enemy monster elemental resistance values as inverted if empowered$/.test(row.normalized) && input.encounter.enemy < 0)
      tradeoffs.push(row.line + ' · Inversion can increase a negative enemy resistance while Empowered.');

    const rule = controlRule(row.normalized);
    if (!rule) continue;
    if (rule.negative) { tradeoffs.push(row.line); continue; }
    const directlyInflicts = rule.kind === 'grant' || rule.kind === 'conversion';
    const effects = expands(rule.effect);
    const prevented = effects.every(effect => candidatePrevention.includes(effect) || linkedPrevention.includes(effect));
    if ((rule.effect === 'ailments' || rule.effect === 'damaging ailments') &&
        !effects.some(effect => !candidatePrevention.includes(effect) && !linkedPrevention.includes(effect) && applicable(effect, profile, grants))) {
      if (effects.some(effect => linkedPrevention.includes(effect) && applicable(effect, profile, grants)))
        blocked.push('Linked support prevents the applicable ailment required by: ' + row.line);
      continue;
    }
    if (prevented && rule.kind !== 'trigger') {
      if (effects.some(effect => linkedPrevention.includes(effect))) blocked.push('Linked support prevents the effect required by: ' + row.line);
      continue;
    }
    if (rule.component) {
      if (!componentFor(profile, rule.component, rule.effect === 'hinder' ? 'dot' : 'hit')) continue;
    } else if (rule.require) {
      if (!applicable(rule.require, profile, grants) || candidatePrevention.includes(rule.require) || linkedPrevention.includes(rule.require)) continue;
    } else if (rule.kind === 'trigger') {
      // Freeze consumption can be supplied externally, and Daze on full Armour Break
      // depends on a verified hit plus an external fully-broken state.
      if (!hit(profile)) continue;
    } else if (!applicable(rule.effect, profile, grants, directlyInflicts)) continue;

    const condition = [rule.condition,
      rule.kind === 'scale' && ['freeze','ignite','shock','poison','bleed','curse','electrocute','blind','pin','exposure','ailments','damaging ailments'].includes(rule.effect)
        ? 'The relevant effect must actually be applied to the target.' : undefined,
    ].filter(Boolean).join(' ');
    benefits.push({
      goal: 'control', line: row.line,
      why: rule.component ? 'The selected source has verified ' + rule.component + (rule.effect === 'hinder' ? ' damage over time' : ' hit damage') + ' matching this effect.'
        : rule.effect === 'curse' ? 'The selected definition applies a Curse.'
          : 'Supported source and verified prerequisites match ' + rule.effect + '.',
      ...(condition ? { condition } : {}),
    });
  }

  for (const { support, line } of linked) {
    const rule = controlRule(line);
    if (rule && !rule.negative && rule.kind !== 'trigger' && expands(rule.effect).every(effect => candidatePrevention.includes(effect))) {
      blocked.push('Prevents ' + rule.effect + ' required by linked ' + support.name + '.');
    }
  }
  return { benefits, tradeoffs: [...new Set(tradeoffs)], blocked: [...new Set(blocked)] };
}
