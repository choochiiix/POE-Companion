import { titleCase, weaponName } from './labels.ts';
import type { Entity, Clause, Emit, Mapper, Scope, Rule } from './types.ts';

// Pinned keyword:ElementalAilments lists these five. Flammability, poison and
// repeated applications of one ailment never increase this distinct count.
export const elements = ['ignite', 'chill', 'freeze', 'shock', 'electrocute'] as const;
const amount = String.raw`(?:[1-9]\d*|\([1-9]\d*-[1-9]\d*\))`;
const flat = new RegExp(
  '^Adds (' +
    amount +
    ') to (' +
    amount +
    ') (Physical|Fire|Cold|Lightning|Chaos) Damage( to Attacks| to Spells)?$',
  'i',
);
const gain = new RegExp(
  '^(Attacks |Supported Skills )?Gain (' +
    amount +
    ')% of (Physical|Fire|Cold|Lightning|Chaos) Damage as Extra (Physical|Fire|Cold|Lightning|Chaos) Damage$',
  'i',
);
const taken = new RegExp(
  '^Enemies take (' +
    amount +
    ')% increased Damage for each Elemental Ailment type among your Ailments on them$',
  'i',
);
const dealt = new RegExp(
  '^(' + amount + ')% increased Damage for each type of Elemental Ailment on Enemy$',
  'i',
);
const contributes =
  /^(Physical|Lightning|Cold|Chaos|Fire) Damage from Hits( with Supported Skills)? also Contributes to (Shock Chance|Freeze Buildup|Electrocute Buildup|Flammability and Ignite Magnitudes)$/i;
const conversion =
  /^(?:Converts )?([1-9]\d?|100)% of (Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage (Converted )?to (Physical|Fire|Cold|Lightning|Chaos) Damage$/i;
const special: Record<string, [string, string]> = {
  base_chaos_damage_can_ignite: ['chaos', 'ignite'],
  chaos_damage_can_shock: ['chaos', 'shock'],
  chaos_damage_can_freeze: ['chaos', 'freeze'],
  physical_damage_can_freeze: ['physical', 'freeze'],
  base_lightning_damage_can_electrocute: ['lightning', 'electrocute'],
};

/** Use the same scope and stat checks for the graph and for the exact socket group. */
export function contributionOf(
  text: string,
  supported: boolean,
  ids: string[] = [],
  stats: Record<string, number> = {},
) {
  const line = contributes.exec(text);
  const stat = ids.find((key) => Object.hasOwn(special, key));
  const lightning =
    supported &&
    /^Lightning Damage from Supported Skills Contributes to Electrocution Buildup$/i.test(text);
  if (!line && !lightning && (!stat || text)) return;
  const structured = stat ? special[stat] : undefined;
  const input = line ? line[1]!.toLowerCase() : lightning ? 'lightning' : structured?.[0];
  const what = line
    ? line[3]!.toLowerCase().split(' ')[0]
    : lightning
      ? 'electrocute'
      : structured?.[1];
  const state = what === 'flammability' ? 'ignite' : what;
  if (
    !input ||
    !state ||
    (line && Boolean(line[2]) !== supported) ||
    (stat && (stats[stat] !== 1 || structured?.[0] !== input || structured[1] !== state)) ||
    (supported && ids.length && !stat)
  )
    return;
  return { input, state, stat };
}
function verifiedAmounts(text: string) {
  return [...text.matchAll(/\((\d+)-(\d+)\)/g)].every((x) => Number(x[1]) <= Number(x[2]));
}

function delivery(entity: Entity, c: Clause, emit: Emit) {
  if (entity.weapon) {
    const w = weaponName(entity.weapon);
    emit(c, {
      family: 'delivery',
      effect: 'enables',
      gives: 'weapon:' + w,
      summary: 'Equip ' + entity.name + ' in the active set as a ' + w.replaceAll('-', ' ') + '.',
      mapping: 'structured',
      scope: { hand: 'main', slot: 'main-hand' },
      priority: 1,
    });
    if ((entity.baseStats?.physical_damage_min ?? 0) > 0) {
      emit(c, {
        family: 'delivery',
        effect: 'adds',
        gives: 'hit:physical',
        needs: ['weapon:' + w],
        mapping: 'structured',
        reason: 'The active weapon has a positive base physical damage range.',
        summary: 'A compatible weapon attack can carry the base Physical damage.',
        scope: { event: 'attack hit', hand: 'main', local: true },
        priority: 1,
      });
    }
  }
  if (
    entity.kind !== 'skill' ||
    (entity.primaryDefinition && c.definition !== entity.primaryDefinition)
  )
    return;
  const types = new Set(entity.types?.map((x) => x.toLowerCase()));
  if (
    entity.manual !== true ||
    ['minion', 'proxy', 'usedbyproxy', 'trap', 'totem', 'triggered', 'inbuilttrigger', 'mine'].some(
      (t) => types.has(t),
    )
  )
    return;
  const weapons = (entity.weapons ?? [])
    .filter((w) => w && !/^(any|none|unarmed)$/i.test(w))
    .map((w) => 'weapon:' + weaponName(w));
  if (types.has('attack'))
    emit(c, {
      family: 'delivery',
      effect: 'enables',
      gives: 'used:attack',
      ...(weapons.length ? { any: weapons } : {}),
      mapping: 'structured',
      summary:
        entity.name + ' can be used as a direct Attack. An effect on use need not wait for a hit.',
      scope: { actor: 'player', event: 'use', skill: entity.id },
      priority: 1,
    });
  if (!types.has('hit')) return;
  for (const kind of ['attack', 'spell'])
    if (types.has(kind)) {
      emit(c, {
        family: 'delivery',
        effect: 'enables',
        gives: 'hit:' + kind,
        ...(weapons.length ? { any: weapons } : {}),
        mapping: 'structured',
        summary: entity.name + ' can deliver a direct ' + kind + ' hit.',
        scope: { actor: 'player', event: 'hit', skill: entity.id },
        priority: 2,
      });
    }
}

function damage(entity: Entity, c: Clause, emit: Emit) {
  const t = c.text,
    supported = entity.kind === 'support',
    isSkill = entity.kind === 'skill';
  // Secondary skills granted by a support have their own hits. Their intrinsic
  // split does not convert the selected player's supported attack.
  if (supported && entity.primaryDefinition && entity.primaryDefinition !== c.definition) return;
  const scope: Scope = { actor: 'player', target: 'enemy', event: 'hit', supported };
  const match = flat.exec(t);
  if (match && ((!entity.weapon && !match[4]) || (entity.weapon && match[4]))) return;
  if (match && ['unique', 'base', 'affix', 'augment'].includes(entity.kind)) {
    const type = match[3]!.toLowerCase();
    const local = !!entity.weapon;
    const need = local
      ? 'weapon:' + weaponName(entity.weapon!)
      : /spells/i.test(match[4]!)
        ? 'hit:spell'
        : 'hit:attack';
    emit(c, {
      family: 'delivery',
      effect: 'adds',
      gives: 'hit:' + type,
      needs: [need],
      scope: {
        ...scope,
        damage: type,
        local,
        stage: 'base',
        event: need === 'hit:spell' ? 'spell hit' : 'attack hit',
      },
      summary:
        entity.name +
        ' adds ' +
        match[1] +
        ' to ' +
        match[2] +
        ' ' +
        titleCase(type) +
        ' damage ' +
        (local ? 'to attacks with this weapon.' : match[4]!.trim().toLowerCase() + '.'),
      priority: 3,
    });
    return;
  }
  const action =
    isSkill && entity.types?.includes('Attack')
      ? 'hit:attack'
      : isSkill && entity.types?.includes('Spell')
        ? 'hit:spell'
        : undefined;
  const converted = conversion.exec(t);
  if (converted && !supported && Boolean(converted[3]) !== /^Converts /i.test(t)) {
    const base = converted[2]!.toLowerCase(),
      output = converted[4]!.toLowerCase();
    if (base === output) return;
    for (const input of base === 'elemental' ? ['fire', 'lightning', 'cold'] : [base]) {
      if (input === output) continue;
      const stat = 'active_skill_base_' + input + '_damage_%_to_convert_to_' + output;
      if (isSkill && c.statIds.length && c.stats[stat] !== Number(converted[1])) continue;
      emit(c, {
        family: 'conversion',
        effect: 'converts',
        gives: 'hit:' + output,
        needs: ['hit:' + input, ...(action ? [action] : [])],
        conversion: Number(converted[1]),
        priority: 8,
        scope: { ...scope, stage: isSkill ? 'intrinsic' : 'global', damage: output, source: input },
        mapping: isSkill && c.stats[stat] !== undefined ? 'structured' : 'reviewed',
        summary:
          entity.name +
          ' converts ' +
          converted[1] +
          '% of ' +
          titleCase(input) +
          ' hit damage to ' +
          titleCase(output) +
          '. ' +
          (isSkill
            ? 'This happens before equipment conversion.'
            : 'The converted portion scales as ' + titleCase(output) + ' damage.'),
        reason:
          'keyword:Conversion specifies skill conversion first, then other sources. Hits only.',
      });
    }
    return;
  }
  const extra = gain.exec(t);
  if (extra && (!supported || /supported/i.test(extra[1] ?? ''))) {
    const input = extra[3]!.toLowerCase(),
      output = extra[4]!.toLowerCase();
    const stat = 'non_skill_base_' + input + '_damage_%_to_gain_as_' + output;
    if (supported && c.statIds.length && c.stats[stat] !== Number(extra[2])) return;
    emit(c, {
      family: 'conversion',
      effect: 'gains',
      gives: 'hit:' + output,
      needs: [
        'hit:' + input,
        ...(/attacks/i.test(extra[1] ?? '') ? ['hit:attack'] : action ? [action] : []),
      ],
      priority: 4,
      scope: { ...scope, stage: isSkill ? 'intrinsic' : 'global', source: input, damage: output },
      mapping: c.stats[stat] !== undefined ? 'structured' : 'reviewed',
      summary:
        entity.name +
        ' can add extra ' +
        titleCase(output) +
        ' from ' +
        titleCase(input) +
        ' without replacing the source portion.',
      reason:
        'keyword:Gain. Requires a source component before this stage. Extra damage cannot feed itself.',
    });
  }
}

function ailments(entity: Entity, c: Clause, emit: Emit) {
  const t = c.text;
  const supported = entity.kind === 'support';
  const scope: Scope = {
    actor: 'player',
    owner: 'player',
    target: 'same enemy',
    window: 'overlap',
    supported,
  };
  const permission = contributionOf(t, supported, c.statIds, c.stats);
  if (permission && ['unique', 'support', 'passive', 'augment'].includes(entity.kind)) {
    const { input, state, stat } = permission;
    const outcome =
      state === 'ignite'
        ? 'Flammability and Ignite magnitude'
        : state === 'shock'
          ? 'Shock chance'
          : titleCase(state) + ' buildup';
    const clause = {
      ...c,
      refs: [
        ...c.refs,
        'keyword:ElementalAilments',
        'keyword:' + titleCase(state),
        ...(state === 'ignite' ? ['keyword:Flammability'] : []),
      ],
    };
    const hitScope = { ...scope, event: 'hit', damage: input, stage: 'effective' };
    emit(clause, {
      family: 'ailment',
      effect: 'contributes',
      gives: 'can:' + state,
      needs: ['hit:' + input],
      scope: hitScope,
      mapping: stat ? 'structured' : 'reviewed',
      priority: 9,
      summary:
        entity.name +
        ' lets ' +
        (supported ? 'supported ' : '') +
        titleCase(input) +
        ' hits contribute to ' +
        outcome +
        '.',
      reason: stat
        ? 'Enabled by ' + stat + ' on this grant.'
        : 'The complete clause names the hit component and its permitted contribution.',
    });
    emit(clause, {
      family: 'ailment',
      effect: 'requires',
      gives: 'state:' + state,
      needs: ['can:' + state, 'test:' + state],
      scope: hitScope,
      priority: 5,
      summary: 'Count ' + titleCase(state) + ' only if you actually inflict it on this enemy.',
      gaps: [
        'Contribution alone gives no guaranteed ' + titleCase(state) + ' or sustained uptime.',
      ],
      reason: 'A separate target check is required. An assumed success stays hypothetical.',
    });
    return;
  }
  const prohibition =
    /^(Supported Skills )?cannot (inflict Elemental Ailments|Shock|Ignite|Freeze|Chill|Electrocute)$/i.exec(
      t,
    );
  if (prohibition && (!prohibition[1] || supported) && (!supported || !!prohibition[1])) {
    const blocked = prohibition[2]!.toLowerCase();
    const states = blocked.includes('ailments') ? elements : [blocked];
    emit(c, {
      family: 'control',
      effect: 'prevents',
      gives: 'block:' + blocked,
      forbids: states.flatMap((x) => ['state:' + x, 'can:' + x]),
      scope,
      summary:
        entity.name +
        ' prevents ' +
        blocked.replace('inflict ', '') +
        (supported ? ' for the supported skill.' : '.'),
    });
    return;
  }
  const enemy = taken.test(t);
  if ((enemy || dealt.test(t)) && ['passive', 'unique'].includes(entity.kind)) {
    const cost = entity.clauses.filter((line) =>
      /^\(\d+-\d+\)% reduced Duration of Ignite, Shock and Chill on Enemies$/.test(line.text),
    );
    emit(
      { ...c, refs: [...c.refs, 'keyword:ElementalAilments', ...cost.flatMap((x) => x.refs)] },
      {
        family: 'payoff',
        effect: 'rewards',
        gives: enemy ? 'payoff:ailments' : 'payoff:player-ailments',
        count: { min: 2, facts: elements.map((x) => 'state:' + x) },
        scope: {
          ...scope,
          owner: enemy ? 'player' : 'any',
          stage: enemy ? 'enemy damage taken' : 'player increased damage',
        },
        summary:
          entity.name +
          (enemy
            ? ' makes the enemy take increased damage for each different elemental ailment you have on it.'
            : ' increases your damage per elemental ailment type on the enemy.'),
        reason:
          'Two distinct types are the multi-ailment goal. One still pays once. Flammability is a debuff and never a sixth type.',
        costs: cost.map((x) => x.text),
        gaps: [
          'The ailments must overlap on the same enemy. Duration, threshold and uptime remain unverified.',
        ],
        priority: enemy ? 10 : 8,
      },
    );
  }
}

function spellHits(entity: Entity, emit: Emit) {
  if (
    entity.kind !== 'skill' ||
    !entity.manual ||
    !entity.types?.includes('Spell') ||
    !entity.types.includes('Hit') ||
    entity.types.some((t) =>
      ['Triggered', 'InbuiltTrigger', 'UsedByProxy', 'Minion', 'Trap', 'Totem', 'Mine'].includes(t),
    )
  )
    return;
  const parts = new Map<string, Clause[]>();
  const consumes =
    entity.types.some((t) => t.startsWith('SkillConsumes')) &&
    entity.clauses.some(
      (c) =>
        c.definition === entity.primaryDefinition &&
        c.id.endsWith(':description') &&
        /^Consume /i.test(c.text),
    );
  const setup = [
    ...(entity.types.includes('TargetsDestructibleCorpses') ? ['target:corpse'] : []),
    ...(consumes ? ['target:consumable-ailment'] : []),
  ];
  for (const c of entity.clauses) {
    if (!c.level || !c.part || c.noise || c.quality || c.definition !== entity.primaryDefinition)
      continue;
    const match =
      /^Deals ([1-9]\d*) to ([1-9]\d*) (Physical|Lightning|Cold|Fire|Chaos) Damage$/i.exec(c.text);
    if (!match || Number(match[1]) > Number(match[2])) continue;
    const type = match[3]!.toLowerCase();
    if (
      !['minimum', 'maximum'].every((k) =>
        c.refs.includes('spell_' + k + '_base_' + type + '_damage'),
      )
    )
      continue;
    const key = type + '|' + c.part;
    const group = parts.get(key) ?? [];
    group.push(c);
    parts.set(key, group);
  }
  for (const [key, levels] of parts) {
    const type = key.split('|')[0]!;
    levels.sort((a, b) => a.level! - b.level!);
    emit(levels[0]!, {
      family: 'delivery',
      effect: 'adds',
      gives: 'hit:' + type,
      needs: ['hit:spell', ...setup],
      levels,
      scope: { actor: 'player', target: 'enemy', event: 'spell hit', damage: type, stage: 'base' },
      mapping: 'structured',
      priority: setup.length ? 1 : 3,
      summary: entity.name + ' has a ' + titleCase(type) + ' hit component on this spell part.',
      reason:
        'Positive minimum and maximum spell base damage on this exact stat set. The example level is a source reference, not a chosen gem level.',
    });
  }
}

// Each keyword is accepted only with its complete affirmative sentence. A
// permission requiring "specific skills" (Electrocute) has no default rule.
const defaults = [
  [
    'cold',
    'chill',
    'Cold damage from Hits can Chill by default, and does not require a chance to inflict Chill.',
    'Chill magnitude',
  ],
  [
    'cold',
    'freeze',
    'Cold damage from Hits Contributes to Freeze Buildup on enemies until they become Frozen.',
    'Freeze buildup',
  ],
  [
    'lightning',
    'shock',
    'Lightning damage from Hits Contributes to chance to Shock enemies.',
    'Shock chance',
  ],
  [
    'fire',
    'ignite',
    'Fire damage from Hits Contributes to the Magnitude of Ignite, so Hits dealing more Fire damage inflict stronger Ignites.',
    'Flammability and Ignite magnitude',
  ],
] as const;

export function nativeAilments(byId: Map<string, Entity>, rules: Rule[]): Rule[] {
  const rows: Rule[] = [];
  const keyword = (name: string) => byId.get('term:keyword:' + name)?.clauses[0];
  const verified = (c: Clause | undefined, sentence: string) =>
    c?.text
      .replace(/\s+/g, ' ')
      .split(/(?<=\.) /)
      .includes(sentence);
  for (const [type, state, sentence, benefit] of defaults) {
    const clause = keyword(titleCase(state));
    if (!clause || !verified(clause, sentence)) continue;
    if (
      state === 'ignite' &&
      !verified(
        keyword('Flammability'),
        'Fire damage from Hits Contributes to the Magnitude of Flammability, so Hits that deal more Fire damage will Ignite more often.',
      )
    )
      continue;
    for (const source of rules) {
      if (
        source.gives !== 'hit:' + type ||
        !['converts', 'adds', 'gains'].includes(source.effect) ||
        source.scope?.actor !== 'player'
      )
        continue;
      const id = source.id + '|native:' + state;
      const common: Pick<
        Rule,
        'entity' | 'family' | 'mapping' | 'priority' | 'reason' | 'clause' | 'scope' | 'clauseOwner'
      > = {
        entity: source.entity,
        family: 'ailment',
        mapping: 'reviewed',
        priority: -3,
        clauseOwner: 'term:keyword:' + titleCase(state),
        reason:
          'The default hit contribution comes from keyword:' +
          titleCase(state) +
          '. It requires an effective component after conversion.',
        clause: {
          ...clause,
          refs: [
            ...clause.refs,
            'keyword:' + titleCase(state),
            source.clause.id,
            ...(state === 'ignite' ? ['keyword:Flammability'] : []),
          ],
        },
        scope: {
          actor: 'player',
          target: 'same enemy',
          owner: 'player',
          event: 'hit',
          window: 'overlap',
          damage: type,
          ...(source.scope.skill ? { skill: source.scope.skill } : {}),
          ...(source.scope.definition ? { definition: source.scope.definition } : {}),
          ...(source.scope.part ? { part: source.scope.part } : {}),
          stage: 'effective',
        },
      };
      rows.push({
        ...common,
        id,
        origin: source.id,
        effect: 'contributes',
        gives: 'can:' + state,
        needs: ['hit:' + type],
        summary: titleCase(type) + ' hits naturally contribute to ' + benefit + '.',
      });
      rows.push({
        ...common,
        id: id + '|state',
        origin: id,
        effect: 'requires',
        gives: 'state:' + state,
        needs: ['can:' + state, 'test:' + state],
        summary: 'Count ' + titleCase(state) + ' only after you inflict it on this enemy.',
        gaps: [
          'The default contribution does not guarantee ' +
            titleCase(state) +
            ' or sustained uptime.',
        ],
      });
    }
  }
  return rows;
}

/** Rules match a whole source clause in its owning scope, never a name or a fuzzy match. */
export const damageRules: Mapper = (entity, emit) => {
  if (['term', 'class', 'ascendancy'].includes(entity.kind)) return;
  spellHits(entity, emit);
  for (const c of entity.clauses) {
    if (c.noise || c.quality || !verifiedAmounts(c.text)) continue;
    if (c.id.endsWith(':off-hand') && entity.slot && entity.allowedSlots?.includes('off-hand')) {
      emit(c, {
        family: 'delivery',
        effect: 'enables',
        gives: 'weapon:off-hand:' + weaponName(entity.slot),
        mapping: 'structured',
        summary: entity.name + ' fills the off hand with a ' + entity.slot + '.',
        scope: { hand: 'off', slot: 'off-hand' },
        priority: 1,
      });
      continue;
    }
    if (c.id.endsWith(':identity')) {
      delivery(entity, c, emit);
      continue;
    }
    if (c.level !== undefined) continue;
    if (
      entity.kind === 'skill' &&
      ((entity.primaryDefinition && entity.primaryDefinition !== c.definition) ||
        !entity.types?.some((x) => x.toLowerCase() === 'hit') ||
        entity.manual !== true)
    )
      continue;
    damage(entity, c, emit);
    ailments(entity, c, emit);
    const path = /^Can Allocate Passive Skills from the ([A-Z][a-z]+)'s starting point$/.exec(
      c.text,
    );
    if (path && entity.kind === 'passive')
      emit(c, {
        family: 'grant',
        effect: 'enables',
        gives: 'access:' + path[1]!.toLowerCase(),
        summary:
          'Choose the ' +
          path[1] +
          ' start as a route origin. Passives still need a connected allocation and points.',
        gaps: ['Verify the chosen start and allocated path. Only one variant can be selected.'],
      });
  }
};
