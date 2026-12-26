import { augmentCategoryMatches } from '../../../crafting-engine/poe2/augments.ts';
import type { Clause, Entity, Index, Mapper, Query } from './types.ts';
import { affixCompatibilityFact } from './affixes.ts';

export const socketGate = (rawId: string, target: string) =>
  'augment:socket:' + target + ':' + rawId;
export const bondGate = (rawId: string, target: string) => 'augment:bonded:' + target + ':' + rawId;
export const socketedJewel = (id: string) => `jewel:socketed:${id}`;
export const rolledAffix = (id: string) => `affix:rolled:${id}`;
const runeSocketCount = 'augment:socketed-rune';
const idolSocketCount = 'augment:socketed-idol';

function exactStat(clause: Clause, id: string, min: number, max: number): boolean {
  return (
    clause.statIds.length === 1 &&
    clause.statIds[0] === id &&
    clause.stats[id] === min &&
    clause.ranges?.length === 1 &&
    clause.ranges[0]?.[0] === min &&
    clause.ranges[0]?.[1] === max
  );
}

/** Rules for socketables whose source text and structured fields support a bounded mapping. */
export const socketableRules: Mapper = (entity, emit) => {
  if (entity.kind === 'passive') {
    const source = entity.clauses.find(
      (clause) =>
        clause.definition === 'identity:jewel-socket' &&
        clause.id === entity.rawId + ':jewel-socket' &&
        clause.text === 'Passive definition: Jewel Socket.' &&
        clause.refs.includes(entity.rawId),
    );
    if (source)
      emit(source, {
        family: 'grant',
        effect: 'enables',
        gives: 'jewel:access',
        needs: ['passive:' + entity.rawId],
        mapping: 'structured',
        scope: { actor: 'player', stage: 'equipment', slot: 'jewel' },
        summary:
          'Allocating Jewel Socket ' +
          entity.rawId +
          ' gives access to a socket in the passive tree.',
        gaps: ['Check the route and any existing occupant. Access alone grants no Jewel effect.'],
        reason: 'The tree node type, socket flag and socket list identify the same passive.',
      });
    return;
  }
  if (entity.kind === 'augment') {
    for (const clause of entity.clauses) {
      if (clause.noise || clause.quality) continue;
      const target = clause.definition?.split(':')[1];
      if (
        entity.rawId === 'Metadata/Items/SoulCores/EmergentPossibility' &&
        target === 'Gloves' &&
        clause.definition?.startsWith('effect:') &&
        /^Gain 1% of Damage as Extra Damage of a random Element per\s*Rune Socketed in Equipped Items$/i.test(
          clause.text,
        )
      ) {
        emit(clause, {
          family: 'conversion',
          effect: 'gains',
          gives: 'damage:extra-random-element',
          threshold: { key: runeSocketCount, min: 1 },
          scope: { actor: 'player', stage: 'global', slot: 'Gloves' },
          mapping: 'partial',
          priority: 6,
          summary:
            'Emergent Possibility on Gloves adds 1% of damage as extra damage of a random element per Rune actually socketed in equipped items.',
          gaps: [
            'Count only Runes placed in equipped-item augment sockets. The source does not identify the random element or its distribution, so this is not a fixed-element damage value.',
          ],
          reason:
            'The exact source clause names the random element and the per-Rune socket count. The augment target is Gloves.',
        });
      }
      if (
        entity.rawId === 'Metadata/Items/SoulCores/EmergentPossibility' &&
        target === 'Gloves' &&
        clause.definition?.startsWith('bonded:') &&
        /^20% increased Elemental Damage$/i.test(clause.text)
      ) {
        emit(clause, {
          family: 'scaling',
          effect: 'modifies',
          gives: 'damage:elemental-increased',
          any: ['hit:fire', 'hit:cold', 'hit:lightning'],
          scope: { actor: 'player', stage: 'global', slot: 'Gloves' },
          mapping: 'reviewed',
          priority: 4,
          summary:
            'The bonded Emergent Possibility modifier on Gloves grants 20% increased Elemental Damage.',
          gaps: [
            'This clause applies only while this Augment is bonded. Establish the exact placed item and its bonded state before counting the modifier.',
          ],
          reason:
            'The exact bonded modifier is a global Elemental Damage increase and the index adds the bonded and Gloves-target gates.',
        });
      }
      if (
        entity.rawId === 'Metadata/Items/SoulCores/CarvedMajesty' &&
        target === 'Body Armour' &&
        clause.definition?.startsWith('effect:') &&
        /^\+3 to Spirit per Idol socketed in your Equipment$/i.test(clause.text)
      ) {
        emit(clause, {
          family: 'scaling',
          effect: 'scales',
          gives: 'resource:spirit',
          threshold: { key: idolSocketCount, min: 1 },
          scope: { actor: 'player', stage: 'global', slot: 'Body Armour' },
          mapping: 'reviewed',
          priority: 6,
          summary:
            'Carved Majesty on Body Armour adds 3 Spirit for each Idol socketed in equipped items.',
          gaps: [
            'Only Idols in equipped items count. The separate bonded modifier requires its own condition.',
          ],
          reason:
            'The complete target effect gives an exact per-Idol Spirit contribution and identifies the equipment-wide count.',
        });
      }
      if (
        entity.rawId === 'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket' &&
        target === 'Gloves' &&
        clause.definition?.startsWith('effect:') &&
        /^Destroys all Augment Sockets on the item to create a Jewel Socket$/i.test(clause.text)
      ) {
        emit(clause, {
          family: 'control',
          effect: 'modifies',
          gives: 'item:gloves:jewel-socket',
          forbids: ['item:gloves:augment-sockets'],
          scope: { actor: 'player', stage: 'equipment', slot: 'Gloves' },
          mapping: 'reviewed',
          priority: 7,
          summary:
            "Cadigan's Epiphany converts the targeted Gloves' socket configuration by destroying all Augment Sockets on that item and creating a Jewel Socket.",
          gaps: [
            'The conversion removes every Augment Socket on the same concrete Gloves item. It provides no Jewel or Jewel effect by itself.',
          ],
          reason:
            'The exact target effect explicitly states both the socket created and the sockets destroyed.',
        });
        emit(clause, {
          family: 'grant',
          effect: 'enables',
          gives: 'jewel:access',
          needs: ['item:gloves:jewel-socket'],
          mapping: 'reviewed',
          scope: { actor: 'player', stage: 'equipment', slot: 'Gloves' },
          summary: 'The transformed Gloves can hold a Jewel. Check the occupant separately.',
          reason: 'The same socket transformation explicitly creates a Jewel Socket.',
        });
      }
    }
  }

  if (entity.kind !== 'affix') return;
  for (const clause of entity.clauses) {
    if (clause.noise || clause.quality) continue;
    if (
      entity.rawId === 'JewelAilmentEffect' &&
      /^\(8-12\)% increased Magnitude of Ailments you inflict$/i.test(clause.text) &&
      exactStat(clause, 'ailment_effect_+%', 8, 12)
    ) {
      emit(clause, {
        family: 'ailment',
        effect: 'modifies',
        gives: 'ailment:magnitude',
        needs: [
          affixCompatibilityFact(entity.rawId),
          rolledAffix(entity.rawId),
          socketedJewel(entity.rawId),
          'jewel:access',
        ],
        scope: {
          actor: 'player',
          owner: 'player',
          target: 'enemy',
          stage: 'ailment magnitude',
          slot: 'jewel',
        },
        mapping: 'structured',
        priority: 5,
        summary:
          'A socketed Jewel with this affix can increase the magnitude of ailments you inflict by 8–12% if the affix is eligible and rolled.',
        gaps: [
          'The source range is 8–12%. No roll is selected here, and ailment magnitude still depends on the infliction calculation.',
        ],
        reason:
          'The complete clause agrees with pinned stat ID ailment_effect_+% and its exact 8–12 range.',
      });
    }
    if (
      entity.rawId === 'JewelAilmentThresholdfromEnergyShield' &&
      /^Add \(8-12\)% of maximum Energy Shield to your Ailment Threshold$/i.test(clause.text) &&
      exactStat(clause, 'add_%_maximum_energy_shield_to_ailment_threshold', 8, 12)
    ) {
      emit(clause, {
        family: 'scaling',
        effect: 'scales',
        gives: 'defence:ailment-threshold',
        needs: [
          affixCompatibilityFact(entity.rawId),
          rolledAffix(entity.rawId),
          socketedJewel(entity.rawId),
          'jewel:access',
          'defence:maximum-energy-shield',
        ],
        scope: { actor: 'player', stage: 'threshold', slot: 'jewel' },
        mapping: 'structured',
        priority: 5,
        summary:
          'A socketed Jewel with this affix adds 8–12% of maximum Energy Shield to Ailment Threshold when eligible and rolled.',
        gaps: [
          'The source range is 8–12%. The actual maximum Energy Shield and selected affix roll are required to calculate a threshold value.',
        ],
        reason:
          'The complete clause agrees with pinned stat ID add_%_maximum_energy_shield_to_ailment_threshold and its exact 8–12 range.',
      });
    }
  }
};

/** Only checked, still-equipped socket occupants participate in a replay.
 * Removing a host, an occupant or the weapon set also removes its evidence. */
export function withSocketEvidence(index: Index, pieces: Entity[], query: Query): Query {
  if (!query.socketHosts?.length) return query;
  const selected = new Set(pieces.map((p) => p.id));
  const facts = new Set(query.facts);
  const values = { ...query.values };
  const seen = new Set<string>();
  let runes = 0,
    idols = 0;
  for (const host of query.socketHosts) {
    if (
      host.set !== query.set ||
      !selected.has(host.host) ||
      query.fixedSlots?.[host.host] !== host.slot ||
      !query.locked?.includes(host.host) ||
      seen.has(host.slot)
    )
      continue;
    const equipment = index.byId.get(host.host);
    if (
      !equipment ||
      (equipment.kind !== 'base' && equipment.kind !== 'unique') ||
      !equipment.allowedSlots?.includes(host.slot) ||
      equipment.selectable === false ||
      !Number.isSafeInteger(host.capacity) ||
      host.capacity < 0 ||
      host.capacity > 6 ||
      host.occupants.length > host.capacity ||
      new Set(host.occupants.map((p) => p.position)).size !== host.occupants.length
    )
      continue;
    const itemClass = equipment.socketClass ?? equipment.slot;
    if (!itemClass) continue;
    seen.add(host.slot);
    if (host.slot === 'gloves' && host.capacity > 0) facts.add('item:gloves:augment-sockets');
    if (host.transformedBy) {
      const source = index.byId.get(host.transformedBy);
      if (
        source?.kind === 'augment' &&
        source.selectable !== false &&
        selected.has(source.id) &&
        query.active?.includes(source.id) &&
        host.slot === 'gloves' &&
        itemClass === 'Gloves' &&
        !host.capacity &&
        !host.occupants.length &&
        index.byEntity.get(source.id)?.some((rule) => rule.gives === 'item:gloves:jewel-socket')
      ) {
        facts.add(socketGate(source.rawId, 'Gloves'));
      }
      continue;
    }
    const used = new Set<number>();
    for (const place of host.occupants) {
      if (
        !Number.isInteger(place.position) ||
        place.position < 0 ||
        place.position >= host.capacity ||
        used.has(place.position) ||
        !selected.has(place.id)
      )
        continue;
      const augment = index.byId.get(place.id);
      if (
        augment?.kind !== 'augment' ||
        augment.selectable === false ||
        !query.active?.includes(place.id)
      )
        continue;
      // The caller's target names only narrow a verified placement. Recheck
      // the normalized host itself before counting this Rune or Idol.
      const targets = place.targets.filter(
        (target) =>
          augmentCategoryMatches(target, itemClass, equipment.sourceTags ?? equipment.tags) &&
          augment.clauses.some(
            (c) => c.definition === 'effect:' + target || c.definition === 'bonded:' + target,
          ),
      );
      if (!targets.length) continue;
      used.add(place.position);
      if (augment.slot === 'Rune') runes++;
      if (augment.slot === 'Idol') idols++;
      for (const target of targets) facts.add(socketGate(augment.rawId, target));
    }
  }
  values[runeSocketCount] = runes;
  values[idolSocketCount] = idols;
  return { ...query, facts: [...facts], values };
}
