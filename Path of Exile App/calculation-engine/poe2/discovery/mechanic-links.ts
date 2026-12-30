import type { Profile, ResearchMatch } from './link-signals.ts';

// Each side must prove its own role. A tag can establish a weapon or skill
// family, but cannot itself prove a hit, charge gain, ailment or other event.
type Evidence = (p: Profile) => string | undefined;
type Rule = {
  topic: string;
  cause: Evidence;
  payoff: Evidence;
  score: number;
  explain: (a: string, b: string) => string;
  condition?: string;
  scaling?: boolean;
};
const source = (pattern: RegExp, reject?: RegExp): Evidence => p =>
  p.lines.find(line => pattern.test(line) && !reject?.test(line));
const gear = (pattern: RegExp, reject?: RegExp): Evidence => {
  const match = source(pattern, reject);
  return p => p.kind !== 'skill' ? match(p) : undefined;
};
const tagged = (p: Profile, ...labels: string[]) => labels.every(tag => p.tags?.includes(tag));
const tagLine = (p: Profile) => 'Skill tags · ' + p.tags?.join(', ');
const ordinary = (p: Profile) => !p.tags?.some(t =>
  ['Minion', 'Totem', 'Trap', 'Companion', 'Trigger', 'Meta', 'Herald'].includes(t));
const hit = (p: Profile) => ordinary(p) && tagged(p, 'Hit');
const chaosDebuff: Evidence = p => p.kind === 'skill' && tagged(p, 'Chaos') &&
  p.lines.some(l => /debuff/i.test(l)) ? source(/(?:deals? \S+ chaos damage per second|(?:applies|deals) [^.]*chaos damage over time)/i)(p) : undefined;
const minion: Evidence = p => tagged(p, 'Minion') ? source(/(?:summon\w*|rais\w*|creat\w*|reviving) [^.]*?(?:minion|skeleton|skele[t]|zombie|hound|spirits?|spectres?|reaver|army|warrior|construct|companion)/i, /in place of corpses/i)(p) : undefined;
const chargeCost: Evidence = p => source(/\bconsum\w* (?:all |your |an? |up to \d+ )*(?:power|frenzy|endurance) charges?\b/i,
  /cannot|does not|instead|do not already|chance (?:not to|to not)|when you consume/i)(p);
const offensive = /cannot|can't|against you|(?:unaffected|immune) (?:by|to)|on you\b|enemies inflict|your minions|reduced chance|less chance/i;
const fireSpell: Evidence = p => hit(p) && tagged(p, 'Fire', 'Spell') &&
  (tagged(p, 'Projectile') || tagged(p, 'AoE')) ? tagLine(p) : undefined;
const skillLine = (tags: string[], pattern: RegExp): Evidence => p =>
  tagged(p, ...tags) ? source(pattern)(p) : undefined;
const bowAttack: Evidence = p => hit(p) && tagged(p, 'Attack', 'Projectile') && p.requirements?.includes('Bow')
  ? 'Requires Bow · ' + tagLine(p) : undefined;
const rules: Rule[] = [
  {
    topic: 'Empowered zombies', score: 114,
    cause: source(/Raise Zombie does not consume a Corpse or Power Charge/i),
    payoff: skillLine(['Minion'], /consume a corpse or power charge to create a short-lived zombie/i),
    explain: (a, b) => a + ' removes the Corpse or Power Charge cost of ' + b + ' and empowers the zombies it raises.',
    condition: 'Raising a zombie deals Physical damage to you based on your maximum Life and Energy Shield.',
  },
  {
    topic: 'Heat', score: 103,
    cause: source(/heat builds up on your crossbow/i),
    payoff: source(/consumes \d+ heat if possible/i),
    explain: (a, b) => 'Build Heat by firing ' + a + ', then spend it on ' + b + ' for the extra Fire damage.',
  },
  {
    topic: 'Grenade detonation', score: 102,
    cause: skillLine(['Grenade', 'Attack'], /grenade/i),
    payoff: source(/cause any grenades in its area of effect to also explode/i),
    explain: (a, b) => 'Place ' + a + ' first. Aim the explosion from ' + b + ' over the grenade to set it off early.',
  },
  {
    topic: 'Spirit reservation', score: 84,
    cause: p => tagged(p, 'Persistent', 'Minion') && minion(p) ? tagLine(p) : undefined,
    payoff: gear(/^\+\d+ to (?:maximum )?Spirit (?:per |for each |for every )/i),
    explain: (a, b) => 'Use the additional Spirit from ' + b + ' to help reserve ' + a + '. Check the Spirit cost at your gem level.',
    condition: 'Check what the passive requires and whether any of the minions are free to reserve.',
  },
  {
    topic: 'Undead minions', score: 94,
    cause: p => tagged(p, 'Undead') ? minion(p) : undefined,
    payoff: gear(/per undead minion/i),
    explain: (a, b) => 'Each active Undead minion from ' + a + ' counts toward the bonus on ' + b + '. Check how many you can keep alive.',
  },
  {
    topic: 'Spell damage from Mana', score: 79,
    cause: p => hit(p) && tagged(p, 'Spell') && !tagged(p, 'Channelling') &&
      !p.lines.some(l => /damage over time/i.test(l)) ? tagLine(p) : undefined,
    payoff: source(/non-channelling spells gain .* damage .* mana/i),
    explain: (a, b) => a + ' is a non-channelling spell. ' + b + ' adds damage to its hits based on Mana.',
    condition: 'Check Mana costs and recovery at your chosen cast rate.',
  },
  {
    topic: 'Attribute scaling', score: 80,
    cause: p => hit(p) && tagged(p, 'Attack', 'Lightning') ? tagLine(p) : undefined,
    payoff: gear(/adds .* lightning damage to attacks per \d+ intelligence/i),
    explain: (a, b) => b + ' adds Lightning damage to attacks such as ' + a + ' for each Intelligence threshold you reach.',
  },
  {
    topic: 'Bow attack speed', score: 76, scaling: true, cause: bowAttack,
    payoff: p => p.equipment === 'Bow' ? source(/^100% increased attack speed/i)(p) : undefined,
    explain: (a, b) => b + ' lets you use ' + a + ' more often. Look for effects that reward repeated hits.',
    condition: 'The bow also deals less Attack Damage. Compare damage per hit and resource use.',
  },
  {
    topic: 'Quiver bonuses', score: 68, scaling: true, cause: bowAttack,
    payoff: gear(/increased bonuses gained from equipped quiver/i),
    explain: (a, b) => 'Use a quiver with bonuses that affect ' + a + '. ' + b + ' increases those bonuses.',
    condition: 'The benefit depends on the quiver you equip.',
  },
  {
    topic: 'Chaos damage over time', score: 101, cause: chaosDebuff,
    payoff: source(/spreads .+other Chaos damage over time Debuffs/i),
    explain: (a, b) => 'Apply ' + a + ' and ' + b + ' to the same enemy. On death, ' + b + ' can carry the Chaos debuff to nearby targets.',
  },
  {
    topic: 'Chaos damage over time', score: 100, cause: chaosDebuff,
    payoff: source(/bombards enemies afflicted by Chaos damage over time Debuffs/i),
    explain: (a, b) => 'Apply the Chaos debuff with ' + a + ' so ' + b + ' can bombard that target. Refresh the debuff when it expires.',
  },
  {
    topic: 'Chaos damage over time', score: 94, cause: chaosDebuff,
    payoff: gear(/(?:increased|more) chaos damage over time/i, /no damage over time/i), scaling: true,
    explain: (a, b) => 'Use ' + b + ' to scale the ongoing Chaos debuff from ' + a + '. A bonus limited to hits would miss this damage.',
  },
  {
    topic: 'Fire spell summons', score: 96, cause: fireSpell,
    payoff: source(/fire (?:area )?spells? (?:you use yourself|summon)|projectiles from fire spells summon/i),
    explain: (a, b) => 'Cast ' + a + ' yourself to summon spirits through ' + b + '. The limit applies to each cast, even if several projectiles hit.',
  },
  {
    topic: 'Minion damage', score: 86, cause: minion,
    payoff: gear(/minions (?:deal|have|gain) .*(?:increased|more|as extra|added) damage$/i, /taken|reduced|less damage|while|against|if |per /i),
    scaling: true, explain: (a, b) => b + ' explicitly increases damage dealt by minions summoned with ' + a + '.',
  },
  {
    topic: 'Reviving minions', score: 94,
    cause: skillLine(['Minion'], /summon [^.]*reviving skeletal/i),
    payoff: source(/reviving minions (?:can be used )?in place of corpses/i),
    explain: (a, b) => b + ' lets corpse-consuming skills use the reviving skeletons from ' + a + '.',
    condition: 'Account for the slower revival before spending more minions.',
  },
  {
    topic: 'Minion levels', score: 90, cause: minion, scaling: true,
    payoff: gear(/(?:to (?:the )?level of all|raises the level of all|grants levels to) minion skills/i),
    explain: (a, b) => b + ' raises the level of Minion skills such as ' + a + '. Check the resulting summon stats at the new level.',
  },
  {
    topic: 'Totems', score: 89, cause: skillLine(['Totem'], /(?:raise|summon|place|limit [\d.]+) .{0,24}totems?\b/i),
    payoff: gear(/to maximum number of summoned totems|when you summon a totem/i),
    explain: (a, b) => 'Summoning a totem with ' + a + ' brings the totem effect on ' + b + ' into play.',
  },
  {
    topic: 'Charge consumption', score: 90, cause: chargeCost,
    payoff: source(/when you consume a charge, trigger elemental surge/i),
    explain: (a, b) => 'Spend a charge with ' + a + ' to trigger the surge from ' + b + '. Supply charges between uses.',
  },
  {
    topic: 'Power Charges', score: 98,
    cause: p => p.requirements?.includes('Quarterstaff') && chargeCost(p)?.includes('Power Charge') ? chargeCost(p) : undefined,
    payoff: gear(/quarterstaff skills that consume power charges count as consuming/i), scaling: true,
    explain: (a, b) => b + ' increases the number of charges that count for ' + a + '. You still need a Power Charge to consume.',
  },
  {
    topic: 'Frenzy Charges', score: 96, cause: p => chargeCost(p)?.includes('Frenzy Charge') ? chargeCost(p) : undefined,
    payoff: gear(/benefits from consuming frenzy charges/i), scaling: true,
    explain: (a, b) => 'When ' + a + ' spends a Frenzy Charge, ' + b + ' can double the benefit of consuming it.',
  },
  {
    topic: 'Shock', score: 98,
    cause: p => hit(p) && tagged(p, 'Lightning') && !p.blocks.has('Shock')
      ? source(/(?:more|high) chance to Shock|applies Shock to all/i, offensive)(p) : undefined,
    payoff: source(/shocked enemy (?:is|in)|per \d+% shock effect on enemy|when you shock enemies|targets can be affected by two of your shocks/i),
    explain: (a, b) => 'Use the increased Shock chance from ' + a + ' to set up ' + b + '. The payoff depends on actually shocking the enemy.',
  },
  {
    topic: 'Shock', score: 88,
    cause: p => hit(p) && tagged(p, 'Lightning') && !p.blocks.has('Shock')
      ? source(/(?:chance to shock|shock effect|magnitude of shock|deals .+ lightning damage)/i, offensive)(p) : undefined,
    payoff: gear(/(?:increased chance to shock|increased magnitude of shock|targets can be affected by two of your shocks)/i, offensive),
    explain: (a, b) => 'Use ' + b + ' for the Shock component of ' + a + '. Check your chance to inflict Shock on the intended enemy.', scaling: true,
  },
  {
    topic: 'Detonation', score: 96, cause: p => tagged(p, 'Detonator') && !tagged(p, 'Trap') ? tagLine(p) : undefined,
    payoff: source(/(?:detonate|explode)[^.]*?(?:hit by|with) a detonator skill/i),
    explain: (a, b) => 'Set up ' + b + ' first, then hit its area with ' + a + ' to trigger the detonation.',
  },
  {
    topic: 'Combo', score: 88, cause: p => hit(p) && tagged(p, 'Strike') ? tagLine(p) : undefined,
    payoff: source(/build combo by successfully striking/i),
    explain: (a, b) => 'Use ' + a + ' to land Strikes and build the Combo needed for ' + b + '.',
  },
  {
    topic: 'Bow projectiles', score: 85, cause: bowAttack,
    payoff: gear(/^(?:bow attacks|bow skills|skills) (?:have [^.]*(?:chance to )?)?fire (?:an? |[\d+]+ )?additional projectiles?/i),
    explain: (a, b) => b + ' adds a way to fire extra projectiles with ' + a + '. Check any limits on secondary projectiles.', scaling: true,
  },
  {
    topic: 'Critical spell hits', score: 52,
    cause: p => hit(p) && tagged(p, 'Spell') && !p.blocks.has('Critical hits') ? tagLine(p) : undefined,
    payoff: gear(/trigger .+ on critical hit with spells|base critical hit chance for spells/i),
    explain: (a, b) => 'Build around critical spell hits with ' + a + ' and ' + b + '. Each hit must still pass the critical hit check.',
  },
  {
    topic: 'Rare kills', score: 91,
    cause: source(/(?:when you kill a rare monster|on killing a rare monster)/i),
    payoff: source(/(?:culling strike threshold against rare|power of slain rare|^culling strike$|when you kill a rare monster|on killing a rare monster)/i),
    explain: (a, b) => 'Plan ' + b + ' around finishing rare enemies to activate ' + a + '. Check who receives credit for the kill.',
    condition: 'This interaction needs a rare monster to kill. It can go idle in a boss fight.',
  },
];

for (const name of ['Power', 'Frenzy', 'Endurance']) {
  const charge = name + ' Charge';
  const produces = new RegExp('\\b(?:gain(?:s|ing)?|grant(?:s|ing)?|generate[sd]?) (?:you )?(?:a |an |\\d+ )?' + charge + 's?\\b', 'i');
  const spends = new RegExp('\\bconsum\\w* (?:all |your |an? |up to \\d+ )*' + charge + 's?\\b|per ' + charge + ' consumed\\b|or ' + charge + ' to create', 'i');
  const isCost = source(spends, /does not consume|which do not already|count as consuming|when you consume|instead of|without consuming|chance to not|not consume|you would consume|benefits from consuming/i);
  const provides = source(produces, /cannot|can.t gain|instead of|would gain|when you gain|not gain|maximum number|on reaching maximum|no .+ gain/i);
  rules.push({
    topic: charge + 's', cause: provides, payoff: p => p.kind === 'skill' ? isCost(p) : undefined,
    score: 99, explain: (a, b) => 'Generate ' + charge + 's with ' + a + ' before using ' + b + '. Check the gain condition between uses.',
  });
}
for (const type of ['Fire', 'Cold', 'Lightning']) {
  const name = type + ' Infusion';
  rules.push({
    topic: name, score: 100,
    cause: source(new RegExp('(?:leav(?:es?|ing)(?: behind)?|creat(?:e|es|ing)|drop(?:s|ping)?) (?:an? |one |\\d+ )?' + name, 'i'), /instead of|cannot|does not/i),
    payoff: source(new RegExp('consum(?:e|es|ing) (?:an? |one )?' + name, 'i'), /instead of|cannot|does not/i),
    explain: (a, b) => 'Collect the ' + name + ' from ' + a + ' before casting ' + b + ' to activate its infused effect.',
  });
}
for (const attribute of ['Strength', 'Dexterity', 'Intelligence', 'maximum Mana', 'maximum Life']) {
  const flat = new RegExp('^\\+[\\d().\\-]+ to (?:' + attribute + (attribute.startsWith('maximum') ? '' : '|all Attributes') + ')\\b', 'i');
  const scaling = new RegExp('(?:per (?:\\d+ |point of )?(?:of )?(?:your )?|for each \\d+ |\\d+% of (?:your )?)' + attribute + '\\b', 'i');
  rules.push({
    topic: attribute, score: attribute.startsWith('maximum') ? 46 : 62,
    cause: p => p.lines.filter(line => flat.test(line)).sort((a,b) => highRoll(b) - highRoll(a))[0],
    payoff: source(scaling, /cost|sacrifice|lose|spend|regenerat|taken|monster|enem|require|minion|reduced|less|no benefit|below |above |recover|leech|reserved/i),
    explain: (a, b) => a + ' adds ' + attribute + '. ' + b + ' bases its effect on that stat, so compare the total after equipping both.',
    scaling: true,
  });
}
for (const slot of ['Ring', 'Quiver', 'Amulet']) {
  const bonus = new RegExp('increased bonuses gained from (?:left |right )?Equipped (?:Rings and )?' + slot, 'i');
  rules.push({
    topic: slot + ' bonuses', score: 88, scaling: true,
    cause: p => p.equipment === slot ? p.lines.filter(l =>
      /^(?:\+?[\d(].*(?:% increased| to | chance)|adds [\d(])/i.test(l) &&
      !/requirements|taken|reduced|less|socketed|^-|^\(-/i.test(l))
      .sort((a, b) => highRoll(b) - highRoll(a))[0] : undefined,
    payoff: source(bonus),
    explain: (a, b) => b + ' increases bonuses from the equipped ' + slot.toLowerCase() + '. Compare the numeric rolls on ' + a + ' before and after the bonus.',
    condition: 'Check the slot and any penalties on the item. A fixed rule or granted skill may not scale.',
  });
}
rules.push({
  topic: 'Ring bonuses', score: 99, scaling: true,
  cause: source(/increased bonuses gained from (?:left|right) equipped ring/i),
  payoff: source(/increased bonuses gained from equipped rings and amulets|\+1 Ring Slot/i),
  explain: (a, b) => 'Both ' + a + ' and ' + b + ' reward investment in rings. Keep the strongest numeric rolls in the slots specified by ' + a + '.',
});

function highRoll(line: string) {
  return Math.max(0, ...(line.match(/\d+/g) ?? []).map(Number));
}

// Compile once for a snapshot. Store only matching evidence, not a dense
// cross-product of all catalog records.
export function mechanicIndex<T extends Profile>(records: Iterable<T>) {
  const rows = [...records];
  type Entry = { rule: Rule; line: string; partners: Map<T, string>; reverse: boolean };
  const index = new Map<T, Entry[]>();
  function bind(rule: Rule, from: Map<T, string>, partners: Map<T, string>, reverse: boolean) {
    if (!partners.size) return;
    for (const [row, line] of from) {
      const entries = index.get(row) ?? [];
      entries.push({ rule, line, partners, reverse });
      index.set(row, entries);
    }
  }
  for (const rule of rules) {
    const causes = new Map<T, string>(), effects = new Map<T, string>();
    for (const row of rows) {
      const cause = rule.cause(row), effect = rule.payoff(row);
      if (cause) causes.set(row, cause);
      if (effect) effects.set(row, effect);
    }
    bind(rule, causes, effects, false);
    bind(rule, effects, causes, true);
  }
  // Exact names in active effect text are stronger evidence than matching
  // keywords. Only match unambiguous, cuttable, multi-word skill names.
  const names = new Map<string, T>();
  const ambiguous = new Set<string>();
  for (const row of rows) {
    if (!row.cuttable || !row.name.includes(' ')) continue;
    if (names.has(row.name)) ambiguous.add(row.name);
    names.set(row.name, row);
  }
  for (const name of ambiguous) names.delete(name);
  if (names.size) {
    const pattern = new RegExp('\\b(?:' + [...names.keys()].map(name =>
      name.replace(/[.*+?^$}{()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'g');
    for (const row of rows) for (const line of row.lines) {
      if (/^(?:grants? |trigger )/i.test(line)) continue;
      for (const match of line.matchAll(pattern)) {
        const name = match[0];
        if (/as an? $/i.test(line.slice(0, match.index))) continue;
        const target = names.get(name)!;
        if (row.name === name) continue;
        const rule: Rule = {
          topic: 'Named skill', score: 107, cause: () => line, payoff: () => tagLine(target),
          explain: (a, b) => a + ' explicitly modifies or interacts with ' + b + '.',
        };
        const left = new Map([[row, line]]), right = new Map([[target, target.lines.at(-1) ?? tagLine(target)]]);
        bind(rule, left, right, false);
        bind(rule, right, left, true);
      }
    }
  }
  return (seed: T) => {
    const matches = new Map<T, ResearchMatch>();
    for (const { rule, line, partners, reverse } of index.get(seed) ?? []) {
      for (const [row, other] of partners) {
        if (seed === row || row.blocks.has(rule.topic) || seed.blocks.has(rule.topic)) continue;
        const [a, b] = reverse ? [row, seed] : [seed, row];
        const input = reverse ? other : line;
        const charges = rule.topic.endsWith(' Charges');
        const drawback = charges && a.lines.find(l => l.includes(rule.topic) && /^Lose all/i.test(l));
        const lock = charges && b.lines.find(l => l.includes(rule.topic) && /cannot gain/i.test(l));
        const attribute = /^(?:Strength|Intelligence|Dexterity)$/.test(rule.topic);
        const amount = highRoll(input);
        const roll = attribute ? Math.min(25, Math.floor(amount / 2)) :
          /^maximum|bonuses/.test(rule.topic) ? Math.min(8, Math.floor(amount / 10)) : 0;
        // A small incidental stat on a unique should not define that unique.
        // In reverse, a build explicitly stacking the stat does want flat rolls.
        const incidental = !reverse && a.kind === 'unique' &&
          (attribute && amount < 40 || rule.topic.startsWith('maximum')) ? 38 : 0;
        const score = rule.score + roll - incidental - (drawback ? 19 : 0) - (/chance to gain/i.test(input) ? 4 : 0);
        if ((matches.get(row)?.score ?? 0) >= score) continue;
        const condition = [rule.condition, drawback, lock].filter(Boolean).join(' · ');
        matches.set(row, {
          topic: rule.topic, score, source: line, evidence: other,
          relationship: rule.scaling ? 'Scaling' : 'Condition',
          reason: rule.explain(a.name, b.name), ...(condition ? { condition } : {}),
        });
      }
    }
    return matches;
  };
}
