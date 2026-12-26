import type { Clause, Entity, Mapper } from './types.ts';

const text = (value: string): string =>
  value
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/<[^>]+>|[{}]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const typeSet = (clause: Clause): Set<string> => {
  const match = clause.text.match(/^Delivery definition:\s*(.*?)\.?$/i);
  return new Set(
    (match?.[1] ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
};
const hasStat = (clause: Clause, id: string): boolean => clause.statIds.includes(id);
const definitionIs = (clause: Clause, id: string): boolean => clause.definition === id;
function levelRange(values: number[], unit = ''): string | undefined {
  if (!values.length) return undefined;
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  return sorted.length === 1 ? `${sorted[0]}${unit}` : `${sorted[0]}–${sorted.at(-1)}${unit}`;
}
function triggerTiming(entity: Entity, definitionId: string): { costs: string[]; gaps: string[] } {
  const definition = entity.definitions?.find((item) => item.id === definitionId);
  const levels = definition?.levels ?? [];
  const cooldown = levelRange(
    levels.flatMap((level) => (level.cooldownMs === undefined ? [] : [level.cooldownMs])),
    ' ms',
  );
  const stored = levelRange(
    levels.flatMap((level) => (level.storedUses === undefined ? [] : [level.storedUses])),
  );
  const costs = [
    ...(cooldown
      ? [`Triggered Volcanic Eruption cooldown is ${cooldown} across the recorded levels.`]
      : []),
    ...(stored
      ? [
          `Triggered Volcanic Eruption has ${stored} stored use${stored === '1' ? '' : 's'} across the recorded levels.`,
        ]
      : []),
  ];
  const gaps = [
    ...(!cooldown
      ? ['The normalized triggered Volcanic Eruption definition has no cooldown value.']
      : []),
    ...(!stored
      ? ['The normalized triggered Volcanic Eruption definition has no stored-use value.']
      : []),
  ];
  return { costs, gaps };
}

function emitIdentity(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  if (!clause.id.endsWith(':identity')) return;
  const types = typeSet(clause);
  const manual = types.has('manually cast');
  if (types.has('triggered') && types.has('hit') && entity.kind === 'skill') {
    emit(clause, {
      family: 'trigger',
      effect: 'enables',
      gives: 'hit:triggered',
      needs: ['event:trigger:' + clause.definition],
      scope: { skill: entity.id, event: 'triggered-effect', actor: 'player' },
      summary: `${entity.name} has a source-defined Triggered Hit definition, but its trigger event is not established by this record.`,
      gaps: [
        'No reviewed source clause currently supplies the exact event:trigger:' +
          clause.definition +
          ' event. This Triggered Hit remains unresolved and conditional.',
      ],
      mapping: 'partial',
    });
  }
  if (
    entity.kind !== 'skill' ||
    (entity.primaryDefinition && entity.primaryDefinition !== clause.definition)
  )
    return;
  const isAttackHit =
    types.has('attack') &&
    types.has('hit') &&
    manual &&
    !['triggered', 'usedbyproxy', 'totem', 'mine', 'trap', 'proxy', 'minion'].some((t) =>
      types.has(t),
    );
  if (isAttackHit && (types.has('melee') || entity.tags?.includes('melee'))) {
    emit(clause, {
      family: 'delivery',
      effect: 'enables',
      gives: 'hit:melee',
      needs: ['hit:attack'],
      scope: { skill: entity.id, event: 'hit', actor: 'player' },
      summary: `${entity.name} has a source-defined Melee skill type or Melee gem tag and delivers attack hits.`,
      mapping: 'structured',
    });
  }
  if (isAttackHit && types.has('strike')) {
    emit(clause, {
      family: 'delivery',
      effect: 'enables',
      gives: 'hit:strike',
      needs: ['hit:attack'],
      scope: { skill: entity.id, event: 'hit', actor: 'player' },
      summary: `${entity.name} has the source-defined Strike skill type.`,
      mapping: 'structured',
    });
  }
  const payload =
    types.has('spell') &&
    types.has('triggerable') &&
    types.has('fire') &&
    !types.has('inbuilttrigger') &&
    !types.has('triggered');
  const setup = types.has('targetsdestructiblecorpses')
    ? ['target:corpse']
    : [...types].some((t) => t.startsWith('skillconsumes'))
      ? ['target:consumable-ailment']
      : [];
  const direct = entity.clauses.some(
    (line) =>
      line.definition === clause.definition &&
      line.level === 1 &&
      /^Deals [\d.]+ to [\d.]+ Fire Damage$/i.test(line.text),
  );
  const priority = setup.length ? 1 : direct ? 8 : types.has('hit') ? 4 : 2;
  if (payload) {
    emit(clause, {
      family: 'trigger',
      effect: 'enables',
      gives: 'payload:fire',
      needs: [...(types.has('hit') ? ['hit:spell'] : []), ...setup],
      priority,
      forbids: ['trigger:inbuilt'],
      scope: { skill: entity.id, actor: 'player', stage: 'skill-payload' },
      summary: `${entity.name} is a Fire spell and can be a Fire spell payload when socketed in a compatible trigger.`,
      mapping: 'structured',
    });
  }
  const baseCastTime = clause.text.match(/\bbase cast time (\d+) ms\b/i)?.[1];
  if (payload && baseCastTime && Number(baseCastTime) > 0) {
    emit(clause, {
      family: 'trigger',
      effect: 'enables',
      gives: 'payload:fire:base-cast-time',
      needs: ['payload:fire'],
      priority,
      scope: { skill: entity.id, actor: 'player', stage: 'base-cast-time' },
      summary: `${entity.name} has a source-defined base cast time of ${baseCastTime} ms.`,
      mapping: 'structured',
      reason: 'Base cast time is copied from the pinned skill-definition identity clause.',
    });
  }
  if (isAttackHit && types.has('strike')) {
    emit(clause, {
      family: 'delivery',
      effect: 'enables',
      gives: 'used:self',
      scope: { skill: entity.id, actor: 'player', event: 'use' },
      summary: `${entity.name} is defined as manually cast, which establishes self-use for this skill definition.`,
      mapping: 'structured',
    });
  }
}

function emitFireSpellOnHit(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  if (entity.kind !== 'skill' || !definitionIs(clause, 'cast_fire_spell_on_hit')) return;
  const line = text(clause.text);
  if (
    /^while active, gains energy when you hit enemies with melee attacks and triggers socketed fire spells on reaching maximum energy\.?$/.test(
      line,
    )
  ) {
    emit(clause, {
      family: 'trigger',
      effect: 'enables',
      gives: 'active:fire-spell-on-hit',
      needs: ['skill:fire-spell-on-hit', 'meta:active'],
      scope: { actor: 'player', skill: entity.id, stage: 'active-meta-skill' },
      summary:
        'The granted Fire Spell on Hit skill can be active to accumulate Energy and trigger socketed Fire spells.',
      gaps: [
        'The player must actually activate the persistent skill. The catalog does not record character activation state.',
      ],
      mapping: 'reviewed',
    });
  }
  const gainId = 'cast_fire_spell_on_hit_gain_X_centienergy_per_monster_power_on_hit';
  const match =
    /^gains (\d+(?:\.\d+)?) energy per power of enemies you hit with melee attacks, modified by the percentage of the enemy's ailment threshold the hit will deal\.?$/.exec(
      line,
    );
  const amount = Number(match?.[1]);
  if (hasStat(clause, gainId) && amount > 0 && clause.stats[gainId] === amount * 100) {
    emit(clause, {
      family: 'trigger',
      effect: 'generates',
      gives: 'energy:fire-spell-on-hit',
      needs: [
        'active:fire-spell-on-hit',
        'hit:attack',
        'hit:melee',
        'enemy:power',
        'hit:ailment-threshold-contribution',
      ],
      scope: { actor: 'player', target: 'enemy', event: 'melee-attack-hit', skill: entity.id },
      summary:
        'Gain ' +
        amount +
        ' Energy per enemy Power, modified by the hit’s Ailment Threshold contribution.',
      gaps: [
        'The source stat gives a centienergy-scaled base and a threshold-dependent multiplier, not Energy per hit without enemy Power and threshold contribution.',
      ],
      mapping: 'structured',
      reason:
        gainId +
        ' = ' +
        clause.stats[gainId] +
        ' centienergy. Direct effects of triggered skills cannot generate Energy (keyword:Energy).',
    });
  }
  if (
    /^can only socket fire spells\.? triggers all socketed spells and loses all energy on reaching maximum energy\.?$/.test(
      line,
    )
  ) {
    emit(clause, {
      family: 'trigger',
      effect: 'enables',
      gives: 'energy:fire-spell-on-hit:filled',
      needs: [
        'active:fire-spell-on-hit',
        'energy:fire-spell-on-hit',
        'energy:fire-spell-on-hit:max',
        'energy:fire-spell-on-hit:reached',
      ],
      scope: { actor: 'player', event: 'energy-threshold', stage: 'before-trigger' },
      summary:
        'The Fire Spell on Hit Energy accumulator must reach its maximum before the trigger fires.',
      gaps: [
        'A gained-Energy fact does not establish that accumulated Energy has reached the maximum. The current engine does not simulate accumulated Energy across hits.',
      ],
      mapping: 'partial',
      reason:
        'The source explicitly requires reaching maximum Energy, while accumulated Energy remains unresolved.',
    });
    emit(clause, {
      family: 'trigger',
      effect: 'triggers',
      gives: 'trigger:fire',
      needs: ['energy:fire-spell-on-hit:filled', 'payload:fire', 'socket:fire-spell-on-hit'],
      scope: { actor: 'player', event: 'energy-threshold', stage: 'trigger' },
      summary:
        'At maximum Energy, Fire Spell on Hit triggers its socketed spells and resets its Energy.',
      gaps: [
        'The Fire Spell on Hit skill clause omits the maximum value. Heat of the Forge supplies a formula whose value depends on socketed base cast time.',
        'Socket capacity and any trigger cooldown are not established by this clause.',
      ],
      costs: ['All stored Energy is consumed when the trigger threshold is reached.'],
      mapping: 'reviewed',
    });
    emit(clause, {
      family: 'trigger',
      effect: 'consumes',
      gives: 'energy:fire-spell-on-hit:reset',
      needs: ['energy:fire-spell-on-hit:filled', 'trigger:fire'],
      scope: { actor: 'player', event: 'energy-threshold', stage: 'after-trigger' },
      summary: 'Reaching maximum Energy consumes all accumulated Fire Spell on Hit Energy.',
      mapping: 'reviewed',
    });
  }
}

function emitFreeTriggeredSpell(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  if (
    entity.kind !== 'skill' ||
    !definitionIs(clause, 'SupportMetaCastFireSpellOnHitPlayer') ||
    !hasStat(clause, 'no_cost') ||
    clause.stats.no_cost !== 1 ||
    text(clause.text) !== 'supported skills cost nothing'
  )
    return;
  emit(clause, {
    family: 'trigger',
    effect: 'modifies',
    gives: 'payload:triggered',
    needs: ['trigger:fire', 'payload:fire', 'socket:fire-spell-on-hit'],
    forbids: ['trigger:inbuilt'],
    scope: { actor: 'player', stage: 'triggered-payload', supported: true },
    summary: 'Fire Spell on Hit adds the Triggered type to its supported Fire spell payload.',
    mapping: 'structured',
    reason: 'SupportMetaCastFireSpellOnHitPlayer adds Triggered and excludes InbuiltTrigger.',
  });
  emit(clause, {
    family: 'resource',
    effect: 'overrides',
    gives: 'cost:triggered-spell:zero',
    needs: ['trigger:fire', 'payload:fire', 'socket:fire-spell-on-hit'],
    scope: { actor: 'player', stage: 'triggered-payload', supported: true },
    summary:
      'Fire spells supported by Fire Spell on Hit cost nothing when they are triggered by that meta skill.',
    mapping: 'structured',
    reason: 'The support definition applies the structured `no_cost` stat to Supported Skills.',
  });
}

function emitVolcanicEruption(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  if (entity.kind !== 'support') return;
  const line = text(clause.text).replace(/[.!?]+$/, '');
  if (
    definitionIs(clause, 'SupportVolcanicEruptionPlayer') &&
    line === 'supported strikes trigger volcanic eruption on hitting ignited enemies'
  ) {
    const timing = triggerTiming(entity, 'triggered_volcanic_eruption');
    emit(clause, {
      family: 'trigger',
      effect: 'triggers',
      gives: 'trigger:eruption',
      needs: ['hit:attack', 'hit:strike', 'used:self', 'state:ignite'],
      priority: 9,
      scope: {
        actor: 'player',
        target: 'enemy',
        event: 'strike-hit',
        stage: 'on-hit',
        window: 'before-hit',
        supported: true,
      },
      summary:
        'Volcanic Eruption triggers from a supported, self-used Strike that hits an already Ignited enemy.',
      gaps: [
        'An eligible Strike hit does not establish that the target was Ignited before the hit.',
        ...timing.gaps,
      ],
      costs: timing.costs,
      mapping: 'reviewed',
      reason:
        'Whole-clause mapping preserves the self-used Strike and already-Ignited target conditions together.',
    });
  }
  if (definitionIs(clause, 'triggered_volcanic_eruption')) {
    const types = typeSet(clause);
    if (types.has('triggered')) {
      emit(clause, {
        family: 'trigger',
        effect: 'enables',
        gives: 'hit:triggered',
        needs: ['trigger:eruption'],
        scope: {
          actor: 'player',
          event: 'triggered-hit',
          skill: entity.id,
          definition: 'triggered_volcanic_eruption',
        },
        summary:
          'The granted Volcanic Eruption definition is itself triggered, so its hit is not a self-used Strike event.',
        mapping: 'structured',
      });
    }
  }
}

function emitRadiantGrief(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  if (entity.kind !== 'unique') return;
  const line = text(clause.text);
  if (!/^enemies in your presence are ignited as though dealt \d+ base fire damage\.?$/.test(line))
    return;
  const damage = Number(line.match(/dealt (\d+) base fire damage/)?.[1]);
  emit(clause, {
    family: 'ailment',
    effect: 'inflicts',
    gives: 'state:ignite',
    needs: ['target:in-presence'],
    scope: {
      actor: 'player',
      owner: 'unresolved',
      target: 'enemy',
      event: 'presence',
      damage: 'fire',
      stage: 'ailment',
    },
    summary: `${entity.name} Ignites enemies in your Presence as though dealt ${damage} Base Fire Damage.`,
    gaps: [
      'The item clause establishes an Ignite event in Presence but does not establish personal infliction, Presence radius, duration or boss uptime.',
      'It does not establish that every other trigger requiring an Ignited target can trigger without its own cooldown or eligibility checks.',
    ],
    mapping: 'reviewed',
    reason:
      'Anchored whole-clause parser accepts only the exact Presence Ignite wording with a numeric Base Fire Damage value.',
    priority: 9,
  });
}

function emitHeatOfForge(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  if (
    entity.kind !== 'passive' ||
    entity.ascendancy !== 'Smith of Kitava' ||
    !/^grants skill:\s*fire spell on hit\.?$/.test(text(clause.text))
  )
    return;
  emit(clause, {
    family: 'grant',
    effect: 'grants',
    gives: 'skill:fire-spell-on-hit',
    needs: ['ascendancy:smith-of-kitava'],
    scope: { actor: 'player', source: entity.id, stage: 'skill-access' },
    summary:
      'Allocating ' + entity.name + ' grants access to Fire Spell on Hit within Smith of Kitava.',
    mapping: 'reviewed',
    reason:
      'The passive clause explicitly says it grants the skill, and its pinned node is in the Smith of Kitava ascendancy.',
    gaps: [
      'Access to the granted skill does not establish that it is active, has a socket, or has reached maximum Energy.',
    ],
  });
}

function emitEnergyTerm(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  const line = text(clause.text);
  if (
    entity.kind !== 'term' ||
    !line.endsWith('energy cannot be gained from direct effects of triggered skills.') ||
    !line.includes('. energy cannot be gained from direct effects of triggered skills.')
  )
    return;
  emit(clause, {
    family: 'trigger',
    effect: 'prevents',
    gives: 'energy:gain:from-triggered:prohibited',
    needs: ['hit:triggered'],
    scope: { actor: 'player', event: 'direct-effect', stage: 'energy-gain' },
    summary: 'The Energy keyword prohibits gaining Energy from direct effects of Triggered Skills.',
    mapping: 'reviewed',
    reason: 'Anchored whole clause in the pinned Energy keyword definition.',
  });
}

const energyFormula =
  /^has (10) maximum energy per 0\.1 seconds of base cast time of socketed spells$/;

/** Maximum for one explicitly bound socketed spell. This is a source-derived
 * threshold, never evidence for actual activation, uptime or trigger rate. */
export function fireSpellMaximumEnergy(
  formulaText: string | undefined,
  castTimeMs: number | undefined,
) {
  if (
    !formulaText ||
    castTimeMs === undefined ||
    !Number.isSafeInteger(castTimeMs) ||
    castTimeMs <= 0
  )
    return;
  const match = energyFormula.exec(text(formulaText).replace(/[.!?]+$/, ''));
  if (!match) return;
  const amount = (Number(match[1]) * castTimeMs) / 100;
  // Do not supply a rounding rule that the source does not establish.
  if (Number.isSafeInteger(amount)) return amount;
}

function emitMetaThreshold(entity: Entity, clause: Clause, emit: Parameters<Mapper>[1]): void {
  const line = text(clause.text).replace(/[.!?]+$/, '');
  if (clause.definition && clause.definition !== 'granted:Fire Spell on Hit') return;
  if (
    entity.kind !== 'passive' ||
    entity.ascendancy !== 'Smith of Kitava' ||
    !entity.clauses.some((c) => /^grants skill:\s*fire spell on hit\.?$/i.test(text(c.text))) ||
    !energyFormula.test(line)
  )
    return;
  emit(clause, {
    family: 'trigger',
    effect: 'modifies',
    gives: 'energy:fire-spell-on-hit:max',
    needs: [
      'skill:fire-spell-on-hit',
      'payload:fire',
      'payload:fire:base-cast-time',
      'socket:fire-spell-on-hit',
    ],
    scope: {
      actor: 'player',
      stage: 'energy-threshold',
      ...(clause.definition ? { definition: clause.definition } : {}),
    },
    summary:
      entity.name +
      ' sets Fire Spell on Hit maximum Energy to 10 per 0.1 seconds of base cast time of socketed Spells.',
    gaps: [
      'The base cast time of each selected socketed Spell is needed to calculate a numeric maximum.',
      'This passive clause establishes the Energy formula but not the socketed payload selection or Fire Spell on Hit activation.',
    ],
    mapping: 'partial',
    reason:
      'Whole-clause mapping preserves the pinned socketed-Spell base cast-time formula without inventing a threshold value.',
  });
}

/** Source-traceable mappings for trigger delivery and target-state prerequisites. */
export const triggerRules: Mapper = (entity, emit) => {
  if (!['passive', 'skill', 'support', 'unique', 'term'].includes(entity.kind)) return;
  for (const clause of entity.clauses) {
    if (clause.quality || clause.noise || clause.level !== undefined) continue;
    emitIdentity(entity, clause, emit);
    emitFireSpellOnHit(entity, clause, emit);
    emitFreeTriggeredSpell(entity, clause, emit);
    emitVolcanicEruption(entity, clause, emit);
    emitRadiantGrief(entity, clause, emit);
    emitHeatOfForge(entity, clause, emit);
    emitMetaThreshold(entity, clause, emit);
    emitEnergyTerm(entity, clause, emit);
  }
};
