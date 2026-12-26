import type { Entity, Mapper, RuleSpec } from './types.ts';

const clean = (value: string): string =>
  value
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
const chargeTypes = ['Frenzy', 'Endurance', 'Power'] as const;
type ChargeType = (typeof chargeTypes)[number];
const chargeType = (value: string): ChargeType | undefined =>
  chargeTypes.find((type) => type.toLowerCase() === value.toLowerCase());
const keyFor = (type: ChargeType): string => type.toLowerCase();
const fact = (type: ChargeType, state: string): string => `charge:${keyFor(type)}:${state}`;
const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function eventFacts(text: string): string[] {
  const lower = text.toLowerCase();
  const facts: string[] = [];
  if (/\bcritical(?: strike| hit)?\b/.test(lower)) facts.push('event:critical-hit');
  if (/\bfreeze(?:d|s)?\b/.test(lower)) facts.push('event:freeze');
  if (/\belectrocut(?:e|es|ed|ion)\b/.test(lower)) facts.push('event:electrocute');
  if (/\bpin(?:ned|s|ning)?\b/.test(lower)) facts.push('event:pin');
  if (/\bheavy stun(?:ned)?\b/.test(lower)) facts.push('event:heavy-stun');
  if (/\bkill(?:s|ed|ing)?\b/.test(lower)) facts.push('event:kill');
  if (/\bblock(?:ing|ed)?\b/.test(lower)) facts.push('event:block');
  if (/\b(low life|reaching low life)\b/.test(lower)) facts.push('condition:low-life');
  if (/\bstealth\b/.test(lower)) facts.push('event:enter-stealth');
  if (/\bcorpse\b/.test(lower)) facts.push('event:corpse-consumed');
  if (/\b(cull|culled|culling|cullable)\b/.test(lower)) facts.push('event:cull');
  if (/\bperfectly timed\b/.test(lower)) facts.push('event:perfectly-timed-hit');
  if (/\bfully armour broken\b/.test(lower)) facts.push('event:fully-armour-broken');
  if (/\bdismember(?:ed|ing)?\b/.test(lower)) facts.push('event:dismember');
  if (/\bdeflect(?:ed|ing)?\b/.test(lower)) facts.push('event:deflect');
  if (/\b(?:have not|haven't) deflected recently\b/.test(lower))
    facts.push('condition:not-deflected-recently');
  if (/\bshades? die\b/.test(lower)) facts.push('event:shade-death');
  if (/\belemental infusion\b/.test(lower)) facts.push('resource:elemental-infusion:spent');
  if (/\bcombo\b/.test(lower) && /\bexpend|spend|consume/.test(lower))
    facts.push('resource:combo:spent');
  if (/\bparried (?:debuff|target)\b/.test(lower)) facts.push('condition:target-parried');
  if (/\bcooldown\b.*\b(?:bypass|charge|expending)\b/.test(lower))
    facts.push('event:cooldown-bypass');
  if (/\bshock(?:ed)?\b/.test(lower)) facts.push('condition:target-shocked');
  if (/\bparried\b/.test(lower)) facts.push('condition:target-parried');
  if (/\bcast(?:ing)?\b.*\bdamaging spell\b|\bdamaging spell\b/.test(lower))
    facts.push('event:damaging-spell-cast');
  return [...new Set(facts)];
}

function emitChargeGain(
  clause: Entity['clauses'][number],
  emit: Parameters<Mapper>[1],
  type: ChargeType,
  text: string,
  facts: string[],
  cooldownSeconds?: number,
  alternatives = false,
): void {
  const conditional = facts.length ? facts : [];
  const rateGaps =
    cooldownSeconds !== undefined
      ? [
          `This source is limited to once every ${cooldownSeconds} seconds. Trigger frequency and sustained charge generation are unresolved.`,
        ]
      : [];
  const probabilityGaps = /\b\d+\)?% (?:surpassing )?chance\b/i.test(text)
    ? ['This source is probabilistic. A qualifying trigger does not guarantee a charge.']
    : [];
  const common = {
    ...(conditional.length ? (alternatives ? { any: conditional } : { needs: conditional }) : {}),
    scope: {
      actor: 'player',
      ...(cooldownSeconds !== undefined ? { window: `cooldown:${cooldownSeconds}s` } : {}),
    },
    summary: text,
    ...(rateGaps.length || probabilityGaps.length
      ? { gaps: [...rateGaps, ...probabilityGaps] }
      : {}),
    mapping: probabilityGaps.length ? ('partial' as const) : ('reviewed' as const),
  };
  emit(clause, {
    family: 'resource',
    effect: 'generates',
    gives: fact(type, 'available'),
    ...common,
  });
  emit(clause, { family: 'resource', effect: 'generates', gives: fact(type, 'gained'), ...common });
}

function scopeOwner(text: string): { actor: string; target?: string } | null {
  if (
    /^\s*(?:monsters?|enemies|enemy|(?:your )?(?:allies|allied|minions?|totems?|companions?|they))\b/i.test(
      text,
    )
  )
    return { actor: 'monster', target: 'player' };
  return { actor: 'player' };
}

/** Maps scoped charge generation, use, duration, thresholds, and charge-dependent benefits. */
export const chargeRules: Mapper = (entity, emit) => {
  const hasRarityChargeCounts = entity.clauses.some((clause) =>
    /Normal and Magic monsters grant \d+ (?:Frenzy|Endurance|Power) Charges?/i.test(
      clean(clause.text),
    ),
  );
  for (const clause of entity.clauses) {
    const original = clause.text;
    const text = clean(original);
    if (
      !text ||
      clause.noise ||
      clause.quality ||
      !/(?:frenzy|power|endurance) charges?\b/i.test(text)
    )
      continue;
    if (entity.kind === 'term' || entity.kind === 'class' || entity.kind === 'ascendancy') continue;
    if (
      entity.kind === 'skill' &&
      entity.primaryDefinition &&
      clause.definition &&
      clause.definition !== entity.primaryDefinition
    )
      continue;
    if (
      entity.kind === 'support' &&
      entity.primaryDefinition &&
      clause.definition &&
      clause.definition !== entity.primaryDefinition
    )
      continue;

    // NPC-only source wording must not become a player charge producer or consumer.
    const scope = scopeOwner(text);
    if (!scope || scope.actor === 'monster') continue;

    const cap =
      text.match(/^\+(\d+) to Maximum (Frenzy|Endurance|Power) Charges?$/i) ??
      text.match(/^Maximum (Frenzy|Endurance|Power) Charges? is increased by (\d+)$/i);
    if (cap) {
      const type = chargeType(cap[2]!) ?? chargeType(cap[1]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'modifies',
          gives: fact(type, 'maximum'),
          summary: text,
          mapping: 'reviewed',
        });
      continue;
    }

    // Probabilistic bonus generation requires an actual gain event first.
    const extra =
      text.match(
        /^\((\d+(?:-\d+)?)\)% chance when you gain an? (Frenzy|Endurance|Power) Charge to gain an additional \2 Charge$/i,
      ) ??
      text.match(
        /^(\d+(?:-\d+)?)% chance when you gain an? (Frenzy|Endurance|Power) Charge to gain an additional \2 Charge$/i,
      );
    if (extra) {
      const type = chargeType(extra[2]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'generates',
          gives: fact(type, 'bonus-on-gain'),
          needs: [fact(type, 'gained')],
          scope: { actor: 'player', event: 'charge-gain' },
          summary: text,
          gaps: [
            'This is a chance to gain one extra charge per qualifying gain. Expected and guaranteed charge counts are different.',
          ],
          mapping: 'partial',
        });
      continue;
    }

    // Redirecting a gain to allies is not a self charge producer.
    const redirect = text.match(
      /^If you would gain an? (Frenzy|Endurance|Power) Charge, Allies in your Presence gain that Charge instead$/i,
    );
    if (redirect) {
      const type = chargeType(redirect[1]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'overrides',
          gives: fact(type, 'redirected-to-allies'),
          scope: { actor: 'player', target: 'allies' },
          summary: text,
          gaps: [
            'The source redirects the charge to allies. It does not establish a charge gained by the player.',
          ],
          mapping: 'reviewed',
        });
      continue;
    }

    // Rarity-specific charge amounts are separate conditions, not one averaged grant.
    const rarityGrants = [
      ...text.matchAll(
        /(Normal and Magic|Rare|Unique) monsters grant (\d+) (Frenzy|Endurance|Power) Charges?/gi,
      ),
    ];
    if (
      rarityGrants.length &&
      /^(?:(?:Normal and Magic|Rare|Unique) monsters grant [1-9]\d* (?:Frenzy|Endurance|Power) Charges?\s*)+$/i.test(
        text,
      )
    ) {
      const trigger = entity.clauses.find(
        (c) =>
          c.definition === clause.definition &&
          !c.quality &&
          /Each enemy killed by this (?:strike|attack|dash|skill) grants? (?:you )?an? (?:Frenzy|Power|Endurance) Charge/i.test(
            c.text,
          ),
      );
      const shockwave = entity.clauses.find(
        (c) =>
          c.definition === clause.definition &&
          !c.quality &&
          /Heavy Stunning enemies creates a Shockwave, .+ and granting an Endurance Charge, with higher Rarity monsters granting additional Charges\./i.test(
            c.text,
          ),
      );
      if (!trigger && !shockwave) continue;
      const event = trigger ? 'event:kill' : 'event:heavy-stun';
      for (const row of rarityGrants) {
        const type = chargeType(row[3]!);
        const rarity = row[1]!.toLowerCase().replace(/ and /g, '-or-');
        if (type)
          emitChargeGain(
            { ...clause, refs: [...clause.refs, (trigger ?? shockwave)!.id] },
            (c, r) => emit(c, { ...r, scope: { ...r.scope, event: 'rarity-grant' } }),
            type,
            `${row[1]} monsters grant ${row[2]} ${row[3]} charge${Number(row[2]) === 1 ? '' : 's'}.`,
            [`enemy:rarity:${slug(rarity)}`, event],
          );
      }
      continue;
    }

    const perEnemyPower = text.match(
      /^(\d+(?:-\d+)?%) Surpassing Chance to gain an? (Frenzy|Endurance|Power) Charge per Power of enemies (.+)$/i,
    );
    if (perEnemyPower) {
      const type = chargeType(perEnemyPower[2]!);
      const eventNeeds = eventFacts(perEnemyPower[3]!);
      if (type)
        emitChargeGain(
          clause,
          emit,
          type,
          text,
          eventNeeds.length ? eventNeeds : [`condition:${slug(perEnemyPower[3]!)}`],
        );
      continue;
    }

    // Charge gain with a source event or trigger. Alternatives remain OR conditions.
    const gain =
      text.match(
        /^(?:While active, )?(?:grants? you |Gain )?(?:an? |one |\d+ )?(Frenzy|Endurance|Power) Charge when you (.+?)(?:, only once every (\d+(?:\.\d+)?) seconds?|, no more than once every (\d+(?:\.\d+)?) seconds?)?\.?$/i,
      ) ??
      text.match(
        /^Gain (?:an? |one |\d+ )?(Frenzy|Endurance|Power) Charge on (.+?)(?:, only once every (\d+(?:\.\d+)?) seconds?)?\.?$/i,
      ) ??
      text.match(
        /^(?:(\d+(?:-\d+)?|\d+)% chance to )?(?:Gain|Grant|Grants|Gains) (?:you )?(?:(?:an? )?(?:additional|extra|further) |an? |one |\d+ )?(Frenzy|Endurance|Power) Charge (?:on|when|if|after) (.+)$/i,
      ) ??
      text.match(
        /^(.+?) (?:grants?|gains?) (?:you )?(?:(?:an? )?(?:additional|extra|further) |an? |one |\d+ )?(Frenzy|Endurance|Power) Charge (?:on|when|if|after) (.+)$/i,
      );
    if (gain) {
      const firstType = chargeType(gain[1] ?? '');
      const type = firstType ?? chargeType(gain[2] ?? '');
      if (!type) continue;
      const detail = firstType ? (gain[2] ?? '') : (gain[3] ?? gain[4] ?? '');
      const trigger = eventFacts(detail);
      if (/\brare or unique enemy\b/i.test(detail)) trigger.push('enemy:rare-or-unique');
      if (/\bwith Supported Skills?\b/i.test(text) && entity.kind !== 'support') continue;
      if (
        /^while active/i.test(text) &&
        entity.clauses.some((c) => c.level && !c.quality && /once every \d/i.test(c.text))
      )
        continue;
      const alternatives =
        trigger.length > 1 &&
        /^(?:Freeze, Electrocute or Pin|Freeze or Electrocute) an enemy\b/i.test(detail);
      const cooldownText = /(?:only|no more than) once every (\d+(?:\.\d+)?) seconds?/i.exec(
        text,
      )?.[1];
      const cooldown = Number(cooldownText ?? gain[3] ?? gain[4]);
      const limitedUnknown = /once every few seconds/i.test(text);
      emitChargeGain(
        clause,
        emit,
        type,
        text,
        trigger.length ? trigger : [`condition:${slug(detail)}`],
        Number.isFinite(cooldown) ? cooldown : undefined,
        alternatives,
      );
      if (limitedUnknown) {
        // Keep the source's frequency limitation even when its exact duration is not specified.
        emit(clause, {
          family: 'resource',
          effect: 'modifies',
          gives: fact(type, 'generation-rate-limited'),
          ...(trigger.length ? (alternatives ? { any: trigger } : { needs: trigger }) : {}),
          scope: { actor: 'player', window: 'once-per-few-seconds' },
          summary: text,
          gaps: [
            'The source limits charge generation but does not provide a numeric interval. Sustained generation is unresolved.',
          ],
          mapping: 'partial',
        });
      }
      continue;
    }
    const killedGrant = text.match(
      /^Each enemy killed by this (?:strike|attack|dash|skill) grants? (?:you )?(?:an? |one |\d+ )?(Frenzy|Endurance|Power) Charge(?:, .+)?$/i,
    );
    if (killedGrant && !hasRarityChargeCounts) {
      const type = chargeType(killedGrant[1]!);
      if (type) emitChargeGain(clause, emit, type, text, ['event:kill']);
      continue;
    }
    const embeddedGain = text.match(
      /^(?:.+\. )?When the ritual is complete the Corpse is consumed and you gain an? (Frenzy|Endurance|Power) Charge\.?$/i,
    );
    if (embeddedGain) {
      const type = chargeType(embeddedGain[1]!);
      if (type) {
        const trigger = eventFacts(text).filter((value) => value !== 'event:critical-hit');
        emitChargeGain(
          clause,
          emit,
          type,
          text,
          trigger.length ? trigger : [`condition:${slug(text)}`],
        );
      }
      continue;
    }

    // Percent or flat charge gain modifiers preserve type and event scope.
    const gainPercent = text.match(
      /^(\d+(?:\.\d+)?%?) (?:increased|more) (Frenzy|Endurance|Power) Charges? gained$/i,
    );
    if (gainPercent) {
      const type = chargeType(gainPercent[2]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'scales',
          gives: fact(type, 'gain-amount'),
          summary: text,
          mapping: 'reviewed',
        });
      continue;
    }

    // Charge-dependent benefits while a charge is held.
    const whileHeld = text.match(/^(.+?) while you have an? (Frenzy|Endurance|Power) Charge$/i);
    if (whileHeld) {
      const type = chargeType(whileHeld[2]!);
      const benefit = slug(whileHeld[1]!);
      if (type && benefit)
        emit(clause, {
          family: 'scaling',
          effect: 'scales',
          gives: `charge:benefit:${keyFor(type)}:${benefit}`,
          needs: [fact(type, 'available')],
          scope: { actor: 'player' },
          summary: text,
          mapping: 'reviewed',
        });
      continue;
    }
    const perConsumed = text.match(/^(.+?) per (Frenzy|Endurance|Power) Charge Consumed$/i);
    if (perConsumed) {
      if (/^(?:when|if|unless|while) /i.test(text)) continue;
      const type = chargeType(perConsumed[2]!);
      const benefit = slug(perConsumed[1]!);
      if (type && benefit)
        emit(clause, {
          family: 'scaling',
          effect: 'scales',
          gives: `charge:benefit:${keyFor(type)}:${benefit}:per-consumed`,
          needs: [fact(type, 'spent')],
          scope: { actor: 'player' },
          summary: text,
          gaps: [
            'The result depends on the number of charges consumed. This mapper does not infer a numeric result.',
          ],
          mapping: 'reviewed',
        });
      if (type && /\bRepeat\b/i.test(text))
        emit(clause, {
          family: 'delivery',
          effect: 'repeats',
          gives: 'delivery:repeat:attack',
          needs: [fact(type, 'spent')],
          scope: { actor: 'player', damage: 'attack' },
          summary: text,
          gaps: [
            'Repeat count depends on the number of charges consumed and the eligible attack context.',
          ],
          mapping: 'reviewed',
        });
      continue;
    }
    const perHeld = text.match(/^(.+?) per (Frenzy|Endurance|Power) Charge$/i);
    if (perHeld) {
      const type = chargeType(perHeld[2]!);
      const benefit = slug(perHeld[1]!);
      if (type && benefit)
        emit(clause, {
          family: 'scaling',
          effect: 'scales',
          gives: `charge:benefit:${keyFor(type)}:${benefit}:per-held`,
          needs: [fact(type, 'available')],
          scope: { actor: 'player' },
          summary: text,
          gaps: ['The result depends on current charge count and any applicable maximum.'],
          mapping: 'reviewed',
        });
      continue;
    }

    const afterConsume = text.match(
      /^(.+?) if you(?:'ve| have) consumed an? (Frenzy|Endurance|Power) Charge Recently$/i,
    );
    if (afterConsume) {
      const type = chargeType(afterConsume[2]!);
      if (type)
        emit(clause, {
          family: 'scaling',
          effect: 'scales',
          gives: `charge:benefit:${keyFor(type)}:${slug(afterConsume[1]!)}:after-consumption`,
          needs: [fact(type, 'spent-recently')],
          scope: { actor: 'player', window: 'recently' },
          summary: text,
          gaps: [
            'The recent-consumption window must be interpreted by the game rules. The mapper does not provide a timer.',
          ],
          mapping: 'reviewed',
        });
      continue;
    }

    // Requirements distinguish a minimum charge threshold from consumption.
    const required = text.match(
      /^Requires (\d+) (Frenzy|Endurance|Power) Charges? to use(?: this Skill)?\.?$/i,
    );
    if (required) {
      const type = chargeType(required[2]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'requires',
          gives: `charge:${keyFor(type)}:required`,
          needs: [fact(type, 'available')],
          threshold: { key: fact(type, 'available'), min: Number(required[1]) },
          scope: { actor: 'player', event: 'skill-use' },
          summary: text,
          gaps: ['A requirement does not by itself establish whether the charge is consumed.'],
          mapping: 'reviewed',
        });
      continue;
    }

    const maximumRequired = text.match(
      /^Can only be used while you have maximum (Frenzy|Endurance|Power) Charges?\.?$/i,
    );
    if (maximumRequired) {
      const type = chargeType(maximumRequired[1]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'requires',
          gives: `charge:${keyFor(type)}:at-maximum`,
          needs: [fact(type, 'available'), 'condition:at-maximum-' + keyFor(type) + '-charges'],
          scope: { actor: 'player', event: 'skill-use' },
          summary: text,
          mapping: 'reviewed',
        });
      continue;
    }

    // Charge consumption. Add an optional path for "if possible" and keep ongoing drains visible.
    const consume = text.split(/(?<=\.) /).flatMap((sentence) => {
      const match = sentence.match(
        /^(?:(?:Supported Skills|Supported Fire Spells) (?:will )?|This Skill's cooldown can be bypassed by )?(?:Consume|Consumes|expending|expend|expends) (?:(all|\d+|a|an|one) )?(?:(?:your|current) )?(Frenzy|Endurance|Power) Charges?(?:[. ,]|$)/i,
      );
      return match ? [match] : [];
    })[0];
    if (consume) {
      const type = chargeType(consume[2]!);
      if (!type) continue;
      const quantityText = (consume[1] ?? 'one').toLowerCase();
      const amount = /^\d+$/.test(quantityText) ? Number(quantityText) : 1;
      const optional = /\bif you have one\b|\bif possible\b|\bif you have any\b/i.test(text);
      const timed = /every (\d+(?:\.\d+)?) seconds?/i.exec(text)?.[1];
      const triggerNeeds = eventFacts(consume.input ?? text);
      emit(clause, {
        family: 'resource',
        effect: 'consumes',
        gives: fact(type, 'spent'),
        needs: [fact(type, 'available'), ...triggerNeeds],
        ...(amount > 1 ? { threshold: { key: fact(type, 'available'), min: amount } } : {}),
        scope: {
          actor: 'player',
          event: /cooldown can be bypassed/i.test(text)
            ? 'cooldown-bypass'
            : timed
              ? 'ongoing'
              : 'skill-use',
          ...(timed ? { window: `every:${timed}s` } : {}),
        },
        summary: text,
        ...(timed
          ? {
              gaps: [
                `This spends a charge every ${timed} seconds while active. Sustained operation requires a generation rate and charge cap.`,
              ],
            }
          : /cooldown can be bypassed/i.test(text)
            ? {
                gaps: [
                  'Charge spending is conditional on choosing a cooldown bypass. It does not establish a fixed charge cost on every use.',
                ],
              }
            : quantityText === 'all'
              ? {
                  gaps: [
                    'The number consumed follows the current charge count and cannot be inferred from this clause alone.',
                  ],
                }
              : {}),
        costs: [text],
        mapping: 'reviewed',
      });
      emit(clause, {
        family: 'resource',
        effect: 'consumes',
        gives: fact(type, 'spent-recently'),
        needs: [fact(type, 'spent')],
        scope: { actor: 'player', window: 'recently' },
        summary: text,
        gaps: ['The game-defined recent-consumption window is not evaluated here.'],
        mapping: 'partial',
      });
      const reward =
        /\b(?:to gain|to create|to cause|to perform|to trigger) (?:an? |the )?(.+?)(?:\.|,|$)/i.exec(
          consume.input ?? text,
        )?.[1];
      if (reward)
        emit(clause, {
          family: 'payoff',
          effect: 'rewards',
          gives: `charge:payoff:${slug(reward)}`,
          needs: [fact(type, 'spent')],
          scope: {
            actor: 'player',
            event: /cooldown can be bypassed/i.test(text)
              ? 'cooldown-bypass'
              : timed
                ? 'ongoing'
                : 'skill-use',
          },
          summary: text,
          ...(optional
            ? {
                gaps: [
                  'This payoff is conditional on a charge being available when the Skill is used.',
                ],
              }
            : {}),
          mapping: 'reviewed',
        });
      continue;
    }

    if (/\bRepeat\b/i.test(text) && /\bCharge consumed\b/i.test(text)) {
      const type = chargeType(
        /\b(Frenzy|Endurance|Power) Charge consumed\b/i.exec(text)?.[1] ?? '',
      );
      if (type)
        emit(clause, {
          family: 'delivery',
          effect: 'repeats',
          gives: 'delivery:repeat:attack',
          needs: [fact(type, 'spent')],
          scope: { actor: 'player', damage: 'attack' },
          summary: text,
          gaps: [
            'Repeat count depends on the number of charges consumed and the eligible attack context.',
          ],
          mapping: 'reviewed',
        });
      continue;
    }

    // Explicit maximum and duration changes.
    const duration =
      text.match(/^(\d+(?:-\d+)?%?) increased (Frenzy|Endurance|Power) Charge Duration$/i) ??
      text.match(/^(\d+(?:-\d+)?%?) increased (Endurance|Frenzy|Power) Charge Duration$/i);
    if (duration) {
      const type = chargeType(duration[2]!);
      if (type)
        emit(clause, {
          family: 'resource',
          effect: 'modifies',
          gives: fact(type, 'duration'),
          summary: text,
          mapping: 'reviewed',
        });
      continue;
    }
    const allDurations =
      text.match(
        /^(\d+(?:-\d+)?%?) increased (Endurance|Frenzy) and (Frenzy|Power|Endurance) Charge Duration$/i,
      ) ??
      text.match(
        /^(\d+(?:-\d+)?%?) increased (Endurance|Frenzy), (Frenzy|Power|Endurance) and (Power|Endurance|Frenzy) Charge Duration$/i,
      );
    if (allDurations) {
      const types = allDurations
        .slice(2)
        .filter((value): value is string => !!value && !!chargeType(value));
      for (const value of new Set(types)) {
        const type = chargeType(value)!;
        emit(clause, {
          family: 'resource',
          effect: 'modifies',
          gives: fact(type, 'duration'),
          summary: text,
          mapping: 'reviewed',
        });
      }
      continue;
    }

    // Contradictions are explicit for this skill context. They do not erase already-held charges.
    const cannotGain = text.match(
      /^You cannot gain (Frenzy|Endurance|Power) Charges? while using this Skill$/i,
    );
    if (cannotGain) {
      const type = chargeType(cannotGain[1]!);
      if (type)
        emit(clause, {
          family: 'control',
          effect: 'prevents',
          gives: fact(type, 'gain-blocked'),
          forbids: [fact(type, 'gained')],
          scope: { actor: 'player', event: 'skill-use', skill: entity.id, local: true },
          summary: text,
          gaps: [
            'This blocks new gains while the Skill is in use. It does not establish that existing charges are consumed or removed.',
          ],
          mapping: 'reviewed',
        });
      continue;
    }
  }
};
