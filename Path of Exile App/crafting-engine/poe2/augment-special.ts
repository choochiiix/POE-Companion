import { AUGMENT_RULES } from './augment-rules.ts';
import { matchesSocketTarget, socketEffectProblem, canonicalAugment, canonicalSocketCap } from './augments.ts';
import type { Augment, Item } from './engine.ts';

export type AugmentSpecialKind =
  | 'socket-bound'
  | 'jewel-socket-creation'
  | 'rune-upgrade'
  | 'unique-rune-creation'
  | 'modifier-conversion'
  | 'modifier-pool-expansion'
  | 'crafted-capacity';

export interface AugmentSpecialRule {
  readonly id: string;
  readonly kind: AugmentSpecialKind;
  readonly socketBound: boolean;
  readonly placement: 'ordinary' | 'transform' | 'blocked';
  readonly reason?: string;
  readonly disallowCorruptedOrSanctified?: boolean;
}

export interface AugmentSocketTopology {
  readonly augmentSockets: number;
  readonly jewelSockets: number;
  readonly changedBy: string;
}

export type SpecialAugmentItem = Item;

export interface SpecialSocketTransformationSuccess {
  readonly ok: true;
  readonly item: SpecialAugmentItem;
  readonly secondaryAugments?: readonly Augment[];
  readonly destroyedAugments?: readonly Augment[];
}
export interface SpecialSocketTransformationFailure {
  readonly ok: false;
  readonly reason: string;
}
export type SpecialSocketTransformation =
  | SpecialSocketTransformationSuccess
  | SpecialSocketTransformationFailure
  | undefined;

const ids = {
  cadigan: 'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket',
  aldur: 'Metadata/Items/SoulCores/RuneWarpingOlrothsLegacy',
  masterwork: 'Metadata/Items/SoulCores/RuneUpgrade',
  conversions: [
    'Metadata/Items/SoulCores/RuneConvertChaos',
    'Metadata/Items/SoulCores/RuneConvertCold',
    'Metadata/Items/SoulCores/RuneConvertFire',
    'Metadata/Items/SoulCores/RuneConvertLightning',
  ],
  warpingCapacity: [
    'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod',
    'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix',
  ],
  warpingPools: [
    'Metadata/Items/SoulCores/RuneWarpingBerserkerInfluence',
    'Metadata/Items/SoulCores/RuneWarpingDecayInfluence',
    'Metadata/Items/SoulCores/RuneWarpingDestructionInfluence',
    'Metadata/Items/SoulCores/RuneWarpingMarksmanInfluence',
    'Metadata/Items/SoulCores/RuneWarpingSoulInfluence',
    'Metadata/Items/SoulCores/RuneWarpingTimeInfluence',
  ],
  socketBoundNamed: [
    'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod',
    'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix',
    'Metadata/Items/SoulCores/RuneWarpingBerserkerInfluence',
    'Metadata/Items/SoulCores/RuneWarpingCreateJewelSocket',
    'Metadata/Items/SoulCores/RuneWarpingDecayInfluence',
    'Metadata/Items/SoulCores/RuneWarpingDestructionInfluence',
    'Metadata/Items/SoulCores/RuneWarpingMarksmanInfluence',
    'Metadata/Items/SoulCores/RuneWarpingSoulInfluence',
    'Metadata/Items/SoulCores/RuneWarpingTimeInfluence',
    'Metadata/Items/SoulCores/RuneUpgrade',
    'Metadata/Items/SoulCores/RuneConvertChaos',
    'Metadata/Items/SoulCores/RuneConvertCold',
    'Metadata/Items/SoulCores/RuneConvertFire',
    'Metadata/Items/SoulCores/RuneConvertLightning',
    'Metadata/Items/SoulCores/SoulCoreSpecial29',
    'Metadata/Items/SoulCores/SoulCoreSpecial30',
    'Metadata/Items/SoulCores/SoulCoreSpecial31',
    'Metadata/Items/SoulCores/SoulCoreSpecial32',
    'Metadata/Items/SoulCores/AugmentAnoint',
  ],
} as const;

const specialRules = new Map<string, AugmentSpecialRule>();
function define(id: string, kind: AugmentSpecialKind, placement: AugmentSpecialRule['placement'], reason?: string) {
  specialRules.set(id, Object.freeze({ id, kind, placement, socketBound: false, ...(reason ? { reason } : {}) }));
}

define(ids.cadigan, 'jewel-socket-creation', 'transform');
define(ids.aldur, 'unique-rune-creation', 'transform');
define(ids.masterwork, 'rune-upgrade', 'transform');
for (const id of ids.conversions)
  define(id, 'modifier-conversion', 'ordinary');
for (const id of ids.warpingCapacity) define(id, 'crafted-capacity', 'ordinary');
for (const id of ids.warpingPools)
  define(id, 'modifier-pool-expansion', 'ordinary');

// PoE2DB's Socket-bound Augments page identifies these records as permanent in a socket.
for (const id of ids.socketBoundNamed) {
  const current = specialRules.get(id);
  const rule = current ?? { id, kind: 'socket-bound' as const, placement: 'ordinary' as const, socketBound: true };
  specialRules.set(id, Object.freeze({ ...rule, socketBound: true }));
}
const corruptedOrSanctifiedBlockedIds = [
  'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod',
  'Metadata/Items/SoulCores/RuneWarpingDecayInfluence',
  'Metadata/Items/SoulCores/RuneWarpingMarksmanInfluence',
  'Metadata/Items/SoulCores/RuneWarpingSoulInfluence',
  'Metadata/Items/SoulCores/RuneWarpingAdditionalSuffix',
  'Metadata/Items/SoulCores/RuneWarpingDestructionInfluence',
  'Metadata/Items/SoulCores/RuneWarpingTimeInfluence',
  'Metadata/Items/SoulCores/AugmentAnoint',
  'Metadata/Items/SoulCores/RuneWarpingBerserkerInfluence',
] as const;
for (const id of corruptedOrSanctifiedBlockedIds) {
  const current = specialRules.get(id);
  if (current) specialRules.set(id, Object.freeze({ ...current, disallowCorruptedOrSanctified: true }));
}
// The pin explicitly permits replacement of Astrid's Creativity. Masterwork is consumed.
for (const id of [ids.masterwork, 'Metadata/Items/SoulCores/RuneWarpingAdditionalCraftedMod']) {
  specialRules.set(id, Object.freeze({ ...specialRules.get(id)!, socketBound: false }));
}
// Every pinned output of Aldur's Legacy uses the explicit shared limit in RePoE.
for (const rule of Object.values(AUGMENT_RULES)) {
  if (rule.type === 'Rune' && rule.limit === "1 Aldur's Legacy")
    specialRules.set(rule.id, Object.freeze({ id: rule.id, kind: 'socket-bound', placement: 'ordinary', socketBound: true }));
}

export function getAugmentSpecialRule(id: string): AugmentSpecialRule | undefined {
  return specialRules.get(id);
}

function fail(reason: string): SpecialSocketTransformationFailure {
  return Object.freeze({ ok: false, reason });
}

function canUseSocket(item: Item, id: string, index: number): string | undefined {
  const rule = canonicalAugment(id);
  if (!rule) return 'Unknown augment ID.';
  if (!Number.isSafeInteger(index) || index < 0 || index >= item.sockets.length)
    return 'Choose an existing Augment socket.';
  const effectProblem = socketEffectProblem(item.base, id);
  if (effectProblem) return effectProblem;
  if (item.sockets[index]) return 'This transformation requires its target socket to be empty.';
  if (!rule.targets.some(target => matchesSocketTarget(target.category, item.base)))
    return `This augment does not target ${item.base.itemClass}.`;
  return undefined;
}

function canonicalOutput(id: string, item: Item): Augment | undefined {
  const rule = canonicalAugment(id);
  if (!rule || !rule.targets.some(target => matchesSocketTarget(target.category, item.base)))
    return undefined;
  return Object.freeze({ id: rule.id, name: rule.name,
    effects: Object.freeze([...new Set(rule.targets
      .filter(target => matchesSocketTarget(target.category, item.base))
      .flatMap(target => target.effects))]),
    icon: rule.icon, ...(rule.limit ? { limit: rule.limit } : {}), ...(rule.level ? { level: rule.level } : {}),
    ...(getAugmentSpecialRule(id)?.socketBound ? { socketBound: true } : {}) });
}

const nextTierById = new Map<string, string>();
const byName = new Map(Object.values(AUGMENT_RULES).filter(rule => rule.type === 'Rune').map(rule => [rule.name, rule]));
for (const rule of byName.values()) {
  // Raw RuneUpgrade admits any tiered Rune. Match only the released adjacent tiers
  // of the same named family. The Tempered family has no released Perfect variant.
  const family = rule.name.replace(/^(Lesser|Greater|Perfect) /, '');
  const nextName = rule.name === 'Lesser ' + family ? family :
    rule.name === family && byName.has('Lesser ' + family) ? 'Greater ' + family :
    rule.name === 'Greater ' + family && byName.has(family) ? 'Perfect ' + family : '';
  const next = byName.get(nextName);
  if (next) nextTierById.set(rule.id, next.id);
}

function tierUpgrade(item: Item, index: number): SpecialSocketTransformation {
  if (!Number.isSafeInteger(index) || index < 0 || index >= item.sockets.length)
    return fail('Choose an existing Augment socket.');
  if (canonicalSocketCap(item) === 0) return fail('This item class cannot take Augment sockets.');
  if (index >= canonicalSocketCap(item)) return fail('This socket exceeds the item class socket limit.');
  const current = item.sockets[index];
  if (!current) return fail('Masterwork Rune must be applied to a socket that already contains a tiered Rune.');
  if (current.socketBound) return fail('Masterwork Rune cannot replace a socket-bound Augment.');
  const nextId = nextTierById.get(current.id);
  if (!nextId) return fail('This socketed Rune has no verified next tier in the pinned augment catalog.');
  const upgraded = canonicalOutput(nextId, item);
  if (!upgraded) return fail('The upgraded Rune is not compatible with this item class.');
  const sockets = [...item.sockets];
  sockets[index] = upgraded;
  return Object.freeze({ ok: true, item: Object.freeze({ ...item, sockets: Object.freeze(sockets) }) });
}

const legacyByUniqueId = new Map<string, string>([
  ["Adonia's Ego", 'Metadata/Items/SoulCores/RuneOlrothsLegacyAdoniasEgo'],
  ['Aegis Aurora', 'Metadata/Items/SoulCores/RuneOlrothsLegacyAegisAurora'],
  ['Alkem Eira', 'Metadata/Items/SoulCores/RuneOlrothsLegacyAlkemEira'],
  ['Amor Mandragora', 'Metadata/Items/SoulCores/RuneOlrothsLegacyAmorMandragora'],
  ['Ashrend', 'Metadata/Items/SoulCores/RuneOlrothsLegacyAshrend'],
  ['Blackbraid', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBlackbraid'],
  ['Bluetongue', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBluetongue'],
  ['Brain Rattler', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBrainRattler'],
  ['Bramblejack', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBramblejack'],
  ['Briarpatch', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBriarpatch'],
  ['Briskwrap', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBriskwrap'],
  ['Bristleboar', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBristleboar'],
  ["Brynhand's Mark", 'Metadata/Items/SoulCores/RuneOlrothsLegacyBrynhandsMark'],
  ['Bushwhack', 'Metadata/Items/SoulCores/RuneOlrothsLegacyBushwhack'],
  ['Candlemaker', 'Metadata/Items/SoulCores/RuneOlrothsLegacyCandlemaker'],
  ["Chernobog's Pillar", 'Metadata/Items/SoulCores/RuneOlrothsLegacyChernobogsPillar'],
  ['Crown of Thorns', 'Metadata/Items/SoulCores/RuneOlrothsLegacyCrownofThorns'],
  ['Cursecarver', 'Metadata/Items/SoulCores/RuneOlrothsLegacyCursecarver'],
  ['Deathblow', 'Metadata/Items/SoulCores/RuneOlrothsLegacyDeathblow'],
  ['Deidbell', 'Metadata/Items/SoulCores/RuneOlrothsLegacyDeidbell'],
  ['Dionadair', 'Metadata/Items/SoulCores/RuneOlrothsLegacyDionadair'],
  ['Duality', 'Metadata/Items/SoulCores/RuneOlrothsLegacyDuality'],
  ['Dunkelhalt', 'Metadata/Items/SoulCores/RuneOlrothsLegacyDunkelhalt'],
  ['Dusk Vigil', 'Metadata/Items/SoulCores/RuneOlrothsLegacyDuskVigil'],
  ["Edyrn's Tusks", 'Metadata/Items/SoulCores/RuneOlrothsLegacyEdyrnsTusks'],
  ['Elevore', 'Metadata/Items/SoulCores/RuneOlrothsLegacyElevore'],
  ["Erian's Cobble", 'Metadata/Items/SoulCores/RuneOlrothsLegacyEriansCobble'],
  ["Ervig's Cane", 'Metadata/Items/SoulCores/RuneOlrothsLegacyErvigsCane'],
  ['Eyes of the Runefather', 'Metadata/Items/SoulCores/RuneOlrothsLegacyEyesOfTheRunefather'],
  ['Ezomyte Peak', 'Metadata/Items/SoulCores/RuneOlrothsLegacyEzomytePeak'],
  ['Facebreaker', 'Metadata/Items/SoulCores/RuneOlrothsLegacyFacebreaker'],
  ['Foxshade', 'Metadata/Items/SoulCores/RuneOlrothsLegacyFoxshade'],
  ['Gatecrasher', 'Metadata/Items/SoulCores/RuneOlrothsLegacyGatecrasher'],
  ['Greentusk', 'Metadata/Items/SoulCores/RuneOlrothsLegacyGreentusk'],
  ['Greymake', 'Metadata/Items/SoulCores/RuneOlrothsLegacyGreymake'],
  ['Hoghunt', 'Metadata/Items/SoulCores/RuneOlrothsLegacyHoghunt'],
  ['Horns of Bynden', 'Metadata/Items/SoulCores/RuneOlrothsLegacyHornsofBynden'],
  ["Hrimnor's Hymn", 'Metadata/Items/SoulCores/RuneOlrothsLegacyHrimnorsHymn'],
  ['Ironbound', 'Metadata/Items/SoulCores/RuneOlrothsLegacyIronbound'],
  ['Keeper of the Arc', 'Metadata/Items/SoulCores/RuneOlrothsLegacyKeeperoftheArc'],
  ['Kingsguard', 'Metadata/Items/SoulCores/RuneOlrothsLegacyKingsguard'],
  ['Legionstride', 'Metadata/Items/SoulCores/RuneOlrothsLegacyLegionstride'],
  ['Lifesprig', 'Metadata/Items/SoulCores/RuneOlrothsLegacyLifesprig'],
  ['Mjölner', 'Metadata/Items/SoulCores/RuneOlrothsLegacyMjölner'],
  ['Northpaw', 'Metadata/Items/SoulCores/RuneOlrothsLegacyNorthpaw'],
  ['Oaksworn', 'Metadata/Items/SoulCores/RuneOlrothsLegacyOaksworn'],
  ["Obern's Bastion", 'Metadata/Items/SoulCores/RuneOlrothsLegacyObernsBastion'],
  ['Olrovasara', 'Metadata/Items/SoulCores/RuneOlrothsLegacyOlrovasara'],
  ['Quill Rain', 'Metadata/Items/SoulCores/RuneOlrothsLegacyQuillRain'],
  ['Redbeak', 'Metadata/Items/SoulCores/RuneOlrothsLegacyRedbeak'],
  ['Rondel de Ezo', 'Metadata/Items/SoulCores/RuneOlrothsLegacyRondeldeEzo'],
  ["Runeseeker's Call", 'Metadata/Items/SoulCores/RuneOlrothsLegacyRuneseekersCall'],
  ["Serle's Grit", 'Metadata/Items/SoulCores/RuneOlrothsLegacySerlesGrit'],
  ["Seske's Spoon", 'Metadata/Items/SoulCores/RuneOlrothsLegacySeskesSpoon'],
  ['Shiversting', 'Metadata/Items/SoulCores/RuneOlrothsLegacyShiversting'],
  ['Spiteful Floret', 'Metadata/Items/SoulCores/RuneOlrothsLegacySpitefulFloret'],
  ["Starkonja's Head", 'Metadata/Items/SoulCores/RuneOlrothsLegacyStarkonjasHead'],
  ['Svalinn', 'Metadata/Items/SoulCores/RuneOlrothsLegacySvalinn'],
  ['The Blood Thorn', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheBloodThorn'],
  ['The Fallen Formation', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheFallenFormation'],
  ['The Knight-errant', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheKnight-errant'],
  ['The Sentry', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheSentry'],
  ['The Smiling Knight', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheSmilingKnight'],
  ['The Unleashed', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheUnleashed'],
  ['The Vile Knight', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTheVileKnight'],
  ['Trampletoe', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTrampletoe'],
  ['Trenchtimbre', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTrenchtimbre'],
  ['Twisted Empyrean', 'Metadata/Items/SoulCores/RuneOlrothsLegacyTwistedEmpyrean'],
  ["Tyranny's Grip", 'Metadata/Items/SoulCores/RuneOlrothsLegacyTyrannysGrip'],
  ['Wanderlust', 'Metadata/Items/SoulCores/RuneOlrothsLegacyWanderlust'],
  ['Wings of Caelyn', 'Metadata/Items/SoulCores/RuneOlrothsLegacyWingsofCaelyn'],
  ["Winter's Bite", 'Metadata/Items/SoulCores/RuneOlrothsLegacyWintersBite'],
  ['Wulfsbane', 'Metadata/Items/SoulCores/RuneOlrothsLegacyWulfsbane'],
]);

export function aldurLegacyRuneId(uniqueId: string): string | undefined {
  return legacyByUniqueId.get(uniqueId);
}

function aldurLegacy(item: Item, index: number, name?: string): SpecialSocketTransformation {
  if (item.rarity !== 'unique') return fail("Aldur's Legacy requires a Unique item.");
  if (item.special?.corrupted) return fail("Aldur's Legacy requires a non-corrupted Unique.");
  const uniqueId = item.special?.uniqueId;
  if (!uniqueId) return fail('The item model has no unique identity, so the derived Rune cannot be selected safely.');
  const outputId = legacyByUniqueId.get(name ?? uniqueId);
  if (!outputId) return fail('No pinned Aldur legacy Rune identity is verified for this Unique item.');
  const output = canonicalOutput(outputId, item);
  if (!output) return fail('The derived legacy Rune does not target this item class.');
  const sockets = [...item.sockets];
  const destroyedAugments = sockets.flatMap((socket, socketIndex) => socket && socketIndex !== index ? [socket] : []);
  sockets.fill(null);
  const destroyed = Object.freeze({ ...item, sockets: Object.freeze(sockets), special: Object.freeze({
    ...item.special, destroyed: true,
  }) });
  return Object.freeze({ ok: true, item: destroyed, secondaryAugments: Object.freeze([output]),
    ...(destroyedAugments.length ? { destroyedAugments: Object.freeze(destroyedAugments) } : {}) });
}

/** Resolve transformations whose output is deterministic in the pinned augment records. */
export function specialSocketTransformation(
  item: Item,
  rawId: string,
  index: number,
  uniqueName?: string,
): SpecialSocketTransformation {
  const special = getAugmentSpecialRule(rawId);
  if (!special) return undefined;
  if (special.disallowCorruptedOrSanctified && (item.special?.corrupted || item.special?.sanctified))
    return fail('This Augment cannot be socketed into a Corrupted or Sanctified item.');
  if (special.placement === 'ordinary') return undefined;
  if (special.placement === 'blocked') return fail(special.reason ?? 'This special Augment mechanic is unsupported.');
  if (special.kind === 'rune-upgrade') return tierUpgrade(item, index);
  const problem = canUseSocket(item, rawId, index);
  if (problem) return fail(problem);
  if (special.kind === 'unique-rune-creation') return aldurLegacy(item, index, uniqueName);
  if (special.kind === 'jewel-socket-creation') {
    const otherSocketBound = item.sockets.some((socket, socketIndex) => socketIndex !== index && socket?.socketBound);
    if (otherSocketBound)
      return fail('Cadigan’s Epiphany cannot destroy an existing socket-bound Augment safely.');
    const destroyedAugments = item.sockets.flatMap((socket, socketIndex) => socket && socketIndex !== index ? [socket] : []);
    const sockets = Object.freeze([]) as readonly (Augment | null)[];
    const output: SpecialAugmentItem = Object.freeze({ ...item, sockets,
      socketTopology: Object.freeze({ augmentSockets: 0, jewelSockets: 1, changedBy: rawId }) });
    return Object.freeze({ ok: true, item: output,
      ...(destroyedAugments.length ? { destroyedAugments: Object.freeze(destroyedAugments) } : {}) });
  }
  return fail('No deterministic transformation is defined for this special Augment.');
}

export const augmentSpecialIdentityCounts = Object.freeze({
  rules: specialRules.size,
  aldurDerivedRunes: legacyByUniqueId.size,
  tierTransitions: nextTierById.size,
});
