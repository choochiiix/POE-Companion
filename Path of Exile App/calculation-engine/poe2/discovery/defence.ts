import type { Entity, Mapper, RuleSpec } from './types.ts';

const clean = (text: string): string =>
  text
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
const match = (text: string, pattern: RegExp): RegExpMatchArray | null =>
  clean(text).match(pattern);
const conditionalNeeds = (text: string): string[] => {
  const condition = clean(text).match(
    /\b(?:if|while|when|unless|on|for each|after|per enemy)\b.+$/i,
  )?.[0];
  return condition ? [`condition:${condition.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`] : [];
};
const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function emitSelfFire(
  clause: Entity['clauses'][number],
  emit: Parameters<Mapper>[1],
  text: string,
  amount?: string,
  needs: string[] = [],
): void {
  emit(clause, {
    family: 'drawback',
    effect: 'contributes',
    gives: 'self:fire',
    ...(needs.length ? { needs } : {}),
    scope: {
      actor: 'player',
      target: 'self',
      damage: 'fire',
      event: 'skill-use',
      stage: 'damage',
      supported: true,
    },
    summary: text,
    gaps: [
      ...(amount
        ? [
            `The source states ${amount} Fire damage per Sacrificial Flame stack. Actual damage per use requires the selected stack count.`,
          ]
        : ['The source does not state an amount for this self Fire damage.']),
      'The source does not establish whether this self-damage is a hit or damage over time, so hit-only mitigation cannot be confirmed.',
      'Recovery sufficiency cannot be established without maximum Life, other recovery, timing and the damage amount for each use.',
    ],
    mapping: 'partial',
    reason: 'Self Fire damage is explicit. Delivery type and sustainable amount remain unresolved.',
  });
}

function mapArmour(
  clause: Entity['clauses'][number],
  emit: Parameters<Mapper>[1],
  text: string,
  needs: string[] = [],
  scope: RuleSpec['scope'] = {},
): void {
  emit(clause, {
    family: 'defence',
    effect: 'contributes',
    gives: 'defence:armour',
    ...(needs.length ? { needs } : {}),
    scope: { actor: 'player', target: 'self', damage: 'hit', ...scope },
    summary: text,
    gaps: [
      'Armour applies to physical hit damage by default. Elemental applicability requires a separate rule.',
      'The prevented amount depends on hit size and total Armour.',
    ],
    mapping: 'partial',
  });
}

/** Maps source-phrased self damage, defence, recovery and resource clauses to reusable facts. */
export const defenceRules: Mapper = (entity, emit) => {
  for (const clause of entity.clauses) {
    const text = clause.text;
    const line = clean(text);
    if (!line || clause.noise || clause.quality) continue;
    if (
      entity.kind === 'passive' &&
      entity.tags?.includes('notable') &&
      entity.links?.includes('9988') &&
      clause === entity.clauses.find((c) => !c.noise && !c.quality)
    ) {
      emit(clause, {
        family: 'grant',
        effect: 'enables',
        gives: 'passive:connected-notable:allocated',
        needs: ['passive:9988'],
        scope: { target: 'self' },
        mapping: 'structured',
        summary:
          entity.name +
          ' is a connected notable. Allocate it alongside its parent to count it for Armour.',
        reason: 'The source node is a Notable with a direct edge to the allocating passive.',
      });
    }
    if (
      entity.kind === 'base' &&
      entity.rarity === 'Normal' &&
      clause.id.endsWith(':armour') &&
      entity.allowedSlots?.includes('body-armour')
    ) {
      emit(clause, {
        family: 'defence',
        effect: 'enables',
        gives: 'equipment:body-armour:normal',
        scope: { slot: 'body-armour' },
        mapping: 'structured',
        priority: 5,
        summary:
          'Equip ' +
          entity.name +
          ' as a Normal body armour. Magic, Rare and Unique chests do not meet this restriction.',
      });
      emit(clause, {
        family: 'defence',
        effect: 'enables',
        gives: 'equipment:body-armour',
        needs: ['equipment:body-armour:normal'],
        scope: { slot: 'body-armour' },
        mapping: 'structured',
        summary: 'The active chest slot now holds a Normal item.',
      });
      if ((entity.baseStats?.armour ?? 0) > 0) {
        emit(clause, {
          family: 'defence',
          effect: 'adds',
          gives: 'armour:base',
          needs: ['equipment:body-armour:normal'],
          scope: { slot: 'body-armour' },
          mapping: 'structured',
          summary: entity.name + ' supplies base Armour for increased Armour modifiers.',
        });
        emit(clause, {
          family: 'defence',
          effect: 'adds',
          gives: 'defence:armour',
          needs: ['equipment:body-armour:normal'],
          scope: { slot: 'body-armour' },
          mapping: 'structured',
          summary: entity.name + ' has ' + entity.baseStats?.armour + ' base Armour.',
        });
      }
      continue;
    }

    // Generic self-damage description, including skills whose exact numeric stat appears separately.
    if (
      entity.kind === 'skill' &&
      /^Take Fire Damage as you (?:attack|use this Skill)\.?$/i.test(line) &&
      !entity.clauses.some((other) =>
        /^When you use this Skill, gain \d+ Sacrificial Flame then take /i.test(clean(other.text)),
      )
    ) {
      emitSelfFire(clause, emit, text);
      continue;
    }

    // Ordered resource gain and self-damage. Both effects come from the same source clause.
    const selfDamage = line.match(
      /^When you use this Skill, gain (\d+) Sacrificial Flame then take (\d[\d,.]*) Fire Damage per Sacrificial Flame$/i,
    );
    if (entity.kind === 'skill' && selfDamage) {
      emit(clause, {
        family: 'resource',
        effect: 'generates',
        gives: 'resource:sacrificial-flame:stack',
        summary: `Gain ${selfDamage[1]} Sacrificial Flame before this damage instance.`,
        costs: ['Sacrificial Flame stacks increase the subsequent damage taken.'],
        mapping: 'reviewed',
      });
      emit(clause, {
        family: 'resource',
        effect: 'generates',
        gives: 'resource:sacrificial-flame:available',
        summary: `Gain ${selfDamage[1]} Sacrificial Flame before the self-damage event.`,
        mapping: 'reviewed',
      });
      emitSelfFire(clause, emit, text, selfDamage[2], ['resource:sacrificial-flame:stack']);
      continue;
    }

    // Sacrificial Flame keyword has cap and expiry in one normalized clause.
    const stackCap = line.match(
      /^Maximum ([1-9]\d*) Sacrificial Flame\.(?: Sacrificial Flame expires if you do not gain any for [1-9]\d* seconds\.)?$/i,
    );
    if (stackCap && entity.kind === 'term')
      emit(clause, {
        family: 'resource',
        effect: 'overrides',
        gives: 'resource:sacrificial-flame:cap',
        threshold: { key: 'resource:sacrificial-flame:cap', min: Number(stackCap[1]) },
        summary: `Maximum ${stackCap[1]} Sacrificial Flame.`,
        mapping: 'reviewed',
      });
    const expiry = line.match(
      /^(?:Maximum [1-9]\d* Sacrificial Flame\. )?Sacrificial Flame expires if you do not gain any for ([1-9]\d*) seconds\.$/i,
    );
    if (expiry && entity.kind === 'term')
      emit(clause, {
        family: 'resource',
        effect: 'modifies',
        gives: 'resource:sacrificial-flame:expiry',
        summary: `Sacrificial Flame expires if none are gained for ${expiry[1]} seconds.`,
        mapping: 'reviewed',
      });
    if (stackCap || expiry) continue;

    const repeat = line.match(
      /^Teleports and Strikes (\d+) times, plus (\d+) additional times per Sacrificial Flame$/i,
    );
    if (repeat) {
      emit(clause, {
        family: 'delivery',
        effect: 'repeats',
        gives: 'delivery:repeat:strike',
        needs: ['resource:sacrificial-flame:stack'],
        scope: { actor: 'player', event: 'skill-use', stage: 'delivery', supported: true },
        summary: text,
        gaps: [
          'The additional Strike count depends on the stack count. This does not establish use frequency, hit rate or sustained damage.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }
    const repeatSpeed = line.match(/^Additional Strikes have (\d+(?:\.\d+)?)% more Attack speed$/i);
    if (repeatSpeed) {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scaling:attack-speed:additional-strike',
        needs: ['delivery:repeat:strike'],
        scope: { actor: 'player', event: 'skill-use', stage: 'delivery', supported: true },
        summary: text,
        mapping: 'reviewed',
      });
      continue;
    }
    const stackDamage = line.match(/^(\d+(?:\.\d+)?)% more Damage per Sacrificial Flame$/i);
    if (stackDamage) {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scaling:damage:more:per-sacrificial-flame',
        needs: ['resource:sacrificial-flame:stack'],
        scope: { actor: 'player', stage: 'damage', supported: true },
        summary: text,
        gaps: ['Damage impact requires the stack count and an eligible damage calculation.'],
        mapping: 'reviewed',
      });
      continue;
    }

    // Generic explicit resource generation/spending remains distinct from damage.
    const gain = line.match(
      /^Gain (\d+(?:\.\d+)?|\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)) (Sacrificial Flame|Rage|Mana|Life|Runic Ward)(?: (.*))?$/i,
    );
    if (gain) {
      const resource = slug(gain[2]!);
      const tail = (gain[3] ?? '').toLowerCase();
      if (tail && !/^(?:on|when|if|for each|per|while|after|with)\b/.test(tail)) continue;
      emit(clause, {
        family: 'resource',
        effect: 'generates',
        gives: `resource:${resource}:available`,
        ...(tail
          ? {
              needs: ['condition:' + slug(tail)],
              scope: {
                actor: 'player',
                ...(tail.includes('kill')
                  ? { event: 'kill' }
                  : tail.includes('hit')
                    ? { event: 'hit' }
                    : {}),
                local: true,
              },
            }
          : {}),
        summary: text,
        mapping: 'reviewed',
      });
      continue;
    }
    const spend = line.match(
      /^(?:Spend|Consumes?) (\d+(?:\.\d+)?|\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)) (Mana|Life|Rage|Runic Ward|Flask Charges?)(?: (.*))?$/i,
    );
    const sacrifice = line.match(
      /^(?:Supported )?Skills? (Sacrifice|Spend|Consumes?) (\d+(?:\.\d+)?)%? of (Life|Mana|Rage) on use\.?$/i,
    );
    const resourceName = spend?.[2] ?? sacrifice?.[3];
    if (resourceName) {
      if (spend?.[3] && !/^(?:on|when|if|to)\b/.test(spend[3])) continue;
      const resource = slug(resourceName.replace(/\s+charges?$/i, '-charges'));
      emit(clause, {
        family: 'resource',
        effect: 'consumes',
        gives: `resource:${resource}:spent`,
        needs: [`resource:${resource}:available`, ...conditionalNeeds(spend?.[3] ?? '')],
        costs: [text],
        summary: text,
        gaps: ['A gain source cannot prove enough resources to pay repeatedly.'],
        mapping: 'reviewed',
      });
      continue;
    }
    const increasedCost = line.match(
      /^(\d+(?:\.\d+)?)% increased (Life|Mana|Rage) Cost of Skills$/i,
    );
    if (increasedCost) {
      const resource = slug(increasedCost[2]!);
      emit(clause, {
        family: 'resource',
        effect: 'scales',
        gives: `resource:${resource}:cost`,
        summary: text,
        mapping: 'reviewed',
      });
      continue;
    }

    // Recovery text stays source-scoped and becomes useful to a self-damage query through its prerequisite.
    const regen = line.match(
      /^(?:Body Armour grants )?Regenerate (\d+(?:\.\d+)?)% of (?:maximum )?Life per second(?: (.*))?$/i,
    );
    if (
      regen &&
      (!regen[2] || conditionalNeeds(regen[2]).length) &&
      (!/^Body Armour grants /i.test(line) ||
        (entity.kind === 'passive' && (!entity.links || entity.links.includes('9988'))))
    ) {
      const needs = [
        ...(line.startsWith('Body Armour grants ')
          ? ['passive:9988', 'equipment:body-armour']
          : []),
        'self:fire',
        ...conditionalNeeds(line),
      ];
      emit(clause, {
        family: 'recovery',
        effect: 'generates',
        gives: 'recovery:life:regen',
        needs,
        scope: {
          actor: 'player',
          target: 'self',
          event: 'ongoing',
          window: 'per-second',
          ...(line.startsWith('Body Armour grants ') ? { slot: 'body-armour', local: true } : {}),
        },
        summary: text,
        priority: 6,
        gaps: [
          'Compare recovery per second with damage per use and actual use frequency. Sustain remains unknown.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }
    const recover = line.match(
      /^Recover (\d+(?:\.\d+)?)%? (?:of (?:maximum )?)?(Life|Mana|Energy Shield|Rage)(?: (.*))?$/i,
    );
    if (recover && (!recover[3] || conditionalNeeds(recover[3]).length)) {
      const resource = slug(recover[2]!);
      emit(clause, {
        family: 'recovery',
        effect: 'generates',
        gives: `recovery:${resource}:event`,
        needs: [...(resource === 'life' ? ['self:fire'] : []), ...conditionalNeeds(line)],
        summary: text,
        gaps: ['Recovery amount and timing depend on the stated trigger and character state.'],
        mapping: 'partial',
      });
      continue;
    }

    // Masterwork imposes the restriction. It cannot prove that a Normal item is equipped.
    if (entity.kind === 'passive' && /^Can only use a Normal Body Armour\.?$/i.test(line)) {
      emit(clause, {
        family: 'grant',
        effect: 'enables',
        gives: 'passive:' + entity.rawId,
        needs: ['constraint:body-armour:normal-only'],
        scope: { slot: 'body-armour' },
        summary: 'Allocate ' + entity.name + ' and satisfy the Normal chest restriction.',
        priority: 9,
      });
      emit(clause, {
        family: 'defence',
        effect: 'requires',
        gives: 'constraint:body-armour:normal-only',
        needs: ['equipment:body-armour:normal'],
        forbids: [
          'equipment:body-armour:magic',
          'equipment:body-armour:rare',
          'equipment:body-armour:unique',
        ],
        scope: { actor: 'player', slot: 'body-armour' },
        summary: text,
        gaps: [
          'This passive requires a normal Body Armour. The passive itself does not establish that one is equipped.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }
    const connectedArmour = line.match(
      /^\+(\d+(?:\.\d+)?) to Armour for each Connected Notable Passive Skill Allocated\.?$/i,
    );
    if (connectedArmour && entity.kind === 'passive') {
      emit(clause, {
        family: 'defence',
        effect: 'contributes',
        gives: 'defence:armour',
        needs: ['equipment:body-armour:normal', 'passive:connected-notable:allocated'],
        scope: { actor: 'player', owner: 'player', slot: 'body-armour', local: false },
        summary: text,
        gaps: ['The Armour total depends on the number of connected notable passives allocated.'],
        mapping: 'reviewed',
      });
      continue;
    }

    // Masterwork modifiers are paid for on the tree. Neither the armour
    // restriction nor a connected notable alone establishes a valid allocation.
    if (
      /^Body Armour grants /i.test(line) &&
      (entity.kind !== 'passive' || (entity.links && !entity.links.includes('9988')))
    )
      continue;
    if (
      /^Body Armour grants \+\d+(?:\.\d+)?% of Armour also applies to Elemental Damage\.?$/i.test(
        line,
      )
    ) {
      emit(clause, {
        family: 'defence',
        effect: 'mitigates',
        gives: 'mitigation:elemental:hit',
        needs: ['passive:9988', 'equipment:body-armour', 'damage:hit', 'self:fire'],
        scope: { actor: 'player', target: 'self', damage: 'hit', slot: 'body-armour', local: true },
        summary: text,
        priority: 10,
        gaps: [
          'Armour applies to elemental hits. The self Fire damage source does not establish hit status.',
          'The amount mitigated depends on hit size and total Armour.',
        ],
        mapping: 'partial',
        reason:
          'This rule requires Body Armour and an established hit event. The self-damage source does not establish that event.',
      });
      continue;
    }
    if (/^Body Armour grants Unaffected by Damaging Ailments\.?$/i.test(line)) {
      emit(clause, {
        family: 'defence',
        effect: 'prevents',
        gives: 'prevention:ailment',
        needs: ['passive:9988', 'equipment:body-armour'],
        scope: { actor: 'player', target: 'self', slot: 'body-armour' },
        summary: text,
        gaps: ['Ailment protection does not mitigate direct self-damage.'],
        mapping: 'reviewed',
      });
      continue;
    }
    const bodyFireResistance = line.match(
      /^Body Armour grants \+(\d+(?:\.\d+)?)% to Fire Resistance\.?$/i,
    );
    if (bodyFireResistance) {
      emit(clause, {
        family: 'defence',
        effect: 'mitigates',
        gives: 'mitigation:fire:resistance',
        needs: ['passive:9988', 'equipment:body-armour', 'self:fire'],
        scope: {
          actor: 'player',
          target: 'self',
          damage: 'fire',
          slot: 'body-armour',
          local: true,
        },
        summary: text,
        priority: 8,
        gaps: [
          'Actual damage prevented requires current Fire Resistance, its maximum and the self-damage amount.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }

    // Armour-to-elemental lines are hit defenses. The source must also establish
    // that the incoming damage is the matching type before this can mitigate it.
    const armourElement = line.match(
      /^\+(\d+(?:\.\d+)?)% of Armour also applies to (Fire|Cold|Lightning) Damage\.?$/i,
    );
    if (armourElement) {
      const type = slug(armourElement[2]!);
      emit(clause, {
        family: 'defence',
        effect: 'mitigates',
        gives: `mitigation:${type}:hit:armour`,
        needs: ['defence:armour', 'damage:hit', `self:${type}`],
        scope: { actor: 'player', target: 'self', damage: 'hit' },
        summary: text,
        priority: entity.tags?.includes('notable') ? 7 : 3,
        gaps: [
          `This applies only to ${armourElement[2]} hits. The self-damage source does not establish hit status.`,
          'The amount depends on hit size and total Armour.',
        ],
        mapping: 'partial',
      });
      continue;
    }

    // Doryani's Prototype sets enemy Lightning Resistance from the player's
    // value while they are in Presence. This is an enemy resistance effect.
    if (/^Enemies in your Presence have Lightning Resistance equal to yours\.?$/i.test(line)) {
      emit(clause, {
        family: 'control',
        effect: 'overrides',
        gives: 'enemy:resistance:lightning:equal-to-player',
        needs: ['enemy:in-presence'],
        scope: { actor: 'player', target: 'enemy', damage: 'lightning', event: 'presence' },
        summary: text,
        gaps: [
          'The affected enemy resistance value is the player’s current Lightning Resistance. This clause does not grant or increase the player’s resistance.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }
    if (/^Lightning Resistance does not affect Lightning damage taken\.?$/i.test(line)) {
      emit(clause, {
        family: 'drawback',
        effect: 'prevents',
        gives: 'mitigation:lightning:resistance:disabled',
        needs: ['self:lightning'],
        scope: { actor: 'player', target: 'self', damage: 'lightning' },
        summary: text,
        gaps: [
          'Lightning Resistance provides no reduction to Lightning damage taken while this rule applies. Other defenses may still apply.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }

    // Quantitative resistance modifiers are candidate mitigators for matching damage types.
    const resistance = line.match(
      /^([+-]?\d+(?:\.\d+)?)% to (Fire|Cold|Lightning|Chaos) Resistance(?:s)?$/i,
    );
    if (
      resistance &&
      ['unique', 'passive', 'augment', 'affix', 'base'].includes(entity.kind) &&
      Number(resistance[1]) !== 0
    ) {
      const type = slug(resistance[2]!);
      const signedValue = Number(resistance[1]!);
      emit(clause, {
        family: signedValue < 0 ? 'drawback' : 'defence',
        effect: signedValue < 0 ? 'modifies' : 'mitigates',
        gives: `defence:resistance:${type}${signedValue < 0 ? ':loss' : ''}`,
        ...(type === 'fire' ? { needs: ['self:fire'] } : {}),
        scope: { actor: 'player', target: 'self', damage: type },
        summary: text,
        gaps: [
          'Damage prevented is unavailable without the applicable resistance value, maximum and damage amount.',
        ],
        mapping: 'partial',
      });
      continue;
    }

    const armour =
      line.match(/^(\d+(?:-\d+)?(?:\.\d+)?)% increased Armour(?: (.*))?$/i) ??
      line.match(/^\+(\d+(?:-\d+)?(?:\.\d+)?) to Armour(?: (.*))?$/i);
    if (armour) {
      if (armour[2] && !/^(?:while|when|if|unless)\b/i.test(armour[2])) continue;
      mapArmour(
        clause,
        emit,
        text,
        [...conditionalNeeds(line), ...(/increased/i.test(text) ? ['armour:base'] : [])],
        { local: /^Body Armour grants\b/i.test(line) },
      );
      continue;
    }
    if (/^\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)% increased Armour and Evasion\.?$/i.test(line)) {
      mapArmour(clause, emit, text, ['armour:base']);
      emit(clause, {
        family: 'defence',
        effect: 'contributes',
        gives: 'defence:evasion',
        scope: { actor: 'player', target: 'self' },
        summary: text,
        gaps: [
          'The final Evasion rating depends on the character’s base Evasion and other modifiers.',
        ],
        mapping: 'partial',
      });
      continue;
    }
    if (
      /^\d+(?:\.\d+)?% (?:less|reduced) Damage taken from Hits(?: (?:when|while|if) .+)?$/i.test(
        line,
      )
    ) {
      emit(clause, {
        family: 'defence',
        effect: 'mitigates',
        gives: 'mitigation:hit',
        needs: ['damage:hit', 'self:fire', ...conditionalNeeds(line)],
        scope: { actor: 'player', target: 'self', damage: 'hit' },
        summary: text,
        mapping: 'reviewed',
      });
      continue;
    }
    if (
      /^\d+(?:\.\d+)?% (?:less|reduced) Damage over Time taken(?: (?:when|while|if) .+)?$/i.test(
        line,
      )
    ) {
      emit(clause, {
        family: 'defence',
        effect: 'mitigates',
        gives: 'mitigation:dot',
        needs: ['damage:dot', 'self:fire', ...conditionalNeeds(line)],
        scope: { actor: 'player', target: 'self', damage: 'dot' },
        summary: text,
        mapping: 'reviewed',
      });
      continue;
    }
    if (
      /^(?:Unaffected by|Immune to|Cannot be affected by) .*(?:Ailments?|Ignite|Shock|Chill|Freeze|Electrocute|Poison|Bleed)$/i.test(
        line,
      )
    ) {
      emit(clause, {
        family: 'defence',
        effect: 'prevents',
        gives: 'prevention:ailment',
        scope: { actor: 'player', target: 'self', damage: 'ailment' },
        summary: text,
        gaps: ['Ailment protection does not mitigate direct self-damage.'],
        mapping: 'reviewed',
      });
    }
  }
};
