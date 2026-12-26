import type { Entity, Mapper } from './types.ts';
import { weaponName } from './labels.ts';

const isQuarterstaff = (entity: Entity): boolean =>
  [entity.weapon, entity.slot, ...(entity.types ?? [])].some((value) =>
    /quarterstaff/i.test(value ?? ''),
  );

/** Reviewed attribute, weapon mastery, Sand Disk, and Heavy Stun mappings. */
export const masteryRules: Mapper = (entity, emit) => {
  // These are whole-clause parsers. The full match is intentional so nearby wording changes,
  // unsupported damage types, and unrelated named entities do not inherit a reviewed rule.
  for (const clause of entity.clauses) {
    const text = clause.text.trim().replace(/\s+/g, ' ');
    if (clause.noise || clause.quality) continue;
    if (
      entity.kind === 'passive' &&
      /^Grants Skill: (?:<underline>)?\{?Sand of the Dunes\}?$/i.test(text)
    ) {
      emit(clause, {
        family: 'grant',
        effect: 'grants',
        gives: 'grant:triggered-sand-disk',
        summary: entity.name + ' grants Sand of the Dunes through this choice.',
        gaps: [
          'Allocate the exact passive variant. Its other skill choices are unavailable at the same time.',
        ],
        priority: 9,
      });
      continue;
    }
    if (
      entity.kind === 'passive' &&
      /^Gain an additional Weapon Set Select 1 free Weapon Mastery for each Weapon Set$/i.test(text)
    ) {
      emit(clause, {
        family: 'grant',
        effect: 'grants',
        gives: 'grant:weapon-mastery',
        summary: 'Select one free Weapon Mastery for each set. Only the active set contributes.',
        priority: 6,
      });
      continue;
    }
    const increased = /^([1-9]\d*)% increased (Strength|Dexterity|Intelligence)$/.exec(text);
    if (increased && entity.kind === 'passive') {
      const attr = increased[2]!.toLowerCase();
      emit(clause, {
        family: 'scaling',
        effect: 'modifies',
        gives: 'attribute:' + attr,
        needs: ['base:' + attr],
        scope: { stage: 'increase' },
        summary: entity.name + ' increases ' + increased[2] + ' by ' + increased[1] + '%.',
        gaps: ['Check the final attribute total before counting a threshold.'],
        priority: 6,
      });
      continue;
    }
    let match: RegExpMatchArray | null;
    match = text.match(/^Adds (\d+) to (\d+) Lightning Damage to Attacks per (\d+) Intelligence$/i);
    if (match && entity.kind === 'unique') {
      emit(clause, {
        family: 'scaling',
        effect: 'adds',
        gives: 'hit:lightning',
        needs: ['attribute:intelligence', 'hit:attack'],
        threshold: { key: 'attribute:intelligence', min: Number(match[3]) },
        scope: { damage: 'attack' },
        summary: `Adds ${match[1]} to ${match[2]} Lightning Damage to Attacks per ${match[3]} Intelligence.`,
        mapping: 'reviewed',
        priority: 8,
      });
      continue;
    }
    match = text.match(/^(\d+(?:\.\d+)?%) increased Weapon Damage per (\d+) Strength$/i);
    if (match && entity.kind === 'unique' && isQuarterstaff(entity)) {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scale:weapon-damage-per-strength',
        needs: ['attribute:strength', 'weapon:quarterstaff'],
        threshold: { key: 'attribute:strength', min: Number(match[2]) },
        scope: { slot: 'main-hand', damage: 'weapon' },
        summary: `${entity.name} grants ${match[1]} increased Weapon Damage per ${match[2]} Strength while wielding this quarterstaff.`,
        mapping: 'reviewed',
        priority: 9,
      });
      continue;
    }
    match = text.match(/^(\d+(?:\.\d+)?%) increased Attack Speed per (\d+) Dexterity$/i);
    if (match) {
      if (entity.kind !== 'unique' && entity.kind !== 'passive') continue;
      const quarterstaff = entity.kind === 'unique' && isQuarterstaff(entity);
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scale:attack-speed-per-dexterity',
        needs: [
          'attribute:dexterity',
          ...(quarterstaff ? ['weapon:quarterstaff'] : ['hit:attack']),
        ],
        threshold: { key: 'attribute:dexterity', min: Number(match[2]) },
        scope: { ...(quarterstaff ? { slot: 'main-hand' } : {}), damage: 'attack' },
        summary: `${entity.name} grants ${match[1]} increased Attack Speed per ${match[2]} Dexterity${quarterstaff ? ' while wielding this quarterstaff' : ''}.`,
        mapping: 'reviewed',
        priority: quarterstaff ? 8 : 5,
      });
      continue;
    }
    match = text.match(
      /^(\d+(?:\.\d+)?%) increased Attack Speed per (\d+) Dexterity, up to a maximum of (\d+(?:\.\d+)?%)$/i,
    );
    if (match && entity.kind === 'passive') {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scale:attack-speed-per-dexterity',
        needs: ['attribute:dexterity', 'hit:attack'],
        threshold: { key: 'attribute:dexterity', min: Number(match[2]) },
        scope: { damage: 'attack' },
        summary: `${entity.name} grants ${match[1]} increased Attack Speed per ${match[2]} Dexterity up to the stated ${match[3]} cap.`,
        mapping: 'partial',
        gaps: [
          'The per-attribute cap is retained in the source explanation but not applied to calculated totals.',
        ],
        priority: 4,
      });
      continue;
    }
    match = text.match(
      /^(\d+(?:\.\d+)?%) increased Area of Effect for Attacks per (\d+) Intelligence$/i,
    );
    if (match && entity.kind === 'unique' && isQuarterstaff(entity)) {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scale:attack-area-per-intelligence',
        needs: ['attribute:intelligence', 'weapon:quarterstaff'],
        threshold: { key: 'attribute:intelligence', min: Number(match[2]) },
        scope: { slot: 'main-hand', damage: 'attack' },
        summary: `${entity.name} grants ${match[1]} increased Area of Effect for Attacks per ${match[2]} Intelligence.`,
        mapping: 'reviewed',
        priority: 7,
      });
      continue;
    }
    match = text.match(
      /^([+-]?\d+)%? increased (Spell(?: Damage)?|Attack(?: Damage)?|Weapon Damage|Evasion(?: Rating)?|Melee(?: Damage)?|Area of Effect|Damage) per (\d+) (Strength|Dexterity|Intelligence)$/i,
    );
    if (match && (entity.kind === 'passive' || entity.kind === 'unique')) {
      const attribute = match[4]!.toLowerCase(),
        phrase = match[2]!.toLowerCase();
      const stat = phrase.startsWith('spell')
        ? 'spell-damage'
        : phrase.startsWith('attack')
          ? 'attack-damage'
          : phrase.startsWith('weapon')
            ? 'weapon-damage'
            : phrase.startsWith('evasion')
              ? 'evasion'
              : phrase.startsWith('melee')
                ? 'melee-damage'
                : phrase === 'area of effect'
                  ? 'area'
                  : 'damage';
      const needs = [
        `attribute:${attribute}`,
        ...(stat === 'weapon-damage' && entity.kind === 'unique' && entity.weapon
          ? [`weapon:${weaponName(entity.weapon)}`]
          : []),
        ...(stat === 'spell-damage'
          ? ['hit:spell']
          : stat === 'attack-damage'
            ? ['hit:attack']
            : []),
      ];
      const amount = match[1]!.endsWith('%') ? match[1]! : match[1] + '%';
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: `scale:${stat}-per-${attribute}`,
        needs,
        threshold: { key: `attribute:${attribute}`, min: Number(match[3]) },
        scope: { damage: stat === 'damage' ? 'hit' : stat === 'area' ? 'attack' : stat },
        summary: `${entity.name} grants ${amount} increased ${match[2]} per ${match[3]} ${match[4]}.`,
        mapping: 'reviewed',
        priority: stat === 'spell-damage' ? 5 : 3,
      });
      continue;
    }
    match = text.match(/^(\d+(?:\.\d+)?%) more (Unarmed Damage) per (\d+) Strength$/i);
    if (match && entity.kind === 'unique') {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'scale:unarmed-damage-per-strength',
        needs: ['attribute:strength', 'weapon:unarmed'],
        threshold: { key: 'attribute:strength', min: Number(match[3]) },
        scope: { damage: 'unarmed' },
        summary: `${entity.name} grants ${match[1]} more Unarmed Damage per ${match[3]} Strength while Unarmed.`,
        mapping: 'reviewed',
        priority: 6,
      });
      continue;
    }
    match = text.match(/^\+(\d+) to Armour per (Strength|Dexterity|Intelligence)$/i);
    if (match && entity.kind === 'unique') {
      const attribute = match[2]!.toLowerCase();
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: `scale:armour-per-${attribute}`,
        needs: [`attribute:${attribute}`],
        scope: { damage: 'defence' },
        summary: `${entity.name} grants +${match[1]} Armour per ${match[2]}.`,
        mapping: 'reviewed',
        priority: 4,
      });
      continue;
    }
    match = text.match(
      /^Regenerate (\d+(?:\.\d+)?) Life per second for every (\d+) Intelligence$/i,
    );
    if (match && entity.kind === 'unique') {
      emit(clause, {
        family: 'recovery',
        effect: 'gains',
        gives: 'scale:life-regeneration-per-intelligence',
        needs: ['attribute:intelligence'],
        threshold: { key: 'attribute:intelligence', min: Number(match[2]) },
        scope: { damage: 'recovery' },
        summary: `${entity.name} regenerates ${match[1]} Life per second for every ${match[2]} Intelligence.`,
        mapping: 'reviewed',
        priority: 4,
      });
      continue;
    }
    match = text.match(/^(\d+) to (\d+) Added Attack Fire Damage per (\d+) Strength$/i);
    if (match && entity.kind === 'unique' && weaponName(entity.weapon ?? '') === 'one-hand-mace') {
      emit(clause, {
        family: 'scaling',
        effect: 'adds',
        gives: 'hit:fire',
        needs: ['attribute:strength', 'hit:attack', 'weapon:one-hand-mace'],
        threshold: { key: 'attribute:strength', min: Number(match[3]) },
        scope: { slot: 'main-hand', damage: 'attack' },
        summary: `${entity.name} adds ${match[1]} to ${match[2]} Fire Damage to Attacks per ${match[3]} Strength while using this weapon.`,
        mapping: 'reviewed',
        priority: 6,
      });
      continue;
    }
    match = text.match(
      /^Hits with this Weapon have (\d+)% chance to Trigger (.+) per (\d+) Strength$/i,
    );
    if (match && entity.kind === 'unique' && weaponName(entity.weapon ?? '')) {
      const trigger = match[2]!
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      emit(clause, {
        family: 'trigger',
        effect: 'enables',
        gives: `trigger:${trigger}:chance`,
        needs: ['attribute:strength', 'hit:attack', `weapon:${weaponName(entity.weapon!)}`],
        threshold: { key: 'attribute:strength', min: Number(match[3]) },
        scope: { slot: 'main-hand', event: 'weapon-hit' },
        summary: `Hits with ${entity.name} have a ${match[1]}% chance to trigger ${match[2]} per ${match[3]} Strength.`,
        gaps: ['The proc chance and trigger cooldown are not simulated.'],
        mapping: 'partial',
        priority: 4,
      });
      continue;
    }
    match = text.match(
      /^Minions from this skill have (\d+(?:\.\d+)?%) increased (Damage|Area of Effect|Attack Speed)\s+per (\d+) of your (Strength|Dexterity)$/i,
    );
    if (match && (entity.kind === 'skill' || entity.kind === 'support')) {
      const stat = match[2]!.toLowerCase().replaceAll(' ', '-'),
        attribute = match[4]!.toLowerCase();
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: `scale:minion-${stat}-per-${attribute}`,
        needs: [`attribute:${attribute}`],
        threshold: { key: `attribute:${attribute}`, min: Number(match[3]) },
        scope: { actor: 'minion', owner: 'player', skill: entity.id, damage: 'minion' },
        summary: `Minions from this skill have ${match[1]} increased ${match[2]} per ${match[3]} of your ${match[4]}.`,
        mapping: 'reviewed',
        priority: 5,
      });
      continue;
    }
    match = text.match(
      /^Swarms have (\d+(?:\.\d+)?%) increased (Damage|Area of Effect|Attack Speed)\s+per (\d+) of your (Strength|Dexterity)$/i,
    );
    if (match && entity.kind === 'skill') {
      const stat = match[2]!.toLowerCase().replaceAll(' ', '-'),
        attribute = match[4]!.toLowerCase();
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: `scale:minion-${stat}-per-${attribute}`,
        needs: [`attribute:${attribute}`],
        threshold: { key: `attribute:${attribute}`, min: Number(match[3]) },
        scope: { actor: 'minion', owner: 'player', skill: entity.id, damage: 'minion' },
        summary: `Swarms from ${entity.name} have ${match[1]} increased ${match[2]} per ${match[3]} of your ${match[4]}.`,
        mapping: 'reviewed',
        priority: 4,
      });
      continue;
    }
    match = text.match(
      /^\+(\d+) to (Stun|Ailment) Threshold per (Strength|Dexterity|Intelligence)$/i,
    );
    if (match && entity.kind === 'passive') {
      const attribute = match[3]!.toLowerCase(),
        stat = match[2]!.toLowerCase();
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: `scale:${stat}-threshold-per-${attribute}`,
        needs: [`attribute:${attribute}`],
        scope: { damage: 'control' },
        summary: `${entity.name} grants +${match[1]} to ${stat} Threshold per ${match[3]}.`,
        mapping: 'reviewed',
        priority: 3,
      });
      continue;
    }
    match = text.match(/^\+(\d+) Life per (\d+) (Strength|Dexterity|Intelligence)$/i);
    if (match && entity.kind === 'passive') {
      const attribute = match[3]!.toLowerCase();
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: `scale:life-per-${attribute}`,
        needs: [`attribute:${attribute}`],
        threshold: { key: `attribute:${attribute}`, min: Number(match[2]) },
        scope: { damage: 'resource' },
        summary: `${entity.name} grants +${match[1]} Life per ${match[2]} ${match[3]}.`,
        mapping: 'reviewed',
        priority: 3,
      });
      continue;
    }
    if (
      (entity.kind === 'passive' || entity.kind === 'support') &&
      /^Final Strikes can be performed twice in succession$/i.test(text)
    ) {
      emit(clause, {
        family: 'payoff',
        effect: 'repeats',
        gives: 'attack:final-strike-repeat',
        needs: ['attack:final-strike'],
        scope: { damage: 'attack' },
        summary: 'This mastery allows Final Strikes to be performed twice in succession.',
        mapping: 'reviewed',
        priority: 8,
      });
      continue;
    }
    if (
      entity.kind === 'support' &&
      /^Final Strike of Supported Skills can be performed twice in succession$/i.test(text)
    ) {
      emit(clause, {
        family: 'payoff',
        effect: 'repeats',
        gives: 'attack:final-strike-repeat',
        needs: ['attack:final-strike'],
        scope: { damage: 'attack', supported: true },
        summary:
          entity.name + ' lets the supported skill perform its Final Strike twice in succession.',
        mapping: 'reviewed',
        priority: 8,
      });
      continue;
    }
    if (entity.kind === 'passive' && /^Strikes deal Splash Damage$/i.test(text)) {
      emit(clause, {
        family: 'delivery',
        effect: 'modifies',
        gives: 'hit:strike-splash',
        needs: ['hit:strike'],
        scope: { damage: 'melee' },
        summary: 'This mastery gives Strikes Melee Splash Damage.',
        mapping: 'reviewed',
        priority: 6,
      });
      continue;
    }
    if (entity.kind === 'passive' && /^Physical Damage with Hits is Lucky$/i.test(text)) {
      emit(clause, {
        family: 'payoff',
        effect: 'modifies',
        gives: 'hit:physical-lucky',
        needs: ['hit:physical'],
        scope: { damage: 'physical-hit' },
        summary: 'This mastery makes Physical Damage with Hits Lucky.',
        mapping: 'reviewed',
        priority: 5,
      });
      continue;
    }
    if (
      entity.kind === 'passive' &&
      /^20% of Blood Loss on enemies Leeched as Life on Killing Blow$/i.test(text)
    ) {
      emit(clause, {
        family: 'recovery',
        effect: 'gains',
        gives: 'recovery:life-from-blood-loss',
        needs: ['event:killing-blow', 'enemy:blood-loss'],
        summary: 'This mastery leeches 20% of Blood Loss on enemies as Life on Killing Blow.',
        mapping: 'partial',
        gaps: ['Exact timing and interaction with other leech rules are not modeled.'],
        priority: 3,
      });
      continue;
    }
    if (
      entity.kind === 'passive' &&
      /^Hits from your Sand Disks inflict (\d+) Wind Blade$/i.test(text)
    ) {
      const blades = text.match(/^Hits from your Sand Disks inflict (\d+) Wind Blade$/i)?.[1];
      emit(clause, {
        family: 'ailment',
        effect: 'inflicts',
        gives: 'inflict:wind-blade',
        needs: ['hit:sand-disk-of-the-dunes'],
        scope: { source: 'player-sand-disk', damage: 'hit' },
        summary: `Hits from your Sand Disks inflict ${blades} Wind Blade.`,
        mapping: 'reviewed',
        priority: 8,
      });
      continue;
    }
    if (
      entity.kind === 'skill' &&
      clause.definition &&
      /(?:^|\. )Using this Attack three times in quick succession causes a final strike that is slower and more powerful\.?$/i.test(
        text,
      )
    ) {
      emit(clause, {
        family: 'delivery',
        effect: 'enables',
        gives: 'attack:final-strike-enabled',
        needs: ['hit:strike'],
        scope: {
          skill: entity.id,
          definition: clause.definition,
          damage: 'attack',
          stage: 'skill-capability',
        },
        summary: 'This Strike has a Final Strike on its third quick use.',
        mapping: 'reviewed',
        priority: 6,
      });
      emit(clause, {
        family: 'payoff',
        effect: 'enables',
        gives: 'attack:final-strike',
        needs: ['attack:final-strike-enabled', 'event:third-quick-use'],
        scope: {
          skill: entity.id,
          definition: clause.definition,
          damage: 'attack',
          window: 'third-quick-use',
        },
        summary:
          'This Attack produces a slower, more powerful Final Strike on its third quick use.',
        gaps: [
          'The third-quick-use cadence is source-defined, but this discovery does not simulate whether the player has achieved it.',
        ],
        mapping: 'reviewed',
        priority: 8,
      });
      continue;
    }
    if (
      entity.kind === 'skill' &&
      clause.definition &&
      entity.manual !== false &&
      (!entity.primaryDefinition || entity.primaryDefinition === clause.definition) &&
      !entity.clauses.some(
        (c) => c.definition === clause.definition && /^Cannot Stun enemies$/i.test(c.text),
      ) &&
      /\b(?:heavy stunning enemies that are primed for stun|will heavy stun (?:them|enemies) that are primed for stun|(?:will )?cause(?:s)? a heavy stun on enemies that are primed for stun|hitting an enemy that is primed for stun will heavy stun them|instantly heavily stunning enemies which are primed for stun)\b/i.test(
        text,
      )
    ) {
      emit(clause, {
        family: 'trigger',
        effect: 'enables',
        gives: 'event:heavy-stun',
        needs: [
          'enemy:primed-for-stun',
          ...(entity.types?.includes('Attack') ? ['hit:attack'] : ['event:self-use']),
        ],
        scope: {
          skill: entity.id,
          definition: clause.definition,
          event: 'heavy-stun',
          damage: 'attack',
        },
        summary: `${entity.name} can Heavy Stun an enemy that is Primed for Stun.`,
        mapping: 'reviewed',
        gaps: ['Primed for Stun setup and Heavy Stun buildup thresholds are not calculated here.'],
        priority: entity.types?.includes('Strike') ? 8 : 5,
      });
      continue;
    }
  }

  if (
    entity.kind === 'skill' &&
    entity.rawId === 'Metadata/Items/Gems/SkillGemAscendancySandOfTheSlums'
  ) {
    const trigger = entity.clauses.find(
      (clause) =>
        clause.definition === 'triggered_sand_disk' &&
        /trigger a sand disk when you heavy stun/i.test(clause.text),
    );
    if (trigger)
      emit(trigger, {
        family: 'trigger',
        effect: 'triggers',
        gives: 'event:sand-disk-created',
        needs: ['event:heavy-stun', 'grant:triggered-sand-disk'],
        scope: { skill: entity.id, event: 'heavy-stun' },
        summary:
          'Sand of the Dunes triggers its specifically defined Sand Disk when you Heavy Stun a target. Its granted trigger skill has no Heavy Stun producer because its definition says it cannot stun.',
        mapping: 'reviewed',
        priority: 10,
      });
    const disk = entity.clauses.find(
      (clause) =>
        clause.definition === 'triggered_sand_disk' && /disks hit every/i.test(clause.text),
    );
    if (disk)
      emit(disk, {
        family: 'delivery',
        effect: 'contributes',
        gives: 'hit:sand-disk-of-the-dunes',
        needs: ['event:sand-disk-created'],
        scope: { skill: entity.id, definition: 'triggered_sand_disk', damage: 'hit' },
        summary:
          'The Sand of the Dunes trigger definition creates a Sand Disk that hits periodically. This identity is distinct from other Sand Disk skills.',
        mapping: 'reviewed',
        priority: 8,
      });
    const cannot = entity.clauses.find(
      (clause) =>
        clause.definition === 'triggered_sand_disk' && /cannot stun enemies/i.test(clause.text),
    );
    if (cannot)
      emit(cannot, {
        family: 'control',
        effect: 'prevents',
        gives: 'stun:cannot',
        scope: {
          skill: entity.id,
          definition: 'triggered_sand_disk',
          event: 'heavy-stun',
          local: true,
        },
        forbids: ['event:heavy-stun:' + entity.id],
        summary: 'Sand of the Dunes’ triggered Sand Disk cannot stun enemies.',
        mapping: 'reviewed',
        priority: 10,
      });
  }
};
