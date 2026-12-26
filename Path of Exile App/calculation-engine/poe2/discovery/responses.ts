import type { Mapper } from './types.ts';

const susceptibility: Record<string, string[]> = {
  life: ['loss:life', 'self:physical', 'self:chaos-over-time'],
  mana: ['loss:mana'],
  'energy-shield': ['loss:energy-shield'],
};

/** A recovery comparison is an answer to a loss, not a trigger for the
 * regeneration itself. Costs and untyped losses cannot activate hit mitigation. */
export const responseRules: Mapper = (entity, emit) => {
  if (!['base', 'unique', 'passive', 'augment', 'affix'].includes(entity.kind)) return;
  for (const clause of entity.clauses) {
    if (clause.noise || clause.quality) continue;
    const line = clause.text.trim();
    const scope = { actor: 'player', owner: 'player', target: 'self' };
    if (
      entity.kind === 'base' &&
      entity.rarity === 'Normal' &&
      entity.allowedSlots?.includes('body-armour') &&
      clause.id.endsWith(':armour') &&
      (entity.baseStats?.armour ?? 0) > 0
    ) {
      emit(clause, {
        effect: 'mitigates',
        family: 'defence',
        gives: 'mitigation:physical:hit',
        answers: ['self:physical'],
        needs: ['self:physical', 'damage:hit', 'defence:armour'],
        scope: { ...scope, damage: 'physical', stage: 'hit mitigation' },
        summary:
          entity.name +
          ' supplies Armour for Physical hits. First establish that the damage is a hit.',
        reason:
          'The body armour base lists positive Armour. The hit and physical damage gates still apply.',
        gaps: ['The prevented amount depends on total Armour and hit size.'],
        mapping: 'partial',
      });
      continue;
    }
    const chaos = /^\+(?:(\d+)|\((\d+)-(\d+)\))% to Chaos Resistance$/i.exec(line);
    if (
      chaos &&
      Number(chaos[1] ?? chaos[2]) > 0 &&
      Number(chaos[1] ?? chaos[2]) <= Number(chaos[1] ?? chaos[3])
    ) {
      emit(clause, {
        family: 'defence',
        effect: 'mitigates',
        gives: 'mitigation:chaos:over-time',
        answers: ['self:chaos-over-time'],
        needs: ['self:chaos-over-time'],
        scope: { ...scope, damage: 'chaos', window: 'per-second', stage: 'resistance' },
        summary:
          line + '. This may reduce Chaos damage over time if you are below your effective cap.',
        gaps: [
          'Check your actual resistance, applicable maximum, roll and any resistance overrides before counting a reduction.',
        ],
        mapping: 'partial',
        reason:
          'The whole modifier grants positive Chaos Resistance. It applies to the damage type without requiring a hit.',
      });
      continue;
    }
    const regen =
      /^Regenerate (\d+(?:\.\d+)?)% of maximum (Life|Energy Shield|Mana) per second$/i.exec(line);
    const cross = /^Regenerate Mana equal to (\d+(?:\.\d+)?)% of maximum Life per second$/i.exec(
      line,
    );
    if ((regen || cross) && Number(regen?.[1] ?? cross?.[1]) > 0) {
      const pool = regen?.[2] ?? 'Mana';
      const resource = pool.toLowerCase().replaceAll(' ', '-');
      const reasons = susceptibility[resource]!;
      emit(clause, {
        family: 'recovery',
        effect: 'generates',
        gives: 'recovery:' + resource + ':offset',
        answers: reasons,
        ...(reasons.length === 1 ? { needs: reasons } : { any: reasons }),
        summary: line + '. Compare this recovery rate with what you lose.',
        scope: { ...scope, event: 'ongoing', window: 'per-second', stage: 'recovery comparison' },
        reason:
          'The source grants a per-second recovery rate for this pool. The loss identifies the problem this rate could address.',
        gaps: [
          cross
            ? 'This Mana regeneration scales with maximum Life. Check both pools and all other regeneration restrictions.'
            : 'Regeneration can replenish the affected pool. It cannot prevent a lethal damage instance or guarantee sustain.',
        ],
        mapping: 'reviewed',
      });
    }
  }
};
