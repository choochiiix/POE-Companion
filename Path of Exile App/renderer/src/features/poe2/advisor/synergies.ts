import type { Candidate, DamageType } from './types';
import { normalizeSupportCombatContext } from '../support-combat-context.ts';

type Effect = 'critical hit' | 'freeze' | 'chill' | 'shock' | 'ignite' | 'bleed' | 'poison' | 'electrocute' | 'stun' | 'heavy stun' | 'pin' | 'blind' | 'daze' | 'maim';
type SourceLine = { origin: 'active' | 'candidate' | 'linked'; name: string; line: string; grant?: string };

const clean = (text: string) => text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();

function sourceLines(input: Candidate): SourceLine[] {
  const { profile } = input;
  const activeLevel = profile.statSet?.levels.find(row => row.level === profile.group.level);
  const active = [...(profile.statSet?.staticLines ?? []), ...(activeLevel?.statLines ?? [])].map(row => ({
    origin: 'active' as const, name: profile.skill.name, line: clean(row.text), grant: profile.definition?.id,
  }));
  const proposedGrant = input.support.skillDefinitions.filter(row => row.supportRules);
  const candidate = input.lines.map(line => ({
    origin: 'candidate' as const, name: input.support.name, line: clean(line), grant: proposedGrant.length === 1 ? proposedGrant[0]!.id : undefined,
  }));
  const linked = input.linked.flatMap(support => {
    const meta = profile.group.supportMetadata?.[support.id];
    if (!meta || meta.enabled === false || meta.verified === false || !Number.isSafeInteger(meta.level)) return [];
    const grants = support.skillDefinitions.filter(row => row.supportRules);
    if (grants.length !== 1) return [];
    const grant = grants[0]!;
    const set = meta.statSetId ? grant.statSets.find(row => row.id === meta.statSetId) : grant.statSets.length === 1 ? grant.statSets[0] : undefined;
    const level = set?.levels.find(row => row.level === meta.level);
    if (!set || !level) return [];
    return [...(set.staticLines ?? []), ...level.statLines].map(row => ({
      origin: 'linked' as const, name: support.name, line: clean(row.text), grant: grant.id,
    }));
  });
  return [...active, ...candidate, ...linked];
}

const elemental: Effect[] = ['freeze', 'chill', 'shock', 'ignite', 'electrocute'];
const allAilments: Effect[] = [...elemental, 'bleed', 'poison'];
const aliases: Record<string, Effect> = {
  freeze: 'freeze', freezing: 'freeze', chill: 'chill', shock: 'shock', ignite: 'ignite', bleeding: 'bleed',
  bleed: 'bleed', poison: 'poison', electrocute: 'electrocute', electrocution: 'electrocute', stun: 'stun',
  'stun buildup': 'stun', 'freeze buildup': 'freeze', 'pin buildup': 'pin', pin: 'pin', blind: 'blind', daze: 'daze', maim: 'maim',
};

function prevented(row: SourceLine): Effect[] {
  const lower = row.line.toLowerCase();
  // Bare prohibitions on a support's secondary skill are not primary-skill
  // restrictions. Only explicit Supported Skills wording is accepted there.
  const subject = row.origin === 'active' ? '(?:^|\\b(?:this skill|hits from this skill) )' : '\\bsupported (?:skills?|spells?|attacks?) ';
  if (new RegExp(subject + 'cannot (?:deal |be )?critical hits?\\b').test(lower)
    || row.origin === 'active' && /^cannot (?:critically hit|crit)$/i.test(lower)) return ['critical hit'];
  if (new RegExp(subject + 'cannot inflict elemental ailments\\b').test(lower)) return elemental;
  if (new RegExp(subject + 'cannot inflict damaging ailments\\b').test(lower)) return ['ignite', 'bleed', 'poison'];
  if (new RegExp(subject + 'cannot inflict ailments\\b').test(lower)) return allAilments;
  const matches = new RegExp(subject + 'cannot (?:cause |inflict )?((?:freeze buildup|stun buildup|pin buildup|freeze|chill|shock|ignite|bleeding|bleed|poison|electrocute|electrocution|stun|pin|blind|daze|maim)(?:,? (?:or |and )?(?:cause |inflict )?(?:freeze buildup|stun buildup|pin buildup|freeze|chill|shock|ignite|bleeding|bleed|poison|electrocute|electrocution|stun|pin|blind|daze|maim))*)\\b').exec(lower);
  if (matches) return matches[1]!.split(/,?\s+(?:or |and )|,\s*/).flatMap(term => aliases[term.trim().replace(/^(?:cause|inflict) /, '')] ? [aliases[term.trim().replace(/^(?:cause|inflict) /, '')]!] : []);
  if (/^stun buildup caused by supported skills cannot reach 100%$/i.test(row.line)) return ['heavy stun'];
  return [];
}

function directEffect(row: SourceLine, effect: Effect): boolean {
  if (row.origin !== 'active' && !/\b(?:supported skills?|supported spells?|supported attacks?|hits (?:with|from) supported skills?|physical damage from supported skill)\b/i.test(row.line)) return false;
  const text = row.line.toLowerCase();
  if (/\b(?:cannot|never|less|reduced)\b/.test(text)) return false;
  if (effect === 'critical hit') return /\b(?:increased|more|additional) critical (?:hit chance|damage bonus)\b|\bchance to critically hit\b/.test(text);
  if (effect === 'stun') return /\b(?:more|increased|additional) stun buildup\b|\b(?:cause|causes) stun buildup\b/.test(text);
  if (effect === 'heavy stun') return /\b(?:when|on) (?:they|supported skills?|hits? from supported skills?) heavy stun\b|\bheavily stunned by supported skills\b/.test(text);
  if (effect === 'pin' && /^physical damage from supported skill is pinning$/i.test(row.line)) return true;
  const pattern = effect === 'bleed' ? 'bleed(?:ing)?' : effect === 'electrocute' ? 'electrocut(?:e|ion)' : effect;
  return new RegExp('\\b(?:chance to (?:inflict )?|inflict(?:s)? |cause(?:s)? |(?:increased|more) )' + pattern + '\\b').test(text);
}

function targetDependency(row: SourceLine, effect: Effect): boolean {
  if (effect === 'critical hit') return /\b(?:on|when) (?:you |they |this skill )?critically hit|\bon (?:melee )?critical hit\b/i.test(row.line);
  const term: Record<Exclude<Effect, 'critical hit'>, string> = {
    freeze: 'freeze|frozen', chill: 'chill|chilled', shock: 'shock|shocked', ignite: 'ignite|ignited',
    bleed: 'bleed(?:ing)?', poison: 'poison(?:ed)?', electrocute: 'electrocute(?:d)?|electrocution',
    stun: 'stun(?:ned)?', 'heavy stun': 'heavy stun(?:ned)?|heavily stunned', pin: 'pin(?:ned)?',
    blind: 'blind(?:ed)?', daze: 'daze(?:d)?', maim: 'maim(?:ed)?',
  };
  const pattern = term[effect];
  return new RegExp('\\b(?:against|on hitting|when hitting|hit(?:ting)?|consume(?:s|d)?|when you|if|on killing)\\b[^.!]{0,55}\\b(?:' + pattern + ')\\b', 'i').test(row.line)
    && !/\bcannot\b/i.test(row.line);
}

type ClearKind = 'area' | 'projectile' | 'chain' | 'fork' | 'echo' | 'fissure';
function clearKind(row: SourceLine): ClearKind | undefined {
  const text = row.line;
  if (/^supported skills have [1-9]\d*(?:\.\d+)?% increased area of effect$/i.test(text)) return 'area';
  if (/^supported skills fire [1-9]\d* additional projectiles?$/i.test(text)) return 'projectile';
  if (/^supported skills chain \+[1-9]\d* times?$/i.test(text)) return 'chain';
  if (/^projectiles from supported skills fork$/i.test(text)) return 'fork';
  if (/^supported spells echo [1-9]\d* times?$/i.test(text)) return 'echo';
  if (/^supported skills create (?:an|[1-9]\d*) additional fissures?$/i.test(text)) return 'fissure';
}
function clearApplies(kind: ClearKind, input: Candidate, lines: SourceLine[]) {
  const profile = input.profile;
  if (kind === 'area') return profile.types.has('Area') || profile.types.has('AreaSpell');
  if (kind === 'echo') return profile.manual && profile.spell && !profile.minion;
  if (kind === 'fissure') return profile.types.has('CreatesFissure');
  if (!profile.types.has('Projectile') || !profile.hit) return false;
  if (kind === 'projectile') return !profile.types.has('ProjectilesNumberModifiersNotApplied')
    && !lines.some(row => /modifiers to number of projectiles instead|number of projectiles cannot be modified/i.test(row.line));
  if (kind === 'chain' && (profile.types.has('CannotChain') || lines.some(row => /\bprojectiles cannot chain\b/i.test(row.line)))) return false;
  if (kind === 'fork' && lines.some(row => /\bprojectiles cannot fork\b/i.test(row.line))) return false;
  return !profile.types.has('ProjectileNoCollision');
}

function critRole(row: SourceLine): 'chance' | 'bonus' | undefined {
  if (/^supported (?:skills|spells|attacks) have [1-9]\d*(?:\.\d+)?% (?:more|increased) critical hit chance$/i.test(row.line)) return 'chance';
  if (/^supported (?:skills|spells|attacks) have [1-9]\d*(?:\.\d+)?% (?:more|increased) critical damage bonus$/i.test(row.line)) return 'bonus';
}

type DamageScope = 'skill' | 'attack' | 'spell' | 'minion';
type TypedLoss = { source: SourceLine; scope: DamageScope; types: DamageType[]; amount: number | 'none' };
type TypedGain = { source: SourceLine; scope: DamageScope; destination: DamageType; from?: DamageType; percent: number };

const damageTypes: DamageType[] = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'];
function damageType(value: string): DamageType | undefined {
  return damageTypes.find(type => type.toLowerCase() === value.toLowerCase());
}
function damageScope(value: string): DamageScope {
  return ({ skills: 'skill', attacks: 'attack', spells: 'spell', minions: 'minion' } as const)[value.toLowerCase() as 'skills' | 'attacks' | 'spells' | 'minions'];
}
function scopedDamage(scope: DamageScope, input: Candidate): boolean {
  if (input.profile.minion) return scope === 'minion';
  if (scope === 'minion') return false;
  if (scope === 'attack') return input.profile.attack;
  if (scope === 'spell') return input.profile.spell;
  return input.profile.hit || input.profile.dot;
}

function typedLoss(source: SourceLine): TypedLoss | undefined {
  const row = /^supported (skills|attacks|spells|minions) deal (?:(\d+(?:\.\d+)?)% less|no) ((?:physical|fire|cold|lightning|chaos|elemental)(?:,? (?:and |or )?(?:physical|fire|cold|lightning|chaos|elemental))*) damage$/i.exec(source.line);
  if (!row || row[2] !== undefined && Number(row[2]) <= 0) return;
  const types = [...new Set(row[3]!.split(/,?\s+(?:and |or )|,\s*/).flatMap(value =>
    value.toLowerCase() === 'elemental' ? ['Fire', 'Cold', 'Lightning'] as DamageType[] : damageType(value) ? [damageType(value)!] : []))];
  if (!types.length) return;
  return { source, scope: damageScope(row[1]!), types, amount: row[2] === undefined ? 'none' : Number(row[2]) };
}

function typedGain(source: SourceLine): TypedGain | undefined {
  const row = /^supported (skills|attacks|spells|minions) gain (\d+(?:\.\d+)?)% of (?:(physical|fire|cold|lightning|chaos) )?damage as extra (physical|fire|cold|lightning|chaos) damage$/i.exec(source.line);
  if (!row || Number(row[2]) <= 0) return;
  return { source, scope: damageScope(row[1]!), percent: Number(row[2]), from: row[3] ? damageType(row[3]) : undefined, destination: damageType(row[4]!)! };
}

function typedBenefit(row: SourceLine, input: Candidate): boolean {
  const match = /^supported (skills|attacks|spells|minions) deal [1-9]\d*(?:\.\d+)?% (?:more|increased) (physical|fire|cold|lightning|chaos|elemental) damage$/i.exec(row.line);
  if (!match || !scopedDamage(damageScope(match[1]!), input)) return false;
  return match[2]!.toLowerCase() === 'elemental'
    ? ['Fire', 'Cold', 'Lightning'].some(type => input.profile.components.has(type as DamageType))
    : input.profile.components.has(damageType(match[2]!)!);
}

function damageTradeoffDetails(input: Candidate, candidate: SourceLine[], inherited: SourceLine[], conditions: Set<string>, tradeoffs: Set<string>) {
  const actual = [...input.profile.components];
  const candidateGains = candidate.flatMap(source => {
    const gain = typedGain(source);
    return gain && scopedDamage(gain.scope, input) && (!gain.from || input.profile.components.has(gain.from)) ? [gain] : [];
  });
  const candidateLosses = candidate.flatMap(source => {
    const loss = typedLoss(source);
    return loss && scopedDamage(loss.scope, input) ? [loss] : [];
  });
  const inheritedGains = inherited.filter(row => row.origin === 'linked').flatMap(source => {
    const gain = typedGain(source);
    return gain && scopedDamage(gain.scope, input) && (!gain.from || input.profile.components.has(gain.from)) ? [gain] : [];
  });
  const inheritedLosses = inherited.filter(row => row.origin === 'linked').flatMap(source => {
    const loss = typedLoss(source);
    return loss && scopedDamage(loss.scope, input) ? [loss] : [];
  });

  for (const loss of candidateLosses) {
    const affected = actual.filter(type => loss.types.includes(type));
    if (affected.length) {
      const qualifier = actual.length === 1 ? 'The only evidenced source component is ' + affected[0] + '.'
        : 'The selected part or weapon has evidenced ' + actual.join(', ') + ' components; this penalty targets ' + affected.join(', ') + '.';
      const effect = loss.amount === 'none' ? 'The named damage component is prohibited' : 'The source explicitly applies ' + loss.amount + '% less damage of the affected type';
      const gain = candidateGains.map(row => row.source.line).join('; ');
      tradeoffs.add(loss.source.line + ' · ' + qualifier + ' ' + effect + '.');
      if (gain || candidate.some(row => typedBenefit(row, input)) || loss.amount === 'none') {
        conditions.add(qualifier + ' ' + loss.source.line + (gain ? '; ' + gain : '') +
          '. The gained or boosted damage must be compared with the existing typed loss under the canonical damage calculation and encounter resistances. Net damage gain is unestablished.');
      }
    }
    for (const gain of inheritedGains.filter(row => loss.types.includes(row.destination))) {
      conditions.add(gain.source.name + ' has "' + gain.source.line + '"; ' + loss.source.name + ' also targets that gained '
        + gain.destination + ' component with "' + loss.source.line + '". Their combined net effect remains unestablished.');
    }
  }
  for (const gain of candidateGains) for (const loss of inheritedLosses.filter(row => row.types.includes(gain.destination))) {
    conditions.add(loss.source.name + ' has "' + loss.source.line + '", which targets the '
      + gain.destination + ' damage proposed by "' + gain.source.line + '". Verify the net effect before treating it as an independent damage gain.');
  }

  if (candidate.some(row => clearKind(row) === 'projectile' && clearApplies('projectile', input, [...candidate, ...inherited]))) {
    for (const row of candidate.filter(row => /^supported skills deal [1-9]\d*(?:\.\d+)?% less damage$/i.test(row.line))) {
      tradeoffs.add(row.line + ' · Additional projectile coverage and supported-skill damage are separate effects. Extra hits on the same target and net hit damage are unestablished.');
    }
  }
}
/** Cross-link consequences only. This layer neither creates benefit facts nor estimates gains. */
export function synergyDetails(input: Candidate): { reasons: string[]; conditions: string[]; blocked: string[]; tradeoffs: string[] } {
  const reasons = new Set<string>(), conditions = new Set<string>(), blocked = new Set<string>(), tradeoffs = new Set<string>();
  const lines = sourceLines(input);
  const candidate = lines.filter(row => row.origin === 'candidate');
  const inherited = lines.filter(row => row.origin !== 'candidate');
  const combat = normalizeSupportCombatContext(input.encounter.supportCombat);
  damageTradeoffDetails(input, candidate, inherited, conditions, tradeoffs);
  const pinRedirect = lines.find(row => /modifiers to stun buildup for supported skills instead apply to pin buildup/i.test(row.line)
    && /^(?:SupportPinPlayer|SupportPinPlayerTwo|SupportPinPlayerThree)$/.test(row.grant ?? ''));

  function pinningHit() {
    if (!input.profile.hit || !input.profile.components.has('Physical')) return false;
    if (!input.profile.dot) return true;
    return inherited.some(row => row.origin === 'active' && /^deals [\d.]+ to [\d.]+ physical damage$/i.test(row.line));
  }

  for (const restriction of lines) for (const effect of prevented(restriction)) {
    const other = restriction.origin === 'candidate' ? inherited : candidate;
    if (restriction.origin === 'candidate' && candidate.some(row => row !== restriction && targetDependency(row, effect))) {
      conditions.add(restriction.name + ' prevents this skill from supplying ' + effect + ' while another source clause depends on that state. Establish an external source or encounter prerequisite.');
    }
    for (const row of other) {
      if (directEffect(row, effect)) {
        if (effect === 'stun' && pinRedirect && pinningHit()) {
          reasons.add(row.name + ' scales Stun buildup; ' + pinRedirect.name + ' explicitly redirects those modifiers to Pin buildup.');
          conditions.add('Pin still needs eligible physical hit delivery and the target’s Pin threshold.');
        } else {
          blocked.add(restriction.name + ' prevents ' + effect + ' for this skill, conflicting with ' + row.name + ': ' + row.line);
        }
      } else if (targetDependency(row, effect)) {
        conditions.add(row.name + ' depends on ' + effect + ' while ' + restriction.name + ' prevents this skill from supplying it. Establish a separate source or encounter state.');
      }
    }
  }

  for (const a of candidate) for (const b of inherited.filter(row => row.origin === 'linked')) {
    const first = clearKind(a), second = clearKind(b);
    if (first && second && clearApplies(first, input, lines) && clearApplies(second, input, lines)) {
      if (first === 'area' && second === 'area') {
        reasons.add(a.name + ' and ' + b.name + ' both supply increased Area of Effect in the same scope. These are increased modifiers, rather than separate multiplicative area bonuses.');
      } else if (first !== second) {
        reasons.add(a.name + ' and ' + b.name + ' affect distinct delivery mechanisms (' + first + ' and ' + second + ') for coverage.');
        conditions.add('Additional coverage depends on actual targets and collision, repeat or area behavior; overlapping hits on one target remain unestablished.');
      }
    }
    const firstCrit = critRole(a), secondCrit = critRole(b);
    if (input.profile.hit && firstCrit && secondCrit && firstCrit !== secondCrit
      && !lines.some(row => prevented(row).includes('critical hit'))) {
      reasons.add(a.name + ' and ' + b.name + ' modify separate critical terms: chance and extra critical damage.');
      conditions.add('The selected hit must be able to critically hit and the actual critical chance must be established.');
    }
  }

  for (const row of lines) {
    if (row.grant === 'SupportDeliberationPlayer' && /^[1-9]\d*(?:\.\d+)?% more movement speed penalty while using supported skills$/i.test(row.line)) {
      tradeoffs.add(row.name + ': ' + row.line + '. The penalty applies during actual skill use, including repositioning.');
      if (!input.profile.manual) conditions.add('Deliberation’s player-use movement penalty needs an established player action.');
    }
    const combo = /^(?:SupportComboFinisherPlayer|SupportComboFinisherPlayerTwo)$/.test(row.grant ?? '')
      && /^supported skills require ([1-9]\d*) combo to use$/i.exec(row.line);
    if (combo) {
      const required = Number(combo[1]);
      const before = combat.comboBeforeUse;
      if (typeof before !== 'number') conditions.add(row.name + ' requires at least ' + required + ' Combo before this use; the encounter lacks a recorded count.');
      else if (before < required) blocked.add(row.name + ' requires ' + required + ' Combo before use; the encounter specifies ' + before + '.');
      else reasons.add(row.name + ' has its required pre-use Combo count in the encounter (' + before + '). Combo generation and subsequent uses remain separate.');
    }
    if (/^SupportCulminationPlayer(?:Two)?$/.test(row.grant ?? '') && /supported skills expend all combo on use/i.test(row.line)) {
      tradeoffs.add(row.name + ' expends all recorded Combo on use. A future use needs its own Combo setup.');
      if (combat.comboBeforeUse === undefined) conditions.add('Establish Combo before this use to evaluate ' + row.name + '’s per-expended-Combo effect.');
      if (lines.some(line => /^SupportComboFinisherPlayer(?:Two)?$/.test(line.grant ?? ''))) conditions.add('Combo Finisher and Culmination refer to the same resource; their combined requirement and spending order must be established.');
    }
  }

  return { reasons: [...reasons], conditions: [...conditions], blocked: [...blocked], tradeoffs: [...tradeoffs] };
}
