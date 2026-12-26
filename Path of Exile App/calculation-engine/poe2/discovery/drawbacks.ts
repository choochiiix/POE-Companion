import type { Entity, Mapper } from './types.ts';

const clean = (value: string): string => value.replace(/\s+/g, ' ').trim();

const playerKinds = new Set<Entity['kind']>(['unique', 'passive', 'augment', 'affix']);
const amount = '(?:\\d+(?:\\.\\d+)?|\\(\\d+(?:\\.\\d+)?-\\d+(?:\\.\\d+)?\\))';
const percent = `${amount}%`;
const resource = (name: string): string => name.toLowerCase().replace(/\s+/g, '-');
const positiveAmounts = (text: string): boolean => {
  for (const range of text.matchAll(/\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)/g)) {
    if (!(Number(range[1]) > 0 && Number(range[2]) >= Number(range[1]))) return false;
  }
  for (const value of text.matchAll(/\b(\d+(?:\.\d+)?)%?/g)) {
    if (!(Number(value[1]) > 0)) return false;
  }
  return true;
};

/** Explicit resource loss and self-damage clauses. Costs, sacrifices and damage
 * delivery types remain separate unless the source names them explicitly. */
export const drawbackRules: Mapper = (entity, emit) => {
  if (!playerKinds.has(entity.kind)) return;
  for (const clause of entity.clauses) {
    if (clause.noise || clause.quality) continue;
    const line = clean(clause.text);
    if (!line || !positiveAmounts(line)) continue;

    const fireflower = new RegExp(
      `^Take (${amount}) Fire Damage when you Ignite an Enemy\\.?$`,
      'i',
    ).exec(line);
    if (entity.kind === 'unique' && fireflower) {
      emit(clause, {
        family: 'drawback',
        effect: 'contributes',
        gives: 'self:fire',
        needs: ['event:you-ignite'],
        scope: {
          actor: 'player',
          target: 'self',
          owner: 'player',
          damage: 'fire',
          event: 'you-ignite',
          stage: 'damage',
        },
        summary: line,
        gaps: [
          'The clause states Fire damage but does not classify it as a hit or damage over time.',
          'This is a player-caused Ignite event. A target already Ignited by another source does not satisfy it.',
        ],
        mapping: 'reviewed',
        reason:
          'Whole-clause wording explicitly ties the self Fire damage to the player igniting an enemy.',
      });
      continue;
    }

    if (
      entity.kind === 'unique' &&
      /^Take Physical Damage equal to \d+(?:\.\d+)?% of your maximum Life when you use an Attack\.?$/i.test(
        line,
      )
    ) {
      emit(clause, {
        family: 'drawback',
        effect: 'contributes',
        gives: 'self:physical',
        needs: ['used:attack'],
        scope: {
          actor: 'player',
          target: 'self',
          damage: 'physical',
          event: 'attack-use',
          stage: 'damage',
        },
        summary: line,
        gaps: [
          'Direct player use of an Attack is required. An attack delivered by a proxy or triggered effect is not established by this rule.',
          'Physical damage is explicit, but the clause does not classify it as a hit or damage over time.',
          'The numeric amount depends on maximum Life. No hit size or mitigation result is inferred.',
        ],
        mapping: 'partial',
        reason:
          'The source names an Attack-use trigger and Physical damage, without specifying delivery as a hit.',
      });
      continue;
    }

    const chaosDrain = new RegExp(
      `^Take (${amount}) Chaos damage per second per Endurance Charge\\.?$`,
      'i',
    ).exec(line);
    if (entity.kind === 'unique' && chaosDrain) {
      emit(clause, {
        family: 'drawback',
        effect: 'contributes',
        gives: 'self:chaos-over-time',
        needs: ['charge:endurance:available'],
        threshold: { key: 'charge:endurance:available', min: 1 },
        scope: {
          actor: 'player',
          target: 'self',
          damage: 'chaos',
          event: 'ongoing',
          stage: 'damage',
          window: 'per-second',
        },
        summary: line,
        gaps: [
          'The Chaos damage rate scales with the current Endurance Charge count.',
          'Charge uptime and the net remaining damage after other defenses are unresolved.',
        ],
        mapping: 'reviewed',
        reason: 'The source explicitly states recurring Chaos damage per held Endurance Charge.',
      });
      continue;
    }

    // Resource drains are not damage. Preserve their trigger and resource type.
    const ongoingLoss = new RegExp(
      `^(?:You )?Lose (${percent}) of maximum (Life|Mana|Energy Shield) per second(?: (while|if) (you have a Soul|Sprinting))?\\.?$`,
      'i',
    ).exec(line);
    if (ongoingLoss) {
      const resourceName = resource(ongoingLoss[2]!);
      const conditionText = ongoingLoss[4]?.toLowerCase();
      const needs = conditionText
        ? [conditionText === 'you have a soul' ? 'condition:have-a-soul' : 'condition:sprinting']
        : [];
      emit(clause, {
        family: 'drawback',
        effect: 'consumes',
        gives: `loss:${resourceName}`,
        ...(needs.length ? { needs } : {}),
        scope: {
          actor: 'player',
          target: 'self',
          event: 'ongoing',
          window: 'per-second',
          local: !!conditionText,
        },
        summary: line,
        gaps: [
          'This is a resource loss, not a damage event. Net resource state depends on other gains and recovery.',
        ],
        mapping: conditionText ? 'partial' : 'reviewed',
      });
      continue;
    }

    const killLoss = new RegExp(
      `^(?:You )?Lose (${percent}|${amount}) (?:of maximum )?(Life|Mana|Energy Shield) (?:on Kill|per enemy killed)\\.?$`,
      'i',
    ).exec(line);
    if (killLoss) {
      const resourceName = resource(killLoss[2]!);
      emit(clause, {
        family: 'drawback',
        effect: 'consumes',
        gives: `loss:${resourceName}`,
        needs: ['event:kill'],
        scope: { actor: 'player', target: 'self', event: 'kill' },
        summary: line,
        gaps: [
          'This is a resource loss on a kill event, not damage. Kill attribution and repeated-event totals are not calculated.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }

    const pairedChaosUse = new RegExp(
      `^(?:You )?Lose (${percent}|${amount}) of maximum (Life|Mana|Energy Shield) and (Life|Mana|Energy Shield) when you use a Chaos Skill\\.?$`,
      'i',
    ).exec(line);
    if (pairedChaosUse) {
      for (const resourceName of new Set([pairedChaosUse[2]!, pairedChaosUse[3]!].map(resource))) {
        emit(clause, {
          family: 'drawback',
          effect: 'consumes',
          gives: `loss:${resourceName}`,
          needs: ['event:chaos-skill-use'],
          scope: { actor: 'player', target: 'self', event: 'chaos-skill-use' },
          summary: line,
          gaps: [
            'This is a resource loss, not damage. The event frequency and net resource state are unresolved.',
          ],
          mapping: 'reviewed',
        });
      }
      continue;
    }

    const useLoss = new RegExp(
      `^(?:You )?Lose (${percent}|${amount}) (?:of maximum )?(Life|Mana|Energy Shield) when you use (a )?(Skill|Chaos Skill)\\.?$`,
      'i',
    ).exec(line);
    if (useLoss) {
      const resourceName = resource(useLoss[2]!);
      const chaosOnly = useLoss[4]!.toLowerCase() === 'chaos skill';
      const event = chaosOnly ? 'event:chaos-skill-use' : 'event:skill-use';
      emit(clause, {
        family: 'drawback',
        effect: 'consumes',
        gives: `loss:${resourceName}`,
        needs: [event],
        scope: {
          actor: 'player',
          target: 'self',
          event: chaosOnly ? 'chaos-skill-use' : 'skill-use',
        },
        summary: line,
        gaps: [
          'This is a resource loss, not damage. The event frequency and net resource state are unresolved.',
        ],
        mapping: 'reviewed',
      });
      continue;
    }
  }
};
