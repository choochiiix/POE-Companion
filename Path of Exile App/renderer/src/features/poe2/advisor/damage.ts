import type { Candidate, DamageType, Fact, Finding, Profile } from './types.ts';

const elemental: DamageType[] = ['Fire', 'Cold', 'Lightning'];
const damageTypes: DamageType[] = ['Physical', ...elemental, 'Chaos'];
type Direction = 'more' | 'increased' | 'less' | 'reduced' | 'none';
type Clause = { line: string; direction: Direction; amount: number; scope: string; actor: string; tail: string };
const clean = (text: string) => text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
const percent = '(\\d+(?:\\.\\d+)?)';
const actor = '(Supported Skills|Supported Attacks|Supported Spells|Supported Minions|Supported Offering Skills|Supported Crossbow Skills|Minions from Supported Skills|Projectiles from Supported Skills)';
const scopeWords = '(?:(?:Physical|Fire|Cold|Lightning|Chaos|Elemental|Melee|Projectile|Attack|Spell|Area|Hit|Maximum|Minimum|non-Ailment|Trap|Totem|and) )*';
const damagePattern = new RegExp('^' + actor + ' deal ' + percent + '% (more|less|increased|reduced) (' + scopeWords + 'Damage)(.*)$', 'i');
const noDamagePattern = new RegExp('^' + actor + ' deal (?:no|0) (' + scopeWords + 'Damage)(.*)$', 'i');
const critPattern = new RegExp('^Supported Skills (?:have|gain|get) ' + percent + '% (more|less|increased|reduced) (?:chance to Critically Hit|Critical Hit Chance|Critical Damage Bonus|Critical Bonus)(.*)$', 'i');
const gainPattern = new RegExp('^' + actor + ' Gain ' + percent + '% of (?:((?:Physical|Fire|Cold|Lightning|Chaos|Elemental)) )?Damage as (?:Extra )?(Physical|Fire|Cold|Lightning|Chaos) Damage(.*)$', 'i');

function damageClause(line: string): Clause | undefined {
  const positive = damagePattern.exec(line);
  const none = noDamagePattern.exec(line);
  if (!positive && !none) return;
  const parsed = positive ? { actor: positive[1], amount: Number(positive[2]), direction: positive[3].toLowerCase() as Direction, scope: positive[4], tail: positive[5] }
    : { actor: none![1], amount: 100, direction: 'none' as const, scope: none![2], tail: none![3] };
  // Separate only recognized component selectors. Other suffix text retains
  // its full condition and is never discarded or interpreted as generic damage.
  const componentTail = /^(\s+(?:with Hits?|over Time|with non-command Skills|with Command Skills|with Aftershocks))(\b.*)$/i.exec(parsed.tail);
  return { line, ...parsed, scope: (parsed.scope + (componentTail?.[1] ?? '')).toLowerCase().trim(),
    tail: (componentTail?.[2] ?? parsed.tail).trim() };
}

function typedScope(scope: string) {
  const names = damageTypes.filter(type => new RegExp('\\b' + type + '\\b', 'i').test(scope));
  if (/\belemental\b/i.test(scope)) names.push(...elemental);
  return [...new Set(names)];
}

function scopeCheck(profile: Profile, actorText: string, scope: string): { why?: string; condition?: string; failure?: string } {
  const description = actorText.toLowerCase() + ' ' + scope.toLowerCase();
  const conditions: string[] = [];
  const minionActor = /\bminions\b/.test(description);
  const attackOnly = /\battacks?\b/.test(description);
  const spellOnly = /\bspells?\b/.test(description);
  const melee = /\bmelee\b/.test(description);
  const projectile = /\bprojectiles?\b/.test(description);
  const hitOnly = /\bhits?\b/.test(scope) || /\bmaximum\b|\bminimum\b/.test(scope);
  const dotOnly = /damage over time|non-ailment/.test(scope);
  const types = typedScope(scope);
  if (minionActor && !profile.minion) return { failure: 'The source affects minion damage, but the selected part has no established minion actor.' };
  if (!minionActor && profile.minion) return { failure: 'The selected part is a minion context; this clause does not establish an affected minion damage component.' };
  if (attackOnly && !profile.attack) return { failure: 'The clause affects attacks, but no selected attack is established.' };
  if (spellOnly && !profile.spell) return { failure: 'The clause affects spells, but no selected spell is established.' };
  if (melee && !profile.types.has('Melee')) return { failure: 'No melee component is established in the selected source part.' };
  if (projectile && !profile.types.has('Projectile')) return { failure: 'No projectile component is established in the selected source part.' };
  if (/\barea\b/.test(description) && !profile.types.has('Area')) return { failure: 'No area component is established in the selected source part.' };
  if (/\btrap\b/.test(description) && !profile.types.has('Trap')) return { failure: 'No trap component is established in the selected source part.' };
  if (/\btotem\b/.test(description) && !profile.types.has('Totem')) return { failure: 'No totem damage actor is established in the selected source part.' };
  if (/\bcrossbow\b/.test(description) && !profile.types.has('Crossbow')) return { failure: 'No crossbow component is established in the selected source part.' };
  if (/\boffering\b/.test(description) && !profile.types.has('Offering')) return { failure: 'No offering component is established in the selected source part.' };
  if (hitOnly && !profile.hit) return { failure: 'The source modifies hits, but a damaging hit is not established.' };
  if (dotOnly && !profile.dot) return { failure: 'The source modifies damage over time, but a damage-over-time component is not established.' };
  if (!profile.hit && !profile.dot && !minionActor) return { failure: 'No damaging component is established for this selected part.' };
  if (!minionActor && !profile.components.size) conditions.push('Confirm an actual damaging component for this selected part; source types alone do not supply damage.');
  if (minionActor && !profile.components.size) conditions.push('Confirm the summoned minion has the affected damage component.');
  if (types.length && profile.hit && profile.dot && (hitOnly || dotOnly)) conditions.push('The selected part has both hit and damage-over-time components; verify the named damage type belongs to the affected component.');
  if (types.length && !types.some(type => profile.components.has(type))) {
    if (profile.components.size) return { failure: 'The selected damage components do not contain ' + types.join(' / ') + ' damage.' };
    conditions.push('Confirm an actual ' + types.join(' / ') + ' damage component in the selected part or weapon.');
  }
  if (scope.includes('non-ailment')) {
    const rows = profile.statSet?.levels.find(row => row.level === profile.group.level)?.statLines ?? [];
    const directDot = profile.types.has('DegenOnlySpellDamage') || [...(profile.statSet?.staticLines ?? []), ...rows].some(line =>
      /(?:deals|damage)\s+\d[\d.,]*\s+(?:physical|fire|cold|lightning|chaos)\s+damage per second/i.test(clean(line.text)));
    if (!directDot) conditions.push('Confirm the recorded damage-over-time component is non-ailment damage.');
  }
  if (melee && projectile || (melee || projectile) && profile.types.has('Melee') && profile.types.has('Projectile'))
    conditions.push('The grant contains both melee and projectile scope; confirm this source affects the intended hit component.');
  if (/with (?:non-command|command) skills|with aftershocks/.test(scope)) conditions.push('Confirm the named command or aftershock component.');
  const why = minionActor ? 'The source explicitly modifies supported minion damage.' :
    'The clause matches ' + [
      attackOnly ? 'attack' : spellOnly ? 'spell' : '',
      melee ? 'melee' : projectile ? 'projectile' : '',
      dotOnly ? 'damage over time' : hitOnly ? 'hit damage' : 'the selected damaging part',
      types.filter(type => profile.components.has(type)).join(' / '),
    ].filter(Boolean).join(' · ') + '.';
  return { why, condition: conditions.join(' ') || undefined };
}

function stateForTail(input: Candidate, text: string): { condition?: string; failure?: string; confirmed?: string } {
  if (!text) return {};
  const tail = text.trim().toLowerCase();
  const context = input.encounter.supportCombat ?? {};
  const named: [RegExp, boolean | undefined, string][] = [
    [/^against bleeding enemies$/, context.enemyBleeding, 'enemy bleeding'],
    [/^against ignited enemies$/, context.enemyIgnited, 'enemy ignited'],
    [/^(?:with hits )?against blinded enemies$/, context.enemyBlinded, 'enemy blinded'],
    [/^against enemies that are on low life$/, context.enemyOnLowLife, 'enemy on Low Life'],
    [/^while you are on low life$/, context.playerOnLowLife, 'player on Low Life'],
    [/^against isolated targets$/, context.enemyIsolated, 'enemy isolated'],
    [/^against immobilised enemies$/, context.enemyImmobilised, 'enemy immobilised'],
    [/^if you have a charge$/, context.hasAnyCharge, 'player has a Charge'],
    [/^when consuming power charges$/, context.consumedPowerCharge, 'Power Charge consumed'],
    [/^while you have stun buildup$/, context.stunBuildup === undefined ? undefined : context.stunBuildup > 0, 'positive Stun Buildup'],
    [/^while you are above 90% of your maximum mana$/, context.manaPercent === undefined ? undefined : context.manaPercent > 90, 'Mana above 90%'],
    [/^against enemies on full life$/, context.targetOnFullLife, 'target on Full Life'],
    [/^if consuming a corpse$/, context.corpsesConsumedOnUse === undefined ? undefined : context.corpsesConsumedOnUse > 0, 'Corpse consumed'],
    [/^if you have a fire infusion$/, input.profile.group.skillInfusion === undefined ? undefined : input.profile.group.skillInfusion === 'fire', 'Fire Infusion'],
    [/^if you have a cold infusion$/, input.profile.group.skillInfusion === undefined ? undefined : input.profile.group.skillInfusion === 'cold', 'Cold Infusion'],
    [/^if you have a lightning infusion$/, input.profile.group.skillInfusion === undefined ? undefined : input.profile.group.skillInfusion === 'lightning', 'Lightning Infusion'],
    [/^if used in weapon set i$/, input.profile.group.weaponSet === undefined ? undefined : input.profile.group.weaponSet === 1, 'Weapon Set I'],
    [/^if used in weapon set ii$/, input.profile.group.weaponSet === undefined ? undefined : input.profile.group.weaponSet === 2, 'Weapon Set II'],
    [/^if a frenzy charge was consumed$/, undefined, 'Frenzy Charge consumed'],
  ];
  const match = named.find(([pattern]) => pattern.test(tail));
  if (match) {
    if (match[1] === false) return { failure: 'The selected context does not establish ' + match[2] + '.' };
    if (match[1] === true) return { confirmed: 'The selected encounter establishes ' + match[2] + '.' };
    return { condition: 'Requires ' + match[2] + '.' };
  }
  if (/^to enemies within 1 metre of you, scaling down to no bonus at 3\.5 metres or further$/i.test(tail)) {
    const distance = input.encounter.distanceMeters;
    if (distance !== undefined && distance >= 3.5) return { failure: 'The supplied distance is outside the source bonus range.' };
    return { condition: 'Source bonus varies with distance; full value requires an enemy within 1 metre.' };
  }
  if (/^to enemies further than 7 metres from you, scaling down to no bonus at 3\.5 metres or closer$/i.test(tail)) {
    const distance = input.encounter.distanceMeters;
    if (distance !== undefined && distance <= 3.5) return { failure: 'The supplied distance is outside the source bonus range.' };
    return { condition: 'Source bonus varies with distance; full value requires a target farther than 7 metres.' };
  }
  return { condition: 'Confirm the exact source condition: ' + text + '.' };
}

function chosenSourceLines(input: Candidate) {
  const profile = input.profile;
  const current = profile.statSet?.levels.find(row => row.level === profile.group.level);
  const lines = [...(profile.statSet?.staticLines ?? []), ...(current?.statLines ?? [])].map(line => clean(line.text));
  for (const support of input.linked) {
    if (support.id === input.support.id) continue;
    const metadata = profile.group.supportMetadata?.[support.id];
    if (metadata?.enabled === false || metadata?.verified === false) continue;
    const sets = support.skillDefinitions.filter(definition => definition.supportRules).flatMap(definition => definition.statSets);
    const set = metadata?.statSetId ? sets.find(row => row.id === metadata.statSetId) : sets.length === 1 ? sets[0] : undefined;
    if (!set) continue;
    lines.push(...(set.staticLines ?? []).map(line => clean(line.text)));
    const selected = metadata?.level === undefined ? undefined : set.levels.find(row => row.level === metadata.level);
    if (selected) lines.push(...selected.statLines.map(line => clean(line.text)));
    else if (set.levels.length) {
      // Only retain clauses invariant across every recorded row when level is unknown.
      for (const line of set.levels[0].statLines.map(row => clean(row.text))) {
        if (set.levels.every(row => row.statLines.some(stat => clean(stat.text) === line))) lines.push(line);
      }
    }
  }
  return lines;
}

const cannotCrit = /^(?:(?:Supported )?Skills?|Hits|Supported Attacks|Supported Spells) cannot (?:deal |be )?Critical Hits$|^Cannot deal Critical Hits$|^Cannot Critically Hit$|^Cannot Crit$/i;
function sameScope(a: Clause, b: Clause) {
  return a.scope === b.scope && a.actor.toLowerCase() === b.actor.toLowerCase();
}
function suppresses(scope: string, drawback: Clause, profile: Profile) {
  if (drawback.tail || (drawback.direction !== 'none' && !(drawback.direction === 'less' && drawback.amount >= 100))) return false;
  const typed = typedScope(drawback.scope);
  const relevant = typedScope(scope);
  // A prohibition may suppress a newly gained damage type even when that
  // type was not present before this candidate was considered.
  const genericActor = /^Supported Skills$/i.test(drawback.actor) && !profile.minion;
  if (!scopeCheck(profile, drawback.actor, drawback.scope).why &&
      !(genericActor && relevant.length && typed.length && relevant.every(type => typed.includes(type)) &&
        !/\b(?:attack|spell|melee|projectile|area|hit|over time|trap|totem)\b/i.test(drawback.scope))) return false;
  if (drawback.scope === 'damage') return true;
  if (drawback.scope === scope.toLowerCase()) return true;
  return typed.length > 0 && relevant.length > 0 && relevant.every(type => typed.includes(type)) ||
    typed.length > 0 && relevant.length === 0 && profile.components.size > 0 && [...profile.components].every(type => typed.includes(type));
}

export function damageFacts(input: Candidate): Finding {
  const benefits: Fact[] = [], tradeoffs: string[] = [], rejected: string[] = [];
  const entries = input.lines.map(line => ({ original: line, text: clean(line) }));
  const currentLines = chosenSourceLines(input);
  const noCritical = [...entries.map(entry => entry.text), ...currentLines].some(line => cannotCrit.test(line));
  const ownNegatives = entries.map(entry => damageClause(entry.text))
    .filter((clause): clause is Clause => !!clause && ['less', 'reduced', 'none'].includes(clause.direction));
  const negatives = [...ownNegatives, ...currentLines.map(damageClause)
    .filter((clause): clause is Clause => !!clause && ['less', 'reduced', 'none'].includes(clause.direction))];
  const direct = (line: string, why: string, condition?: string) => benefits.push({ goal: 'damage', line, why, condition });
  for (const { original, text } of entries) {
    if (cannotCrit.test(text)) { tradeoffs.push(original + ' · Critical-hit damage and critical-hit triggers may be lost.'); continue; }
    const clause = damageClause(text);
    if (clause) {
      const check = scopeCheck(input.profile, clause.actor, clause.scope);
      if (['less', 'reduced', 'none'].includes(clause.direction)) {
        tradeoffs.push(original + (check.failure ? ' · ' + check.failure : ' · Damage drawback in the stated scope.'));
        continue;
      }
      if (!(clause.amount > 0)) continue;
      if (check.failure) { rejected.push(original + ' · ' + check.failure); continue; }
      const scenario = stateForTail(input, clause.tail);
      if (scenario.failure) { rejected.push(original + ' · ' + scenario.failure); continue; }
      const negating = negatives.find(drawback => suppresses(clause.scope, drawback, input.profile) ||
        ownNegatives.includes(drawback) && !clause.tail && !drawback.tail && sameScope(clause, drawback) &&
          (clause.direction === 'more' && drawback.direction === 'less' &&
            (1 + clause.amount / 100) * (1 - drawback.amount / 100) <= 1 ||
            clause.direction === 'increased' && drawback.direction === 'reduced' && drawback.amount >= clause.amount));
      if (negating) { rejected.push(original + ' · Its scope is erased or outweighed by ' + negating.line + '.'); continue; }
      direct(original, [check.why, scenario.confirmed].filter(Boolean).join(' '),
        [check.condition, scenario.condition].filter(Boolean).join(' ') || undefined);
      continue;
    }
    const consume = /^Supported Skills Consume (Freeze on enemies|Enemy Fully Broken Armour) to deal (\d+(?:\.\d+)?)% more Damage$/i.exec(text);
    const rage = /^Supported Skills spend (\d+) Rage if possible to deal (\d+(?:\.\d+)?)% more Damage$/i.exec(text);
    const minionPact = /^Supported Skills remove (\d+(?:\.\d+)?)% of your maximum Life from a nearby Minion on use to deal (\d+(?:\.\d+)?)% more damage$/i.exec(text);
    if (consume || rage || minionPact) {
      const check = scopeCheck(input.profile, 'Supported Skills', 'damage');
      const context = input.encounter.supportCombat ?? {};
      const prerequisite = consume ? (/^freeze/i.test(consume[1]) ? context.targetFrozen : context.targetArmourFullyBroken)
        : rage ? context.rage === undefined ? undefined : context.rage >= Number(rage[1]) : undefined;
      const name = consume?.[1] ?? (rage ? rage[1] + ' Rage' : 'sufficient Life on a nearby Minion');
      const magnitude = Number(consume?.[2] ?? rage?.[2] ?? minionPact?.[2]);
      if (check.failure || prerequisite === false || !(magnitude > 0) ||
        negatives.some(drawback => suppresses('damage', drawback, input.profile))) {
        rejected.push(original + ' · ' + (check.failure ?? (prerequisite === false ? 'The encounter does not satisfy ' + name + '.' : 'The relevant damage is unavailable or suppressed.')));
      } else {
        direct(original, 'The source grants more damage only by paying the explicit prerequisite.',
          [check.condition, 'Requires ' + name + ' before each applicable use; repeated availability and consumption are unresolved.'].filter(Boolean).join(' '));
      }
      tradeoffs.push(original + ' · Consumes or spends the stated resource or target state.');
      continue;
    }
    const crit = critPattern.exec(text);
    if (crit) {
      if (['less', 'reduced'].includes(crit[2].toLowerCase())) { tradeoffs.push(original + ' · Critical-hit drawback.'); continue; }
      if (!input.profile.hit || input.profile.minion || noCritical) {
        rejected.push(original + ' · A compatible critical-hit component is not established or an active source forbids critical hits.');
        continue;
      }
      const scenario = stateForTail(input, crit[3].trim());
      if (scenario.failure) { rejected.push(original + ' · ' + scenario.failure); continue; }
      direct(original, 'An explicit critical-hit modifier applies to the selected hit context. ' + (scenario.confirmed ?? ''),
        ['Requires a positive base critical chance.', scenario.condition].filter(Boolean).join(' '));
      continue;
    }
    const gain = gainPattern.exec(text);
    if (gain && Number(gain[2]) > 0) {
      const scope = (gain[3] ?? '') + ' damage with hits';
      const source = input.profile.gainInputs ? { ...input.profile, components: input.profile.gainInputs } : input.profile;
      const check = scopeCheck(source, gain[1], scope.toLowerCase());
      const target = gain[4] as DamageType;
      const scenario = stateForTail(input, gain[5].trim());
      if (check.failure || scenario.failure || negatives.some(drawback => suppresses(target + ' damage', drawback, input.profile))) {
        rejected.push(original + ' · ' + (check.failure ?? scenario.failure ?? 'The gained damage type is suppressed by a source drawback.'));
        continue;
      }
      direct(original, 'The source explicitly gains ' + target + ' damage from a matching hit component.',
        [check.condition, scenario.condition, input.profile.components.size ? undefined : 'Confirm a contributing base hit component.'].filter(Boolean).join(' ') || undefined);
      continue;
    }
    const penetration = /^Supported Skills Penetrate (\d+(?:\.\d+)?)% of Enemy (Elemental|Fire|Cold|Lightning|Chaos) Resistances?$/i.exec(text);
    if (penetration && Number(penetration[1]) > 0) {
      const types = penetration[2].toLowerCase() === 'elemental' ? elemental : damageTypes.filter(type => type.toLowerCase() === penetration[2].toLowerCase());
      if (!input.profile.hit || input.profile.minion || !types.some(type => input.profile.components.has(type))) {
        rejected.push(original + ' · No matching player hit damage component is established.'); continue;
      }
      if (Number.isFinite(input.encounter.enemy) && input.encounter.enemy <= 0) {
        rejected.push(original + ' · The supplied enemy resistance is not positive.'); continue;
      }
      direct(original, 'The hit contains a matching damage component and the source modifies its enemy resistance.',
        Number.isFinite(input.encounter.enemy) ? undefined : 'Requires positive enemy resistance in the selected encounter.');
    }
  }
  return { benefits, tradeoffs: [...new Set([...tradeoffs, ...(benefits.length ? rejected : [])])], blocked: benefits.length ? [] : [...new Set(rejected)] };
}
