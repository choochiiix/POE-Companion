import { calculatePoe2Requirements, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';
import { evaluatePoe2 } from '../../../../calculation-engine/poe2/provider.ts';
import { poe2DefenceItemClasses } from '../../../../calculation-engine/poe2/model.ts';
import type {
  Poe2CharacterInput,
  Poe2CalculationInput,
  Poe2CalculationResult,
  Poe2CampaignRewardState,
  Poe2DamageRange,
  Poe2DamageType,
  Poe2ItemRequirementInput,
  Poe2Modifier,
  Poe2ModifierSource,
  Poe2Pool,
  Poe2RequirementResult,
  Poe2ReservationGroupInput,
  Poe2Stat,
  Poe2IssueDomain,
  Poe2UnsupportedIssue,
} from '../../../../calculation-engine/poe2/index.ts';
import { contextualItemStat, globalItemStat, itemStatDeferredFamily } from '../../../../calculation-engine/poe2/item-stat-mapping.ts';
import { equippedDefenceIncrease } from '../../../../calculation-engine/poe2/equipped-defence-mapping.ts';
import { mapScopedStatLine } from '../../../../calculation-engine/poe2/scoped-stat-lines.ts';
import { isScopedCriticalTravelLine, mapScopedCriticalTravel } from '../../../../calculation-engine/poe2/scoped-critical-travel.ts';
import { conditionalDefenceDomains, conditionalOffenceDomains, deferredPassiveFamily, mapOrdinaryPassiveStatLine, routingPassiveDomains } from '../../../../calculation-engine/poe2/passive-stat-lines.ts';
import { deferredTreeMechanicDomains } from '../../../../calculation-engine/poe2/deferred-tree-mechanics.ts';
import { deferredTriggerDomains } from '../../../../calculation-engine/poe2/deferred-trigger-mechanics.ts';
import { deferredActorMechanicDomains } from '../../../../calculation-engine/poe2/deferred-actor-mechanics.ts';
import { deferredExtraDomains } from '../../../../calculation-engine/poe2/deferred-extra-mechanics.ts';
import { deferredExtraTreeMechanicDomains, mapExtraScopedStatLine } from '../../../../calculation-engine/poe2/scoped-extra-mechanics.ts';
import { mapProjectileSpeedSource } from '../../../../calculation-engine/poe2/bow-projectile-speed.ts';
import { mapShieldBlockDamage, mapBlockChanceSource, resolveLocalShieldBlock } from '../../../../calculation-engine/poe2/shield-block-scaling.ts';
import { mapKeystoneOverrides } from '../../../../calculation-engine/poe2/keystone-overrides.ts';
import { isSmallPassiveForEffect, parseSmallPassiveSkillEffect, resolveSmallPassiveSkillEffect, scaleSmallPassiveModifier } from '../../../../calculation-engine/poe2/small-passive-effect.ts';
import { mapNormalBodyArmourBonus } from '../../../../calculation-engine/poe2/normal-body-armour-bonuses.ts';
import { mapSlotDefenceModifiers } from '../../../../calculation-engine/poe2/slot-defence-multipliers.ts';
import { mapBodyArmourApplication } from '../../../../calculation-engine/poe2/body-armour-application.ts';
import { mapCombinedDefenceReduction } from '../../../../calculation-engine/poe2/combined-defence-reduction.ts';
import { mapWildsurgeIncantation } from '../../../../calculation-engine/poe2/wildsurge-incantation.ts';
import { deferredSourceMechanicDomains } from '../../../../calculation-engine/poe2/deferred-source-mechanics.ts';
import { isPassiveVariantInstruction } from '../../../../calculation-engine/poe2/passive-variant-instructions.ts';
import { deferredResourceMechanic } from '../../../../calculation-engine/poe2/deferred-resource-mechanics.ts';
import { parsePassiveGemLevelLine, resolvePassiveGemLevels } from '../../../../calculation-engine/poe2/passive-gem-levels.ts';
import { countSocketedSupports, mapSocketedSupportResistance } from '../../../../calculation-engine/poe2/socketed-support-resistances.ts';
import { countNonIdolEquipmentAugments, mapNonIdolAugmentResistance } from '../../../../calculation-engine/poe2/equipment-augment-count.ts';
import { attributeAlternativeModifiers, hasTravellersWisdom, isTravellersWisdomDescription } from '../../../../calculation-engine/poe2/attribute-alternatives.ts';
import { mapRuneforgingWard } from '../../../../calculation-engine/poe2/runeforging-scaling.ts';
import { isPoe2ReservationInWeaponSet, resolvePoe2SpiritSupportLines } from '../../../../calculation-engine/poe2/spirit-reservation.ts';
import { skillMechanicProfile } from './active-mechanic-profile.ts';
import { activeSpellDamage } from './active-spell-damage.ts';
import { resolveShieldPhysicalDamage, shieldDamageRule } from './shield-attack-profile.ts';
import { combineAttackSpeedFactors, selectedSupplementaryAttackSpeed } from './selected-attack-speed.ts';
import { defaultProjectileAttack, isDefaultMeleeStrike, isSingleMeleeStrike, resolveAttackTiming, selectedIntrinsicPhysicalConversion } from './attack-profile.ts';
import { additiveSpellCastTimeSeconds } from './spell-delivery-profile.ts';
export { skillMechanicProfile } from './active-mechanic-profile.ts';
import { mapAddedDamageStats } from '../../../../calculation-engine/poe2/added-damage-mapping.ts';
import { isNonHitSupportEffect, resolveSupportDamageEffect } from './support-damage-effects.ts';
import { resolveSupportEffect } from './support-effects.ts';
import { resolveConditionalSupportedGemLevelBonus, resolveQualityHitEffect, resolveQualityReservationEfficiency, resolveSupportedGemQualityBonus } from './support-quality-effects.ts';
export { globalItemStat } from '../../../../calculation-engine/poe2/item-stat-mapping.ts';
import { resolvePoe2Item } from '../../../../calculation-engine/poe2/equipment.ts';
import { resolvePoe2EquipmentGrant } from '../../../../calculation-engine/poe2/gem-requirements.ts';
import { poe2DamageTypes } from '../../../../calculation-engine/poe2/model.ts';
import { validatePoe2CampaignRewardState } from '../../../../calculation-engine/poe2/campaign.ts';
import {
  equipmentPatch,
  normalizeCharacterIdentity,
  type Poe2CharacterClass,
  type Poe2EquipmentSlot,
  type Poe2ItemRecord,
} from './character-model.ts';
import { supportCompatibility } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';
import { weaponSetsFor } from './weaponSets.ts';
import type { Build } from './platform.ts';

type JsonRecord = Record<string, unknown>;

export interface Poe2CalculationData {
  readonly tree?: unknown;
  readonly skills?: unknown;
  readonly items?: unknown;
  readonly characters?: unknown;
  readonly augments?: unknown;
  readonly snapshotId?: string;
  readonly patch?: string;
}

export interface Poe2CalculationBuild extends JsonRecord {
  className?: string;
  ascendancy?: string;
  level?: number;
  equipment?: Record<string, unknown>;
  weaponSets?: Record<string, unknown>;
  weaponSet?: number;
  baseStats?: Record<string, unknown>;
  stats?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  tree?: Record<string, unknown>;
  poe2Skills?: unknown[];
  calculation?: Record<string, unknown>;
}

const poolAliases: Readonly<Record<string, Poe2Pool>> = {
  life: 'life', maxLife: 'life', maximumLife: 'life', maximum_life: 'life',
  mana: 'mana', maxMana: 'mana', maximumMana: 'mana', maximum_mana: 'mana',
  spirit: 'spirit', energyShield: 'energyShield', energy_shield: 'energyShield',
  armour: 'armour', armor: 'armour', evasion: 'evasion', ward: 'ward',
};

const statAliases: Readonly<Record<string, Poe2Stat>> = {
  ...poolAliases,
  strength: 'strength', dexterity: 'dexterity', intelligence: 'intelligence',
  damage: 'damage', attackDamage: 'attackDamage', spellDamage: 'spellDamage',
  elementalDamage: 'elementalDamage', attackSpeed: 'attackSpeed', castSpeed: 'castSpeed',
  actionSpeed: 'actionSpeed', critChance: 'critChance', criticalStrikeChance: 'critChance',
  critMultiplier: 'critMultiplier', accuracy: 'accuracy',
  physicalDamage: 'physicalDamage', fireDamage: 'fireDamage', coldDamage: 'coldDamage',
  lightningDamage: 'lightningDamage', chaosDamage: 'chaosDamage',
  fireResistance: 'fireResistance', coldResistance: 'coldResistance',
  lightningResistance: 'lightningResistance', chaosResistance: 'chaosResistance',
  fireMaximumResistance: 'fireMaximumResistance', coldMaximumResistance: 'coldMaximumResistance',
  lightningMaximumResistance: 'lightningMaximumResistance', chaosMaximumResistance: 'chaosMaximumResistance',
  fireMaxResistance: 'fireMaximumResistance', coldMaxResistance: 'coldMaximumResistance',
  lightningMaxResistance: 'lightningMaximumResistance', chaosMaxResistance: 'chaosMaximumResistance',
};

function record(value: unknown): JsonRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : undefined;
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function numberFrom(source: JsonRecord | undefined, keys: readonly string[]): number | undefined {
  if (!source) return undefined;
  for (const key of keys) {
    const value = finite(source[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function asRows(value: unknown): JsonRecord[] {
  if (Array.isArray(value)) return value.map(record).filter((row): row is JsonRecord => Boolean(row));
  const source = record(value);
  if (!source) return [];
  return Object.entries(source).map(([key, row]) => ({ id: key, ...(record(row) ?? {}) }));
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length ? value : undefined;
}

function normalizeStat(value: unknown): Poe2Stat | undefined {
  if (typeof value !== 'string') return undefined;
  return statAliases[value] ?? statAliases[value.replaceAll('_', '')] ?? statAliases[value.replaceAll('_', '')[0]?.toLowerCase() + value.replaceAll('_', '').slice(1)];
}

function makeModifier(id: string, stat: Poe2Stat, kind: 'BASE' | 'INC' | 'MORE', value: number): Poe2Modifier {
  return { id, stat, kind, value };
}

function plainStatText(text: string): string {
  return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key);
}

/** Translate only simple, unambiguous source lines; everything else is reported. */
export function parsePoe2StatLine(text: string, id: string): Poe2Modifier[] {
  const line = plainStatText(text.trim())
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const value = '([+-]?\\d+(?:\\.\\d+)?)';
  const attackRange = line.match(/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Fire|Cold|Lightning|Chaos) Damage to (Attacks)$/i);
  if (attackRange && Number(attackRange[2]) >= Number(attackRange[1])) {
    return [{ ...makeModifier(id, `${attackRange[3]!.toLowerCase()}Damage` as Poe2Stat, 'BASE', 0),
      scope: 'global', skillKind: attackRange[4]!.toLowerCase() === 'attacks' ? 'attack' : 'spell',
      damageRange: { min: Number(attackRange[1]), max: Number(attackRange[2]) } }];
  }
  const scopedIncrease = line.match(new RegExp(`^${value}%\\s+(increased|reduced|more|less) (Elemental Damage with Attacks|Critical (?:Hit|Strike) Chance for (?:Spells|Attacks)|Critical Spell Damage Bonus|Critical Damage Bonus for Attack Damage)$`, 'i'));
  if (scopedIncrease) {
    const label = scopedIncrease[3]!.toLowerCase();
    const stat = label.startsWith('elemental') ? 'elementalDamage' : label.includes('chance') ? 'critChance' : 'critMultiplier';
    const direction = scopedIncrease[2]!.toLowerCase();
    return [{ ...makeModifier(id, stat, direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      (direction === 'less' || direction === 'reduced' ? -1 : 1) * Math.abs(Number(scopedIncrease[1]))),
      scope: 'global', skillKind: /attacks|attack damage/.test(label) ? 'attack' : 'spell' }];
  }
  const allAttributes = line.match(new RegExp(`^${value}\\s+to\\s+all Attributes$`, 'i'));
  if (allAttributes) return (['strength', 'dexterity', 'intelligence'] as const)
    .map(stat => makeModifier(`${id}:${stat}`, stat, 'BASE', Number(allAttributes[1])));
  const pairedAttributes = line.match(new RegExp(`^${value}\\s+to\\s+(Strength|Dexterity|Intelligence) and (Strength|Dexterity|Intelligence)$`, 'i'));
  if (pairedAttributes && pairedAttributes[2]!.toLowerCase() !== pairedAttributes[3]!.toLowerCase()) {
    return [pairedAttributes[2]!, pairedAttributes[3]!].map(attribute => {
      const stat = attribute.toLowerCase() as 'strength' | 'dexterity' | 'intelligence';
      return makeModifier(`${id}:${stat}`, stat, 'BASE', Number(pairedAttributes[1]));
    });
  }
  // Source translations also use one roll for multiple maximum resources.
  // Require the complete line so recovery, cost and conditional effects stay unresolved.
  const pairedPools = line.match(new RegExp(`^${value}\\s+to\\s+maximum (Life|Mana|Energy Shield) and (Life|Mana|Energy Shield)$`, 'i'));
  if (pairedPools && pairedPools[2]!.toLowerCase() !== pairedPools[3]!.toLowerCase()) {
    return [pairedPools[2]!, pairedPools[3]!].map(label => {
      const stat = label.toLowerCase() === 'energy shield' ? 'energyShield' : label.toLowerCase() as 'life' | 'mana';
      return makeModifier(`${id}:${stat}`, stat, 'BASE', Number(pairedPools[1]));
    });
  }
  const flat = line.match(new RegExp(`^${value}\\s+(?:to\\s+)?(Maximum )?(Life|Mana|Spirit|Energy Shield|Armour|Armor|Evasion(?: Rating)?|Ward|Strength|Dexterity|Intelligence|Accuracy Rating)$`, 'i'));
  if (flat) {
    const key = flat[3]!.toLowerCase().replaceAll(' ', '');
    const stat = normalizeStat(key === 'energyshield' ? 'energyShield' : key === 'accuracyrating' ? 'accuracy' : key === 'evasionrating' ? 'evasion' : key);
    return stat ? [makeModifier(id, stat, 'BASE', Number(flat[1]))] : [];
  }

  const allElements = line.match(/^([+-]?\d+)% to all (maximum )?elemental resistances$/i);
  if (allElements) {
    return ['fire', 'cold', 'lightning'].map(element => {
      const stat = normalizeStat(element + (allElements[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(id + ':' + element, stat, 'BASE', Number(allElements[1]));
    });
  }
  const allResistances = line.match(/^([+-]?\d+)% to all (maximum )?resistances$/i);
  if (allResistances) {
    return ['fire', 'cold', 'lightning', 'chaos'].map(element => {
      const stat = normalizeStat(element + (allResistances[2] ? 'Maximum' : '') + 'Resistance')!;
      return makeModifier(`${id}:${element}`, stat, 'BASE', Number(allResistances[1]));
    });
  }

  const resistance = line.match(new RegExp(`^${value}%?\\s+to\\s+(?:Maximum )?(Fire|Cold|Lightning|Chaos) Resistance$`, 'i'));
  if (resistance) {
    const element = resistance[2]!.toLowerCase();
    const isMaximum = /maximum/i.test(line);
    const stat = normalizeStat(`${element}${isMaximum ? 'Maximum' : ''}Resistance`);
    return stat ? [makeModifier(id, stat, 'BASE', Number(resistance[1]))] : [];
  }

  const increase = line.match(new RegExp(`^${value}%\\s+(increased|reduced|more|less)\\s+(.+)$`, 'i'));
  if (!increase) return [];
  const direction = increase[2]!.toLowerCase();
  const kind = direction === 'more' || direction === 'less' ? 'MORE' : 'INC';
  const amount = Number(increase[1]);
  const modifierValue = direction === 'less' || direction === 'reduced' ? -Math.abs(amount) : amount;
  const description = increase[3]!.toLowerCase().replace(/^maximum /, '').replace(/\s+$/, '');
  if (description === 'global physical damage') return [{ ...makeModifier(id, 'physicalDamage', kind, modifierValue), scope: 'global' }];
  // Match the complete clause so conditional damage and recovery never inflate global totals.
  const simple: Record<string, Poe2Stat[]> = {
    life: ['life'], mana: ['mana'], spirit: ['spirit'], 'energy shield': ['energyShield'],
    armour: ['armour'], armor: ['armour'], evasion: ['evasion'], 'evasion rating': ['evasion'],
    'armour and evasion rating': ['armour', 'evasion'], 'armour and energy shield': ['armour', 'energyShield'],
    'armour and evasion': ['armour', 'evasion'],
    'armour, evasion and energy shield': ['armour', 'evasion', 'energyShield'],
    'life, mana and energy shield': ['life', 'mana', 'energyShield'],
    'life and mana': ['life', 'mana'], 'life and energy shield': ['life', 'energyShield'],
    'mana and energy shield': ['mana', 'energyShield'],
    'evasion rating and energy shield': ['evasion', 'energyShield'],
    'evasion and energy shield': ['evasion', 'energyShield'], ward: ['ward'],
    'attack speed': ['attackSpeed'], 'cast speed': ['castSpeed'], 'action speed': ['actionSpeed'],
    'attack and cast speed': ['attackSpeed', 'castSpeed'], 'critical hit chance': ['critChance'],
    // PoB's Speed stat contributes to both player attack and cast rates.
    'skill speed': ['attackSpeed', 'castSpeed'],
    'critical strike chance': ['critChance'], 'critical damage bonus': ['critMultiplier'], 'accuracy rating': ['accuracy'],
    damage: ['damage'], 'attack damage': ['attackDamage'], 'spell damage': ['spellDamage'],
    'elemental damage': ['elementalDamage'], 'physical damage': ['physicalDamage'],
    // Support normalization checks delivery before applying this stat.
    'melee physical damage': ['physicalDamage'],
    'fire damage': ['fireDamage'], 'cold damage': ['coldDamage'],
    'lightning damage': ['lightningDamage'], 'chaos damage': ['chaosDamage'],
    strength: ['strength'], dexterity: ['dexterity'], intelligence: ['intelligence'],
    attributes: ['strength', 'dexterity', 'intelligence'],
  };
  const candidates = Object.hasOwn(simple, description) ? simple[description]! : [];
  return candidates.map((stat, index) => makeModifier(`${id}:${index}`, stat, kind, modifierValue));
}

function issueDomainForStat(stat: Poe2Stat): Poe2IssueDomain | undefined {
  if (stat === 'physicalDamageReduction') return 'mitigation';
  if (['strength', 'dexterity', 'intelligence', 'life', 'mana', 'spirit', 'armour', 'evasion',
    'energyShield', 'ward', 'accuracy'].includes(stat)) return stat as Poe2IssueDomain;
  if (/^(fire|cold|lightning|chaos)(?:Maximum)?Resistance$/.test(stat))
    return stat.replace('MaximumResistance', 'Resistance') as Poe2IssueDomain;
  if (stat === 'reservationEfficiency') return 'reservation';
  if (/Damage$|^damage$|Speed$|^critChance$|^critMultiplier$/.test(stat)) return 'offence';
  return undefined;
}

function normalizedModifiers(value: unknown, sourceId: string, unsupported: string[], issues?: Poe2UnsupportedIssue[]): Poe2Modifier[] {
  if (!Array.isArray(value)) return [];
  const modifiers: Poe2Modifier[] = [];
  for (const [index, rowValue] of value.entries()) {
    const row = record(rowValue);
    const stat = normalizeStat(row?.stat);
    const kind = row?.kind;
    const amount = finite(row?.value);
    const id = stringValue(row?.id) ?? `${sourceId}:${index}`;
    if (!row || !stat || !['BASE', 'INC', 'MORE'].includes(String(kind)) || amount === undefined) {
      const domain = stat && issueDomainForStat(stat);
      if (domain && issues) {
        issues.push({ effect: `Unresolved normalized modifier at ${sourceId} #${index + 1}`, domains: [domain] });
        continue;
      }
      if (!stringValue(row?.text) && !stringValue(row?.description)) {
        unsupported.push(`Unresolved normalized modifier at ${sourceId} #${index + 1}`);
      }
      continue;
    }
    const modifier: Poe2Modifier = {
      id,
      stat,
      kind: kind as Poe2Modifier['kind'],
      value: amount,
      ...(row.resistanceGroup === 'elemental' || row.resistanceGroup === 'all'
        ? { resistanceGroup: row.resistanceGroup } : {}),
      ...(typeof row.weaponSet === 'number' ? { weaponSet: row.weaponSet } : {}),
      ...(typeof row.skillId === 'string' ? { skillId: row.skillId } : {}),
      ...(row.scope === 'global' || row.local === false ? { scope: 'global' as const } : row.scope === 'local' || row.local === true ? { scope: 'local' as const } : {}),
      ...(Array.isArray(row.conditions) ? { conditions: row.conditions.filter((item): item is string => typeof item === 'string') } : {}),
      ...(Array.isArray(row.notConditions) ? { notConditions: row.notConditions.filter((item): item is string => typeof item === 'string') } : {}),
    };
    modifiers.push(modifier);
  }
  return modifiers;
}

function lines(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) return [];
  return value.flatMap(entry => {
    if (typeof entry === 'string') return [entry];
    const row = record(entry);
    return [row?.text, row?.description, row?.line].filter((text): text is string => typeof text === 'string');
  });
}

const weaponPhysicalRangePattern = /^Adds?\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+Physical Damage$/i;

type SelectedSkillContext = { id: string; kind?: 'attack' | 'spell'; bow: boolean; herald?: boolean; skillTypes?: readonly string[]; triggeredSpell?: boolean; channel?: boolean; melee?: boolean; projectile?: boolean; spellArea?: boolean; enemyDistanceMeters?: number; weaponHands?: 1 | 2;
  weaponClass?: string; meleeWeapon?: boolean; martialWeapon?: boolean; attackArea?: boolean; holdingShield?: boolean; dualWielding?: boolean };

function contextualItemApplies(id: string, context: SelectedSkillContext | undefined): boolean | undefined {
  const mapping = contextualItemStat(id);
  if (!mapping || !context?.kind) return undefined;
  if (mapping.skillKind && mapping.skillKind !== context.kind) return false;
  const scope = mapping.scope;
  if ('skillTag' in scope) return scope.skillTag === 'bow' ? context.bow
    : scope.skillTag === 'herald' ? context.herald : context.triggeredSpell;
  if ('delivery' in scope) return scope.delivery === 'melee' ? context.melee : context.projectile;
  if (context.kind === 'spell') return false;
  if (!context.weaponClass) return undefined;
  const weapon = context.weaponClass.toLowerCase().replace(/s$/, '');
  return weapon === scope.weapon || (scope.weapon === 'quarterstaff' && weapon === 'warstaff');
}

export function addLineModifiers(
  target: Poe2Modifier[],
  unsupported: string[],
  value: unknown,
  sourceId: string,
  skillContext?: SelectedSkillContext,
  issues?: Poe2UnsupportedIssue[],
  movementState?: 'moving' | 'stationary',
  normalBodyArmour?: boolean | null,
  usingQuarterstaff?: boolean,
): void {
  // Tree descriptions can contain several independent effects in one source
  // string. Keep each clause visible even when a sibling is understood.
  // The pinned descriptions also wrap sentences before lowercase continuations.
  // Preserve line breaks that introduce independent clauses.
  const values = lines(value).map(text => text.replace(/\r?\n[ \t]*(?=[a-z])/g, ' ')).flatMap(text =>
    deferredSourceMechanicDomains(text) || isScopedCriticalTravelLine(text) || mapOrdinaryPassiveStatLine(text, 'compound-check') !== undefined || deferredResourceMechanic(text) ||
      mapWildsurgeIncantation(text, 'compound-check', undefined)
      ? [text] : text.split(/\r?\n/)).filter(text => text.trim());
  for (const [index, text] of values.entries()) {
    const runeforging = mapRuneforgingWard(text, `${sourceId}:line:${index}`);
    if (runeforging) { target.push(...runeforging); continue; }
    const wildsurge = mapWildsurgeIncantation(text, `${sourceId}:line:${index}`, skillContext ? {
      skillId: skillContext.id, ...(skillContext.kind ? { kind: skillContext.kind } : {}),
      ...(skillContext.skillTypes ? { skillTypes: skillContext.skillTypes } : {}),
    } : undefined);
    if (wildsurge) {
      target.push(...wildsurge.modifiers);
      if (issues) issues.push(...wildsurge.issues);
      else unsupported.push(...wildsurge.issues.map(issue => issue.effect));
      continue;
    }
    const block = mapBlockChanceSource(text, `${sourceId}:line:${index}`);
    if (block) { target.push(...block); continue; }
    // This effect scales ordinary tree nodes during tree adaptation.
    if (parseSmallPassiveSkillEffect(text) !== undefined) continue;
    const projectileSpeed = mapProjectileSpeedSource(text, `${sourceId}:line:${index}`);
    if (projectileSpeed) { target.push(...projectileSpeed); continue; }
    if (/^Can only use a Normal Body Armour$/i.test(plainStatText(text).trim().replace(/[.,;]+$/, ''))) {
      if (normalBodyArmour !== true && normalBodyArmour !== null) {
        if (issues) issues.push({ effect: `Normal Body Armour restriction is not satisfied or its rarity is unknown: ${text}`, domains: [] });
        else unsupported.push(`Unresolved equipment restriction: ${text}`);
      }
      continue;
    }
    const quarterstaff = /^(.+) while wielding a Quarterstaff$/i.exec(plainStatText(text).trim().replace(/[.,;]+$/, ''));
    if (quarterstaff) {
      const mapped = mapOrdinaryPassiveStatLine(quarterstaff[1]!, `${sourceId}:line:${index}`);
      if (mapped?.length && mapped.every(mod => ['armour', 'evasion', 'energyShield', 'spellDamage',
        'attackSpeed', 'castSpeed'].includes(mod.stat))) {
        if (usingQuarterstaff === true) target.push(...mapped);
        else if (usingQuarterstaff === undefined) {
          if (issues) issues.push({ effect: `Unknown equipped weapon class: ${text}`,
            domains: mapped.map(mod => mod.stat === 'spellDamage' || mod.stat === 'attackSpeed' ||
              mod.stat === 'castSpeed' ? 'offence' : mod.stat as Poe2IssueDomain) });
          else unsupported.push(`Unresolved modifier: ${text}`);
        }
        continue;
      }
    }
    const overrides = mapKeystoneOverrides(text, `${sourceId}:line:${index}`);
    if (overrides) { target.push(...overrides); continue; }
    const slotDefence = mapSlotDefenceModifiers(text, `${sourceId}:line:${index}`);
    if (slotDefence) { target.push(...slotDefence); continue; }
    const combinedDefence = mapCombinedDefenceReduction(text, `${sourceId}:line:${index}`);
    if (combinedDefence) { target.push(...combinedDefence); continue; }
    const bodyApplication = mapBodyArmourApplication(text, `${sourceId}:line:${index}`);
    if (bodyApplication) {
      if (normalBodyArmour === true) target.push(...bodyApplication);
      else if (normalBodyArmour === undefined) {
        if (issues) issues.push({ effect: `Unknown body armour rarity: ${text}`, domains: ['mitigation'] });
        else unsupported.push(`Unresolved modifier: ${text}`);
      }
      continue;
    }
    const bodyBonus = mapNormalBodyArmourBonus(text, `${sourceId}:line:${index}`);
    if (bodyBonus) {
      if (normalBodyArmour === true) target.push(bodyBonus);
      else if (normalBodyArmour === undefined) {
        if (issues) issues.push({ effect: `Unknown body armour rarity: ${text}`, domains: [bodyBonus.stat as Poe2IssueDomain] });
        else unsupported.push(`Unresolved modifier: ${text}`);
      }
      continue;
    }
    const scopedContext = skillContext && {
      skillId: skillContext.id, kind: skillContext.kind, melee: skillContext.melee,
      projectile: skillContext.projectile, attackArea: skillContext.attackArea,
      spellArea: skillContext.spellArea,
      enemyDistanceMeters: skillContext.enemyDistanceMeters,
      ...(skillContext.herald !== undefined ? { herald: skillContext.herald } : {}),
      ...(skillContext.skillTypes ? { skillTypes: skillContext.skillTypes } : {}),
      ...(movementState ? { movementState } : {}),
      weaponHands: skillContext.weaponHands, meleeWeapon: skillContext.meleeWeapon,
      weaponClass: skillContext.weaponClass, martialWeapon: skillContext.martialWeapon,
      ...(skillContext.holdingShield !== undefined ? { holdingShield: skillContext.holdingShield } : {}),
      ...(skillContext.dualWielding !== undefined ? { dualWielding: skillContext.dualWielding } : {}),
    };
    const scoped = mapScopedCriticalTravel(text, `${sourceId}:line:${index}`, scopedContext) ??
      mapShieldBlockDamage(text, `${sourceId}:line:${index}`, scopedContext) ??
      mapScopedStatLine(text, `${sourceId}:line:${index}`, scopedContext) ??
      mapExtraScopedStatLine(text, `${sourceId}:line:${index}`, scopedContext);
    if (scoped !== undefined) { target.push(...scoped); continue; }
    if (isScopedCriticalTravelLine(text)) {
      const effect = `Critical bonus requires an explicit Arrow or Ambushing skill flag and applicable distance: ${text}`;
      if (issues) issues.push({ effect, domains: ['offence'] });
      else unsupported.push(effect);
      continue;
    }
    const ordinary = mapOrdinaryPassiveStatLine(text, `${sourceId}:line:${index}`, {
      ...(movementState ? { movementState } : {}),
      ...(skillContext?.kind ? { skillId: skillContext.id, skillKind: skillContext.kind } : {}),
      ...(skillContext?.channel !== undefined ? { channel: skillContext.channel } : {}),
      ...(skillContext?.triggeredSpell !== undefined ? { triggered: skillContext.triggeredSpell } : {}),
    });
    if (ordinary !== undefined) { target.push(...ordinary); continue; }
    const deferred = deferredPassiveFamily(text);
    const conditionalDomains = deferredSourceMechanicDomains(text) ?? routingPassiveDomains(text) ?? conditionalDefenceDomains(text) ??
      conditionalOffenceDomains(text) ?? deferredTreeMechanicDomains(text) ??
      deferredActorMechanicDomains(text) ?? deferredTriggerDomains(text) ??
      deferredExtraDomains(text) ?? deferredExtraTreeMechanicDomains(text) ?? deferredResourceMechanic(text)?.domains;
    if (conditionalDomains && issues) {
      issues.push({ effect: `Unresolved condition: ${text}`, domains: conditionalDomains });
      continue;
    }
    if (deferred && issues) {
      const domain: Poe2IssueDomain = deferred === 'conversion' || deferred === 'penetration' ||
        deferred === 'armour-break' || deferred === 'conditional-offence' ||
        deferred === 'rage' || deferred === 'charge' || deferred === 'skill-mechanic' ? 'offence'
        : deferred === 'routing' ? 'mitigation'
          : deferred === 'stun' ? 'stunThreshold' : deferred === 'flask' ? 'recovery'
            : deferred === 'other-actor' ? 'minion' : deferred;
      issues.push({ effect: `Deferred ${deferred}: ${text}`, domains: [domain] });
      continue;
    }
    // Scoped clauses require an established selected-skill context.
    if (/\b(?:Melee|Projectile|Attack Area) (?:Physical |Fire |Cold |Lightning |Chaos |Elemental )?Damage\b|\bDamage with (?:One|Two) Handed|\bDamage with (?:Bows|Spears|Swords|Daggers|Crossbows|Axes|Maces|Flails|Claws|Warstaves|Staves|Wands)\b/i.test(plainStatText(text))) {
      unsupported.push('Unresolved modifier: ' + text.slice(0, 240));
      continue;
    }
    const parsed = parsePoe2StatLine(text, `${sourceId}:line:${index}`);
    if (parsed.length) target.push(...parsed);
    else if (text.trim()) unsupported.push(`Unresolved modifier: ${text.slice(0, 240)}`);
  }
}

function poolValues(build: Poe2CalculationBuild): { pools: Partial<Record<Poe2Pool, number>>; baseResistances: Record<string, number> } {
  // Only the explicit baseStats contract may override class/source bases.
  // Imported/current `stats` and `attributes` are computed totals and stay inert.
  const base = record(build.baseStats) ?? {};
  const pools: Partial<Record<Poe2Pool, number>> = {};
  for (const [key, value] of Object.entries(base)) {
    const pool = poolAliases[key];
    const number = finite(value);
    if (pool && number !== undefined && number >= 0) pools[pool] = number;
  }
  const baseResistances: Record<string, number> = {};
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const value = numberFrom(base, [`${type}Resistance`, `${type}_resistance`]);
    if (value !== undefined) baseResistances[type] = value;
  }
  return { pools, baseResistances };
}

function characterInput(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
): Poe2CharacterInput {
  const classes = characterClasses(data);
  const identity = normalizeCharacterIdentity(build, classes);
  const characterClass = classes.find(row => row.name === identity.className);
  const baseStats = record(characterClass?.baseStats) ?? {};
  const supplied = record(build.baseStats) ?? {};
  const baseAttributes = Object.fromEntries((['strength', 'dexterity', 'intelligence'] as const).flatMap(attribute => {
    const value = numberFrom(supplied, [attribute]) ?? numberFrom(baseStats, [attribute]);
    return value === undefined ? [] : [[attribute, value]];
  })) as Poe2CharacterInput['baseAttributes'];
  return {
    className: identity.className,
    level: identity.level,
    ...(baseAttributes ? { baseAttributes } : {}),
    ...(numberFrom(baseStats, ['life']) !== undefined ? { baseLife: numberFrom(baseStats, ['life']) } : {}),
    ...(numberFrom(baseStats, ['mana']) !== undefined ? { baseMana: numberFrom(baseStats, ['mana']) } : {}),
    ...(numberFrom(supplied, ['baseSpirit', 'base_spirit']) !== undefined
      ? { baseSpirit: numberFrom(supplied, ['baseSpirit', 'base_spirit']) } : {}),
    ...(numberFrom(supplied, ['baseAccuracy', 'base_accuracy']) !== undefined
      ? { baseAccuracy: numberFrom(supplied, ['baseAccuracy', 'base_accuracy']) } : {}),
  };
}

function characterClasses(data: Poe2CalculationData | undefined): Poe2CharacterClass[] {
  const root = record(data?.characters);
  return Array.isArray(root?.classes)
    ? root.classes.map(record).filter((row): row is JsonRecord => row !== undefined && typeof row.name === 'string')
      .map(row => row as unknown as Poe2CharacterClass)
    : [];
}

function dataRows(data: unknown, keys: readonly string[]): JsonRecord[] {
  const object = record(data);
  for (const key of keys) {
    const rows = object?.[key];
    if (rows) return asRows(rows);
  }
  return asRows(data);
}

function lookupRows(data: unknown, keys: readonly string[], id: string): JsonRecord | undefined {
  const object = record(data);
  for (const key of keys) {
    const collection = object?.[key];
    const direct = record(collection)?.[id];
    if (direct) return record(direct);
    const found = asRows(collection).find(row => row.id === id || row.key === id || row.baseId === id);
    if (found) return found;
  }
  return record(object?.[id]);
}

function itemCatalogRecord(item: JsonRecord, data: Poe2CalculationData | undefined): JsonRecord {
  const itemId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const catalog = lookupRows(data?.items, ['bases', 'items'], itemId);
  return { ...(record(catalog?.baseStats) ?? {}), ...(record(item.baseStats) ?? {}),
    ...(record(item.weapon) ?? {}), ...(record(item.fields) ?? {}) };
}

function itemBaseStats(item: JsonRecord, data: Poe2CalculationData | undefined): Partial<Record<Poe2Pool, number>> {
  const source = { ...itemCatalogRecord(item, data), ...item };
  const output: Partial<Record<Poe2Pool, number>> = {};
  const fields: Record<string, readonly string[]> = {
    armour: ['armour', 'armor', 'armourRating', 'armour_rating'],
    evasion: ['evasion', 'evasionRating', 'evasion_rating'],
    energyShield: ['energyShield', 'energy_shield', 'energyShieldRating', 'energy_shield_rating'],
    spirit: ['spirit'],
    ward: ['ward'],
  };
  for (const [pool, keys] of Object.entries(fields)) {
    const value = numberFrom(source, keys);
    if (value !== undefined && value >= 0) output[pool as Poe2Pool] = value;
  }
  return output;
}

function ordinaryItemQuality(item: JsonRecord): number | undefined {
  if (item.qualityType || record(record(item.pobReference)?.typedQuality)) return undefined;
  const quality = finite(item.quality);
  return quality !== undefined && quality >= 0 && quality <= 100 ? quality : undefined;
}

function itemModifierLines(value: unknown): Array<{ id?: string; text: string; stats?: Array<{ id: string; value: number }> }> {
  const values = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  return values.flatMap((entry, index) => {
    if (typeof entry === 'string') return [{ text: entry, id: `line:${index}` }];
    const row = record(entry);
    if (!row) return [];
    const statRows = Array.isArray(row.stats) ? row.stats.flatMap(statValue => {
      const stat = record(statValue);
      const low = finite(stat?.min);
      const high = finite(stat?.max);
      const value = finite(stat?.value) ?? (low !== undefined && high === low ? low : undefined);
      return typeof stat?.id === 'string' && value !== undefined ? [{ id: stat.id, value }] : [];
    }) : [];
    return [{ id: stringValue(row.id) ?? `line:${index}`, text: stringValue(row.text) ?? '',
      ...(statRows.length ? { stats: statRows } : {}) }];
  });
}

function localShieldBlockIncrease(line: ReturnType<typeof itemModifierLines>[number]): number | undefined {
  const match = /^(\d+(?:\.\d+)?)% (increased|reduced) Block chance$/i.exec(line.text.trim());
  const value = match ? Number(match[1]) * (match[2]!.toLowerCase() === 'reduced' ? -1 : 1) : undefined;
  if (line.stats?.length) {
    return line.stats.length === 1 && line.stats[0]!.id === 'local_block_chance_+%' &&
      (!line.text || value === line.stats[0]!.value)
      ? line.stats[0]!.value : undefined;
  }
  return value;
}

function filterItemLineOccurrences(
  value: unknown,
  excludedRows: readonly { text: string }[],
): string[] {
  const remaining = new Map<string, number>();
  for (const row of new Set(excludedRows)) {
    if (row.text) remaining.set(row.text, (remaining.get(row.text) ?? 0) + 1);
  }
  return lines(value).filter(text => {
    const count = remaining.get(text) ?? 0;
    if (count === 0) return true;
    remaining.set(text, count - 1);
    return false;
  });
}

function isLocalItemText(text: string, weapon: boolean, bases: Partial<Record<Poe2Pool, number>>): boolean {
  if (weapon && /^(?:Adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:Physical|Fire|Cold|Lightning|Chaos) Damage|\d+(?:\.\d+)?% increased (?:Physical Damage|Attack Speed|Critical (?:Hit|Strike) Chance|Accuracy Rating)|\+\d+(?:\.\d+)? to Accuracy Rating)$/i.test(text)) return true;
  const defence = /^\d+(?:\.\d+)?% increased (Armour|Armor|Evasion(?: Rating)?|Energy Shield|Spirit)$/i.exec(text);
  if (!defence) return false;
  const name = defence[1]!.toLowerCase();
  const pool = name === 'armour' || name === 'armor' ? 'armour' : name.startsWith('evasion') ? 'evasion'
    : name === 'energy shield' ? 'energyShield' : 'spirit';
  return bases[pool] !== undefined;
}

export function structuredAttackRange(stats: readonly { id: string; value: number }[]):
  { stat: Poe2Stat; range: Poe2DamageRange } | undefined {
  return structuredAddedRange(stats, 'attack');
}

export function structuredAddedRange(
  stats: readonly { id: string; value: number }[], actor: 'attack' | 'spell',
): { stat: Poe2Stat; range: Poe2DamageRange } | undefined {
  if (stats.length !== 2) return undefined;
  const minimum = stats.find(stat => new RegExp(`^${actor}_minimum_added_(physical|fire|cold|lightning|chaos)_damage$`).test(stat.id));
  const maximum = stats.find(stat => new RegExp(`^${actor}_maximum_added_(physical|fire|cold|lightning|chaos)_damage$`).test(stat.id));
  if (!minimum || !maximum || !Number.isFinite(minimum.value) || !Number.isFinite(maximum.value) ||
      minimum.value < 0 || minimum.value > maximum.value ||
      minimum.id.replace('_minimum_', '_maximum_') !== maximum.id) return undefined;
  const type = minimum.id.split('_')[3];
  return { stat: `${type}Damage` as Poe2Stat, range: { min: minimum.value, max: maximum.value } };
}

// RePoE gem-level IDs are exact scopes, not generic character modifiers.
export const poe2GemLevelStatScopes: Readonly<Record<string, {
  label: string;
  types?: readonly string[];
  gemTag?: string;
  requirementAttribute?: 'strength' | 'dexterity' | 'intelligence';
}>> = {
  'trap_skill_gem_level_+': { label: 'Trap', gemTag: 'trap' },
  'spell_skill_gem_level_+': { label: 'Spell', types: ['Spell'] },
  'melee_skill_gem_level_+': { label: 'Melee', types: ['Melee'] },
  'projectile_skill_gem_level_+': { label: 'Projectile', types: ['Projectile'] },
  'fire_spell_skill_gem_level_+': { label: 'Fire Spell', types: ['Fire', 'Spell'] },
  'cold_spell_skill_gem_level_+': { label: 'Cold Spell', types: ['Cold', 'Spell'] },
  'lightning_spell_skill_gem_level_+': { label: 'Lightning Spell', types: ['Lightning', 'Spell'] },
  'chaos_spell_skill_gem_level_+': { label: 'Chaos Spell', types: ['Chaos', 'Spell'] },
  'physical_spell_skill_gem_level_+': { label: 'Physical Spell', types: ['Physical', 'Spell'] },
  'strength_skill_gem_level_+': { label: 'Skills with a Strength requirement', requirementAttribute: 'strength' },
  'dexterity_skill_gem_level_+': { label: 'Skills with a Dexterity requirement', requirementAttribute: 'dexterity' },
  'intelligence_skill_gem_level_+': { label: 'Skills with an Intelligence requirement', requirementAttribute: 'intelligence' },
};

function gemLevelEffect(line: { text: string; stats?: Array<{ id: string; value: number }> }):
  { value: number; types?: readonly string[]; gemTag?: string; requirementAttribute?: 'strength' | 'dexterity' | 'intelligence' } | undefined {
  const exactScopeLabel = (scope: (typeof poe2GemLevelStatScopes)[string]) =>
    scope.requirementAttribute ? scope.label : `${scope.label} Skills`;
  if (line.stats?.length === 1) {
    const stat = line.stats[0]!;
    const scope = poe2GemLevelStatScopes[stat.id];
    if (!scope || !Number.isInteger(stat.value) || stat.value < 0) return undefined;
    if (line.text && line.text.trim() !== `+${stat.value} to Level of all ${exactScopeLabel(scope)}`) return undefined;
    return { value: stat.value, ...(scope.types ? { types: scope.types } : {}),
      ...(scope.gemTag ? { gemTag: scope.gemTag } : {}),
      ...(scope.requirementAttribute ? { requirementAttribute: scope.requirementAttribute } : {}) };
  }
  if (line.stats?.length) return undefined;
  const match = line.text.trim().match(/^\+(\d+) to Level of all (.+)$/);
  const scope = match && Object.values(poe2GemLevelStatScopes).find(row => exactScopeLabel(row) === match[2]);
  return match && scope ? { value: Number(match[1]), ...(scope.types ? { types: scope.types } : {}),
    ...(scope.gemTag ? { gemTag: scope.gemTag } : {}),
    ...(scope.requirementAttribute ? { requirementAttribute: scope.requirementAttribute } : {}) } : undefined;
}

function equippedGemLevelBonus(build: Poe2CalculationBuild, weaponSet: number, definition: JsonRecord | undefined,
  requirementWeights: JsonRecord | undefined, gem: JsonRecord | undefined):
  { bonus: number; known: boolean } {
  const types = Array.isArray(definition?.types) && definition.types.length &&
    definition.types.every(type => typeof type === 'string') ? definition.types : undefined;
  const weapons = selectedWeaponItems(build, weaponSet);
  const equipment = Object.entries(record(build.equipment) ?? {}).flatMap(([slot, value]) => {
    const item = record(value);
    return item && (!['main-hand', 'off-hand'].includes(slot) || !weapons.some(([activeSlot]) => activeSlot === slot)) ? [item] : [];
  });
  let bonus = 0;
  let known = true;
  for (const item of [...equipment, ...weapons.map(([, item]) => item)]) {
    // These fields are alternate representations of the same item rolls.
    // Prefer the split representation when available, retaining equal distinct
    // rolls within each field.
    const split = ['implicit', 'explicit', 'implicitMods', 'explicitMods'].some(key => item[key] !== undefined);
    const fields = split
      ? [item.implicit ?? item.implicitMods, item.explicit ?? item.explicitMods]
      : [item.modifiers ?? item.modLines ?? item.lines];
    for (const field of fields) {
      for (const line of itemModifierLines(field)) {
        const effect = gemLevelEffect(line);
        if (!effect) {
          if (line.stats?.some(stat => /(?:skill|gem).*gem_level|gem_level/i.test(stat.id)) ||
              /(?:level of .*(?:skills|gems)|(?:skills|gems).*levels?)/i.test(line.text)) known = false;
          continue;
        }
        if (effect.gemTag) {
          if (!Array.isArray(gem?.tags)) known = false;
          else if (gem.tags.includes(effect.gemTag)) bonus += effect.value;
        } else if (effect.requirementAttribute) {
          const weight = finite(requirementWeights?.[effect.requirementAttribute]);
          if (weight === undefined) known = false;
          else if (weight > 0) bonus += effect.value;
        } else if (!types || !effect.types) known = false;
        else if (effect.types.every(type => types.includes(type))) bonus += effect.value;
      }
    }
  }
  return { bonus, known };
}

function passiveGemLevelBonus(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined,
  weaponSet: number, gem: JsonRecord | undefined): { bonus: number; known: boolean } {
  const tags = Array.isArray(gem?.tags) && gem.tags.every(tag => typeof tag === 'string')
    ? gem.tags as string[] : undefined;
  return resolvePassiveGemLevels({ tree: build.tree, treeData: data?.tree, weaponSet,
    className: normalizeCharacterIdentity(build, characterClasses(data)).className, ...(tags ? { gemTags: tags } : {}) });
}

function socketedSupportCounts(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number) {
  const groups = (Array.isArray(build.poe2Skills) ? build.poe2Skills : []).map(record)
    .filter((group): group is JsonRecord => !!group).map(group => {
      const metadata = record(group.supportMetadata) ?? {};
      return {
        weaponSet: finite(group.weaponSet) ?? 1, enabled: group.enabled !== false,
        ...(Array.isArray(group.supports) && group.supports.every(id => typeof id === 'string')
          ? { supports: group.supports as string[] } : {}),
        supportMetadata: Object.fromEntries(Object.entries(metadata).map(([id, value]) =>
          [id, { enabled: record(value)?.enabled !== false }])),
      };
    });
  const gems = dataRows(data?.skills, ['gems']).flatMap(gem => {
    const id = stringValue(gem.id), kind = stringValue(gem.gemType), color = stringValue(gem.color);
    return id && kind ? [{ id, kind, ...(color ? { color } : {}) }] : [];
  });
  return countSocketedSupports(groups, gems, weaponSet);
}

export function resolvedLocalItemStat(id: string, weapon: boolean, bases: Partial<Record<Poe2Pool, number>>): boolean {
  const flat = localFlatDefence(id);
  if (flat) return bases[flat] !== undefined;
  if (id === 'local_spirit_+%') return bases.spirit !== undefined;
  if (id === 'local_physical_damage_reduction_rating_+%') return bases.armour !== undefined;
  const defence = id.match(/^local_(armour|evasion_rating|energy_shield)_\+%$/);
  if (defence) {
    const pool = defence[1] === 'armour' ? 'armour' : defence[1] === 'evasion_rating' ? 'evasion' : 'energyShield';
    return bases[pool] !== undefined;
  }
  if (/^local_(?:armour|evasion|energy_shield)(?:_and_(?:armour|evasion|energy_shield|stun_threshold))+(?:_rating)?_\+%$/.test(id)) {
    const pools = [...new Set(id.match(/armour|evasion|energy_shield/g) ?? [])];
    return pools.some(pool => bases[pool === 'energy_shield' ? 'energyShield' : pool as Poe2Pool] !== undefined);
  }
  return weapon && (
    /^local_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(id) ||
    /^local_(?:physical|fire|cold|lightning|chaos)_damage_\+%$/.test(id) ||
    ['local_attack_speed_+%', 'local_critical_strike_chance_+%', 'local_accuracy_rating', 'local_accuracy_rating_+%'].includes(id)
  );
}

function localFlatDefence(id: string): 'armour' | 'evasion' | 'energyShield' | undefined {
  if (id === 'local_base_physical_damage_reduction_rating') return 'armour';
  if (id === 'local_base_evasion_rating') return 'evasion';
  if (id === 'local_energy_shield') return 'energyShield';
  return undefined;
}

function addSource(
  sources: Poe2ModifierSource[],
  id: string,
  kind: Poe2ModifierSource['kind'],
  modifiers: Poe2Modifier[],
  unsupported: string[],
  issues: readonly Poe2UnsupportedIssue[] = [],
): void {
  const ids = new Map<string, Poe2Modifier>();
  const unique = modifiers.filter(modifier => {
    const previous = ids.get(modifier.id);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(modifier)) unsupported.push(`Conflicting modifier identifier ${modifier.id}`);
      return false;
    }
    ids.set(modifier.id, modifier);
    return true;
  });
  sources.push({ id, kind, modifiers: unique, ...(unsupported.length ? { unsupported } : {}),
    ...(issues.length ? { unsupportedIssues: issues } : {}) });
}

function addSimplePropertyModifiers(
  modifiers: Poe2Modifier[],
  stats: Partial<Record<Poe2Pool, number>>,
  id: string,
): void {
  for (const [pool, value] of Object.entries(stats)) {
    if (value !== undefined) modifiers.push(makeModifier(`${id}:${pool}`, pool as Poe2Pool, 'BASE', value));
  }
}

function selectedWeaponItems(build: Poe2CalculationBuild, set: number): [string, JsonRecord][] {
  const selectedSet = record(build.weaponSets)?.[String(set)];
  const weapons = record(selectedSet);
  if (weapons) return Object.entries(weapons)
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
  return Object.entries(record(build.equipment) ?? {})
    .filter(([slot]) => ['main-hand', 'off-hand'].includes(slot))
    .map(([slot, item]) => [slot, record(item)] as const)
    .filter((row): row is [string, JsonRecord] => Boolean(row[1]));
}

/** A focus or shield occupies the off hand without being a second weapon. */
export function singleWeaponForProfile(items: readonly [string, JsonRecord][], data?: Poe2CalculationData): boolean | undefined {
  const offHand = items.find(([slot]) => slot === 'off-hand')?.[1];
  if (!offHand) return true;
  const baseId = stringValue(offHand.baseId) ?? stringValue(offHand.itemId) ?? stringValue(offHand.id);
  const base = baseId ? lookupRows(data?.items, ['bases', 'items'], baseId) : undefined;
  const itemClass = stringValue(base?.itemClass) ?? stringValue(offHand.itemClass);
  if (!itemClass) return undefined;
  if (['Focus', 'Buckler', 'CrestShield', 'Targe', 'TowerShield', 'Quiver'].includes(itemClass)) return true;
  if (['One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Two Hand Axe', 'Two Hand Mace',
    'Two Hand Sword', 'Bow', 'Crossbow', 'Claw', 'Dagger', 'Flail', 'Sceptre', 'Spear',
    'Staff', 'Warstaff', 'Wand'].includes(itemClass)) return false;
  return undefined;
}

function resolveStatSet(sets: JsonRecord[], setId: string | undefined, part: number | undefined): JsonRecord | undefined {
  if (part !== undefined && (!Number.isInteger(part) || part < 1 || part > sets.length)) return undefined;
  const byId = setId ? sets.find(row => row.id === setId) : undefined;
  if (setId && !byId) return undefined;
  if (byId && part !== undefined && sets[part - 1] !== byId) return undefined;
  return byId ?? (part !== undefined ? sets[part - 1] : sets.length === 1 ? sets[0] : undefined);
}

function requirementsForBuild(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  activeWeaponSet: number,
): Poe2ItemRequirementInput[] {
  const equipment = Object.entries(record(build.equipment) ?? {})
    .map(([slot, value]) => [slot, record(value)] as const)
    .filter((row): row is readonly [string, JsonRecord] => Boolean(row[1]));
  const selectedWeapons = selectedWeaponItems(build, activeWeaponSet);
  const all = [...equipment.filter(([slot]) => !['main-hand', 'off-hand'].includes(slot)), ...selectedWeapons];
  const gearRequirements = all.map(([slot, item]) => {
    const id = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
    const base = lookupRows(data?.items, ['bases', 'items'], id);
    const suppliedRequirements = record(item.requirements);
    const baseRequirements = record(base?.requirements);
    const requirementLines = ['implicit', 'explicit', 'implicitMods', 'explicitMods']
      .flatMap(field => itemModifierLines(item[field]));
    const localRequirementChange = requirementLines.flatMap(line => line.stats ?? [])
      .filter(stat => stat.id === 'local_attribute_requirements_+%');
    const requirementPercent = localRequirementChange.reduce((sum, stat) => sum + stat.value, 0);
    const requirements = localRequirementChange.length ? baseRequirements : suppliedRequirements ?? baseRequirements;
    // Imported items may already contain the adjusted requirements. Accept either
    // the pinned base or its calculated result, and reject conflicting values.
    const requirementValuesAgree = !localRequirementChange.length || !!baseRequirements &&
      Number.isFinite(requirementPercent) && requirementPercent >= -100 &&
      (['strength', 'dexterity', 'intelligence'] as const).every(attribute => {
        const baseValue = numberFrom(baseRequirements, [attribute]);
        const supplied = numberFrom(suppliedRequirements, [attribute]);
        return baseValue !== undefined && (supplied === undefined || supplied === baseValue ||
          supplied === Math.floor(baseValue * (1 + requirementPercent / 100)));
      });
    const attributes = Object.fromEntries((['strength', 'dexterity', 'intelligence'] as const).flatMap(attribute => {
      const value = numberFrom(requirements, [attribute]);
      return value === undefined ? [] : [[attribute, localRequirementChange.length
        ? Math.max(0, Math.floor(value * (1 + requirementPercent / 100))) : value]];
    })) as Poe2ItemRequirementInput['requiredAttributes'];
    const weaponSet = selectedWeapons.some(([activeSlot, active]) => activeSlot === slot && active === item) ? activeWeaponSet : undefined;
    const itemClass = (stringValue(item.itemClass) ?? stringValue(base?.itemClass) ?? '').toLowerCase();
    const classSlots = itemClass.includes('ring') ? ['ring-one', 'ring-two']
      : itemClass.includes('amulet') ? ['amulet']
      : itemClass.includes('belt') ? ['belt']
      : itemClass.includes('helmet') || itemClass.includes('helm') ? ['helmet']
      : itemClass.includes('body armour') || itemClass.includes('body armor') ? ['body-armour']
      : itemClass.includes('glove') ? ['gloves']
      : itemClass.includes('boot') ? ['boots']
      : /shield|focus|quiver/.test(itemClass) ? ['off-hand']
      : /two hand|bow|staff|crossbow|quarterstaff|spear/.test(itemClass) ? ['main-hand']
      : /one hand|wand|mace|sword|axe|flail/.test(itemClass) ? ['main-hand', 'off-hand']
      : undefined;
    const allowed = Array.isArray(item.allowedSlots) ? item.allowedSlots.filter((value): value is string => typeof value === 'string')
      : Array.isArray(base?.allowedSlots) ? base!.allowedSlots as string[] : classSlots;
    return {
      sourceId: weaponSet === undefined ? `equipment:${slot}` : `weapon-set-${weaponSet}:${slot}`,
      ...(id ? { itemId: id } : {}), slot,
      ...(weaponSet !== undefined ? { weaponSet } : {}),
      ...(Array.isArray(base?.tags) ? { weapon: base.tags.includes('weapon') } : {}),
      ...(numberFrom(requirements, ['level']) !== undefined ? { requiredLevel: numberFrom(requirements, ['level']) } : {}),
      ...(attributes ? { requiredAttributes: attributes } : {}),
      ...(allowed ? { allowedSlots: allowed } : {}),
      requirementsKnown: requirements !== undefined && requirementValuesAgree && allowed !== undefined && allowed.length > 0,
    };
  });
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => !!row) : [];
  const gems = dataRows(data?.skills, ['gems']);
  const gemRequirements: Poe2ItemRequirementInput[] = [];
  for (const [index, group] of groups.entries()) {
    if (group.enabled === false || (finite(group.weaponSet) ?? 1) !== activeWeaponSet) continue;
    const skillId = stringValue(group.skillId);
    if (!skillId) continue;
    const gem = gems.find(row => row.id === skillId);
    const defs = Array.isArray(gem?.skillDefinitions) ? gem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requestedDefinition = stringValue(group.skillDefinitionId);
    const primaries = defs.filter(row => row.primary === true);
    const primary = requestedDefinition ? defs.find(row => row.id === requestedDefinition)
      : primaries.length === 1 ? primaries[0] : defs.length === 1 ? defs[0] : undefined;
    const part = finite(group.skillPart);
    const sets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(group.statSetId), part);
    const level = finite(group.level);
    // Equipment requirements use the socketed gem's saved level. PoB's
    // sourceGem.reqLevel is read from grantedEffect.levels[level].
    const levelRow = Array.isArray(set?.levels)
      ? set!.levels.map(record).find(row => row?.level === level) : undefined;
    const weights = record(gem?.requirementWeights) ?? {};
    const sourceRequiredLevel = finite(record(levelRow)?.requiredLevel);
    const grantIds = Array.isArray(gem?.grantIds)
      ? gem.grantIds.filter((id): id is string => typeof id === 'string') : [];
    const innateDefault = !!levelRow && /^Metadata\/Items\/Gem\/SkillGemPlayerDefault[A-Za-z0-9]+$/.test(skillId) &&
      ['strength', 'dexterity', 'intelligence'].every(attribute => weights[attribute] === 0);
    const granted = innateDefault && selectedWeapons.some(([, item]) => {
      const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
      const itemId = stringValue(item.id) ?? baseId;
      const base = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
      // Default attacks can also be established by the pinned gem card's
      // weapon requirements and the exact equipped base's item class.
      const cardWeapons = stringValue(record(gem?.card)?.weapons)?.split(',').map(value => value.trim().toLowerCase()) ?? [];
      const baseClass = stringValue(base?.itemClass)?.toLowerCase();
      const matchingClass = !!baseId && base?.id === baseId && !!baseClass && cardWeapons.includes(baseClass) &&
        selectedWeapons.filter(([, weapon]) => !!weapon).length === 1;
      if (matchingClass && !!primary) return true;
      // A single source grant and a single normalized definition establish the
      // correspondence without guessing between multiple granted skills.
      return !!baseId && !!itemId && !!primary && defs.length === 1 && grantIds.length === 1 && !!resolvePoe2EquipmentGrant({
        itemId, baseId, active: true,
        base: base && stringValue(base.id) ? {
          id: String(base.id),
          skillsGranted: Array.isArray(base.skillsGranted)
            ? base.skillsGranted.filter((id): id is string => typeof id === 'string') : [],
        } : undefined,
        gemId: skillId, gemGrantIds: grantIds, selectedSkillId: grantIds[0]!,
      });
    });
    const requiredLevel = sourceRequiredLevel ?? (granted ? 1 : undefined);
    const activeRequiredAttributes = gemAttributeRequirements(weights, requiredLevel, false);
    gemRequirements.push({
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      kind: 'active-gem', itemId: skillId, slot: 'active-gem', weaponSet: activeWeaponSet,
      ...(requiredLevel !== undefined ? { requiredLevel } : {}),
      ...(activeRequiredAttributes ? { requiredAttributes: activeRequiredAttributes } : {}),
      requirementsKnown: Boolean(gem && levelRow && activeRequiredAttributes),
    });
    const supportIds = Array.isArray(group.supports) ? group.supports.filter((value): value is string => typeof value === 'string') : [];
    const metadata = record(group.supportMetadata) ?? {};
    for (const supportId of supportIds) {
      if (record(metadata[supportId])?.enabled === false) continue;
      const support = gems.find(row => row.id === supportId);
      const supportDefs = Array.isArray(support?.skillDefinitions)
        ? support!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportDef = supportDefs.find(row => record(row.supportRules)) ?? supportDefs[0];
      const supportLevel = finite(record(metadata[supportId])?.level);
      const supportSets = Array.isArray(supportDef?.statSets)
        ? supportDef!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportSet = resolveStatSet(supportSets, stringValue(record(metadata[supportId])?.statSetId), undefined);
      const supportLevelRow = Array.isArray(supportSet?.levels)
        ? supportSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      const supportWeights = record(support?.requirementWeights) ?? {};
      const supportRequiredAttributes = gemAttributeRequirements(
        supportWeights, finite(record(supportLevelRow)?.requiredLevel), true,
      );
      gemRequirements.push({
        sourceId: `support:${supportId}:${stringValue(group.groupId) ?? index}`,
        kind: 'support-gem', itemId: supportId, slot: 'support-gem', weaponSet: activeWeaponSet,
        ...(finite(record(supportLevelRow)?.requiredLevel) !== undefined
          ? { requiredLevel: finite(record(supportLevelRow)?.requiredLevel) } : {}),
        ...(supportRequiredAttributes ? { requiredAttributes: supportRequiredAttributes } : {}),
        requirementsKnown: Boolean(support && supportLevelRow && supportRequiredAttributes),
      });
    }
  }
  return [...gearRequirements, ...gemRequirements];
}

/**
 * Pinned PoB2's in-game gem requirement equation maps gem attribute weights and the level row's
 * required character level to exact attribute thresholds. Support gems have no attribute reqs.
 */
function gemAttributeRequirements(
  weights: JsonRecord,
  requiredLevel: number | undefined,
  isSupport: boolean,
): Poe2ItemRequirementInput['requiredAttributes'] | undefined {
  if (isSupport) return { strength: 0, dexterity: 0, intelligence: 0 };
  if (requiredLevel === undefined) return undefined;
  const result: NonNullable<Poe2ItemRequirementInput['requiredAttributes']> = {};
  for (const attribute of ['strength', 'dexterity', 'intelligence'] as const) {
    const weight = finite(weights[attribute]);
    if (weight === undefined || weight < 0 || weight > 100) return undefined;
    if (weight === 0) {
      result[attribute] = 0;
      continue;
    }
    const raw = (5 + (requiredLevel - 3) * 1.7) * (weight / 100) ** 0.9;
    const requirement = Math.floor(raw + 0.5) + 4;
    result[attribute] = requirement < 8 ? 0 : requirement;
  }
  return result;
}

/** Runs the canonical requirement stage for one preview item without recalculating offence/defence. */
export function candidatePoe2Requirement(
  input: Poe2CalculationInput,
  build: Record<string, unknown>,
  data: Poe2CalculationData | undefined,
  item: Poe2ItemRecord,
  slot: Poe2EquipmentSlot,
): Poe2RequirementResult | undefined {
  const weaponSet = input.weaponSet ?? 1;
  const changedBuild = { ...build, ...equipmentPatch(build, slot, weaponSet as 1 | 2 | 3, item) };
  const sourceId = slot === 'main-hand' || slot === 'off-hand'
    ? `weapon-set-${weaponSet}:${slot}`
    : `equipment:${slot}`;
  const sourceItem = record(item);
  if (!sourceItem) return undefined;
  const candidateSources: Poe2ModifierSource[] = [];
  addItemSource(candidateSources, sourceId, sourceItem, data,
    slot === 'main-hand' || slot === 'off-hand' ? weaponSet : undefined);
  const requirements = requirementsForBuild(changedBuild, data, weaponSet);
  const candidateInput: Poe2CalculationInput = {
    ...input,
    sources: [...input.sources.filter(source => source.id !== sourceId), ...candidateSources],
    equipment: requirements,
  };
  return calculatePoe2Requirements(candidateInput).find(row => row.sourceId === sourceId);
}

function addItemSource(
  sources: Poe2ModifierSource[],
  sourceId: string,
  item: JsonRecord,
  data: Poe2CalculationData | undefined,
  weaponSet?: number,
  bowContext?: SelectedSkillContext,
): void {
  const unsupported: string[] = [];
  const issues: Poe2UnsupportedIssue[] = [];
  const modifiers = normalizedModifiers(item.modifiers, sourceId, unsupported, issues);
  const weaponItem = weaponSet !== undefined;
  const baseStats = itemBaseStats(item, data);
  if (item.qualityType || record(record(item.pobReference)?.typedQuality)) {
    unsupported.push('Alternate item quality effects are unresolved.');
  } else if (item.quality !== undefined && ordinaryItemQuality(item) === undefined) {
    unsupported.push('Item quality is invalid.');
  }
  const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id) ?? '';
  const pinnedBase = lookupRows(data?.items, ['bases'], baseId);
  const isShieldBase = ['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(stringValue(pinnedBase?.itemClass) ?? '');
  if ((stringValue(pinnedBase?.itemClass) ?? stringValue(item.itemClass))?.toLowerCase() === 'sceptre' &&
      baseStats.spirit === undefined) {
    issues.push({ effect: `Equipped sceptre ${baseId || '(unknown base)'} has unresolved intrinsic Spirit in the pinned game data.`,
      domains: ['spirit'] });
  }
  const splitModLines = item.implicit !== undefined || item.explicit !== undefined ||
    item.implicitMods !== undefined || item.explicitMods !== undefined;
  const lineFields = ['implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
  if (!splitModLines) lineFields.unshift('modifiers');
  let quiverScalingUnresolved = false;
  for (const field of lineFields) {
    const itemLinesForField = itemModifierLines(item[field]);
    const localBlockLines = isShieldBase ? itemLinesForField.filter(line => localShieldBlockIncrease(line) !== undefined) : [];
    const localStatLines = itemLinesForField.filter(line =>
      line.stats?.length ? line.stats.every(stat =>
        resolvedLocalItemStat(stat.id, weaponItem, baseStats) || stat.id === 'local_spirit_+%')
        : isLocalItemText(line.text, weaponItem, baseStats));
    const mixedLines = itemLinesForField.filter(line => line.stats?.some(stat =>
      resolvedLocalItemStat(stat.id, weaponItem, baseStats)) && line.stats.some(stat =>
      !resolvedLocalItemStat(stat.id, weaponItem, baseStats) || stat.id.includes('stun_threshold')));
    // PoB attaches unflagged local critical bonus to the attacking hand.
    // The current single-weapon profile resolves the main hand only.
    const localCritLines = weaponItem && sourceId.endsWith(':main-hand')
      ? itemLinesForField.filter(line => {
        if (line.stats?.length !== 1 || line.stats[0]!.id !== 'local_critical_strike_multiplier_+') return false;
        if (!line.text) return true;
        const translation = line.text.trim().match(/^\+(\d+(?:\.\d+)?)% to Critical Damage Bonus$/i);
        return !!translation && Number(translation[1]) === line.stats[0]!.value;
      }) : [];
    const bowLines = bowContext ? itemLinesForField.filter(line => {
      if (line.stats?.length !== 1 || line.stats[0]!.id !== 'damage_+%_with_bow_skills') return false;
      if (!line.text) return true;
      const translation = line.text.trim().match(/^(\d+(?:\.\d+)?)% increased Damage with Bow Skills$/i);
      return !!translation && Number(translation[1]) === line.stats[0]!.value;
    }) : [];
    const gemLevelLines = itemLinesForField.filter(line => !!gemLevelEffect(line));
    if (gemLevelLines.length) quiverScalingUnresolved = true;
    const structuredStatLines = itemLinesForField.filter(line => line.stats?.some(stat =>
      stat.id.startsWith('local_') || !!globalItemStat(stat.id) || !!contextualItemStat(stat.id) || !!itemStatDeferredFamily(stat.id) ||
      !!equippedDefenceIncrease(stat.id, stat.value) ||
      ['stun_threshold_+', 'stun_threshold_+%'].includes(stat.id)) ||
      line.stats?.some(stat => /^(?:global|spell|attack|spell_and_attack)_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(stat.id)));
    const filteredLines = filterItemLineOccurrences(item[field], [
      ...localStatLines, ...structuredStatLines, ...bowLines, ...gemLevelLines, ...mixedLines,
      ...localBlockLines,
      ...(weaponItem ? localCritLines : []),
    ]).filter(line => !weaponItem ||
      !/^Adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i.test(line));
    addLineModifiers(modifiers, unsupported, filteredLines, `${sourceId}:${field}`, bowContext, issues);
    if (bowContext?.bow) for (const [index, line] of bowLines.entries()) {
      modifiers.push({ ...makeModifier(`${sourceId}:${field}:bow-damage:${index}`, 'damage', 'INC', line.stats![0]!.value),
        scope: 'global', skillId: bowContext.id });
    }
    for (const [index, line] of localCritLines.entries()) {
      modifiers.push({ ...makeModifier(`${sourceId}:${field}:local-crit:${index}`, 'critMultiplier', 'BASE', line.stats![0]!.value),
        scope: 'global', skillKind: 'attack' });
    }
    // Structured imported rolls can lack display text. Only accept complete
    // globally scoped stat identities with exact rolled values.
    for (const [index, line] of itemLinesForField.entries()) {
      if (localCritLines.includes(line) || bowLines.includes(line) || gemLevelLines.includes(line) || localBlockLines.includes(line)) continue;
      const hasTypedIdentity = line.stats?.some(stat => stat.id.startsWith('local_') || !!globalItemStat(stat.id) || !!contextualItemStat(stat.id) || !!itemStatDeferredFamily(stat.id) ||
        !!equippedDefenceIncrease(stat.id, stat.value) ||
        ['stun_threshold_+', 'stun_threshold_+%'].includes(stat.id)) ||
        line.stats?.some(stat => /^(?:global|spell|attack|spell_and_attack)_(?:minimum|maximum)_added_(?:physical|fire|cold|lightning|chaos)_damage$/.test(stat.id));
      if (!line.stats?.length || (line.text && !mixedLines.includes(line) && !hasTypedIdentity)) continue;
      if (line.stats.every(stat => stat.id !== 'block_chance_+%' && !!itemStatDeferredFamily(stat.id))) {
        for (const stat of line.stats) {
          const deferred = itemStatDeferredFamily(stat.id)!;
          issues.push({ effect: `${sourceId}:${field}:${index}: ${deferred.family} ${stat.id}`, domains: deferred.domains });
        }
        continue;
      }
      if (/\b(?:if|while|when|unless|per|recently|during)\b/i.test(line.text)) {
        unsupported.push('Conditional structured item effect: ' + sourceId + ':' + field + ':' + index);
        continue;
      }
      const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
      const base = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
      const linked = !!line.id && Array.isArray(base?.modPool) && base.modPool.includes(line.id);
      // Non-attack pairs in raw unique records need verified base linkage.
      const eligibleStats = linked ? line.stats : line.stats.map(stat => stat.id.startsWith('attack_')
        ? stat : { ...stat, id: `unlinked:${stat.id}` });
      const added = mapAddedDamageStats(eligibleStats, `${sourceId}:${field}:${index}:added`);
      modifiers.push(...added.modifiers);
      const consumed = new Set(added.consumed);
      const remaining = line.stats.filter((_, statIndex) => !consumed.has(statIndex));
      if (remaining.every(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats))) continue;
      const mapped = remaining.filter(stat => !resolvedLocalItemStat(stat.id, weaponItem, baseStats))
        .map(stat => {
          if (stat.id === 'block_chance_+%') {
            return { stat, mapping: { stats: ['blockChance'] as Poe2Stat[], kind: 'INC' as const } };
          }
          if (stat.id === 'local_attribute_requirements_+%') {
            return { stat, mapping: { stats: [] as Poe2Stat[], kind: 'INC' as const } };
          }
          const deferred = itemStatDeferredFamily(stat.id);
          if (deferred) {
            issues.push({ effect: `${sourceId}:${field}:${index}: ${deferred.family} ${stat.id}`, domains: deferred.domains });
            return { stat, mapping: { stats: [] as Poe2Stat[], kind: 'INC' as const } };
          }
          const defence = equippedDefenceIncrease(stat.id, stat.value);
          if (defence) {
            for (const pool of defence.pools) modifiers.push({ id: `${sourceId}:${field}:${index}:${stat.id}:${pool}`,
              stat: pool, kind: 'INC', value: defence.value, scope: 'global', equippedDefenceClass: defence.itemClass });
            return { stat, mapping: { stats: [] as Poe2Stat[], kind: 'INC' as const } };
          }
          const contextual = contextualItemStat(stat.id);
          if (contextual) {
            const applies = contextualItemApplies(stat.id, bowContext);
            if (applies === undefined) {
              if ('skillTag' in contextual.scope) unsupported.push(`Unresolved item scope: ${sourceId}:${stat.id}`);
              else issues.push({ effect: `Unresolved item scope: ${sourceId}:${stat.id}`,
                domains: contextual.stats.includes('accuracy') ? ['accuracy'] : ['offence'] });
              return { stat, mapping: { ...contextual, stats: [] as Poe2Stat[] } };
            }
            return { stat, mapping: { ...contextual, stats: applies ? contextual.stats : [] as Poe2Stat[] },
              scoped: bowContext };
          }
          return { stat, mapping: globalItemStat(stat.id) };
        });
      if (mapped.some(entry => !entry.mapping && !['stun_threshold_+', 'stun_threshold_+%'].includes(entry.stat.id))) {
        unsupported.push(`Unresolved structured item effect: ${sourceId}:${field}:${index}`);
      }
      for (const [statIndex, entry] of mapped.entries()) {
        if (!entry.mapping) {
          if (['stun_threshold_+', 'stun_threshold_+%'].includes(entry.stat.id)) issues.push({ effect: `${sourceId}:${field}:${index}: stun threshold`, domains: ['stunThreshold'] });
          continue;
        }
        for (const stat of entry.mapping!.stats) {
          const resistanceGroup = entry.stat.id === 'base_resist_all_elements_%' ||
            entry.stat.id === 'additional_maximum_all_elemental_resistances_%' ? 'elemental'
            : entry.stat.id === 'additional_maximum_all_resistances_%' ? 'all' : undefined;
          modifiers.push({ id: `${sourceId}:${field}:${index}:${statIndex}:${stat}`,
            stat, kind: entry.mapping!.kind, value: entry.stat.value, scope: 'global',
            ...(resistanceGroup ? { resistanceGroup } : {}),
            ...('skillKind' in entry.mapping! && entry.mapping!.skillKind ? { skillKind: entry.mapping!.skillKind } : {}),
            ...('scoped' in entry && entry.scoped ? { skillId: entry.scoped.id } : {}) });
        }
      }
    }
  }
  if(Array.isArray(item.sockets)){
    for(const [index,socket] of item.sockets.entries()){
      const aug=record(socket)
      if(!aug||!Array.isArray(aug.effects))continue
      const id=sourceId+':socket:'+index
      for(const [line,text] of aug.effects.entries()){
        if(typeof text!=='string')continue
        const parsed=parsePoe2StatLine(text,id+':'+line)
        if(parsed.length&&parsed.every(m=>/Resistance$|^(life|mana|spirit)$/.test(m.stat)))modifiers.push(...parsed)
        else unsupported.push('Socket '+(index+1)+' · '+text)
      }
    }
  }
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const localPoolModifiers = modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield', 'spirit'].includes(modifier.stat) &&
    baseStats[modifier.stat as Poe2Pool] !== undefined && modifier.scope !== 'global');
  const localLines = itemLines.filter(line => !/\b(?:if|while|when|unless|per|recently|during)\b/i.test(line.text)).filter(line =>
    line.stats?.length ? line.stats.some(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats)) :
    isLocalItemText(line.text, weaponItem, baseStats));
  const resolved = resolvePoe2Item({
    sourceId,
    slot: sourceId.split(':').at(-1) ?? 'unknown',
    ...(weaponSet !== undefined ? { weaponSet } : {}),
    itemId: stringValue(item.itemId) ?? stringValue(item.id),
    baseId: stringValue(item.baseId),
    alreadyRolled: item.alreadyRolled === true || item.rolled === true || record(item.weapon)?.alreadyRolled === true,
    quality: ordinaryItemQuality(item),
    baseStats: baseStats as Readonly<Record<string, unknown>>,
    modifiers: localPoolModifiers.map(modifier => ({ ...modifier, scope: 'local' as const })),
    explicit: localLines.map(line => ({ ...line, ...(line.stats ? { stats: line.stats.filter(stat => resolvedLocalItemStat(stat.id, weaponItem, baseStats)).map(stat =>
        stat.id === 'local_physical_damage_reduction_rating_+%'
          ? { ...stat, id: 'local_armour_+%' } : stat) } : {}) })),
  });
  for (const diagnostic of resolved.diagnostics) {
    if (diagnostic.endsWith(': unsupported stun threshold')) {
      issues.push({ effect: diagnostic, domains: ['stunThreshold'] });
    } else unsupported.push(diagnostic);
  }
  const itemClass = stringValue(pinnedBase?.itemClass) ?? stringValue(item.itemClass);
  const shieldClass = itemClass === 'Shield' || ['TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(itemClass ?? '') ||
    (Array.isArray(pinnedBase?.tags) && pinnedBase.tags.includes('shield'));
  const defenceClass = shieldClass ? 'Shield' : poe2DefenceItemClasses.find(value => value === itemClass) ?? 'Other';
  const resolvedProperties: Poe2Modifier[] = Object.entries(resolved.properties).flatMap(([pool, value]) =>
    value === undefined ? [] : [{ ...makeModifier(`${sourceId}:resolved:${pool}`, pool as Poe2Pool, 'BASE', value),
      ...(['armour', 'evasion', 'energyShield'].includes(pool) && itemClass ? {
        equipmentDefence: { itemId: sourceId, itemClass: defenceClass },
      } as const : {}) }]);
  const localPropertyIds = new Set(modifiers.filter(modifier =>
    ['armour', 'evasion', 'energyShield', 'spirit'].includes(modifier.stat) &&
    baseStats[modifier.stat as Poe2Pool] !== undefined && modifier.scope !== 'global')
    .map(modifier => modifier.id));
  // Weapon Accuracy rolls apply to attacks with the selected hand. Keep their
  // increased values in the character stack so they add to global increases.
  const alreadyRolled = item.alreadyRolled === true || item.rolled === true || record(item.weapon)?.alreadyRolled === true;
  const handAccuracy = weaponItem && sourceId.endsWith(':main-hand') && !alreadyRolled
    ? [...modifiers, ...resolved.modifiers].filter(modifier =>
      modifier.stat === 'accuracy' && modifier.scope !== 'global')
      .map(modifier => ({ ...modifier, scope: 'global' as const, skillKind: 'attack' as const }))
    : [];
  const effectiveModifiers = modifiers.filter(modifier => {
    if (modifier.scope === 'global') return true;
    if (localPropertyIds.has(modifier.id)) return false;
    if (weaponItem && ['physicalDamage', 'attackSpeed', 'critChance', 'accuracy'].includes(modifier.stat) &&
        !modifier.conditions?.length && !modifier.skillId) return false;
    return true;
  }).concat(resolvedProperties, handAccuracy);
  const scoped = weaponSet === undefined ? effectiveModifiers : effectiveModifiers.map(modifier => ({ ...modifier, weaponSet }));
  addSource(sources, sourceId, 'equipment', scoped, unsupported, issues);
  const source = sources.at(-1);
  if (source?.id === sourceId) sources[sources.length - 1] = {
    ...source, equipmentClass: defenceClass,
    ...(itemClass ? { equipmentBaseClass: itemClass } : {}),
    ...(itemClass === 'Quiver' && quiverScalingUnresolved ? { quiverScalingUnresolved: true } : {}),
    ...(weaponSet !== undefined ? { weaponSet } : {}),
    defenceKnown: !!pinnedBase || Object.keys(baseStats).length > 0,
  };
}

function treeNodes(data: Poe2CalculationData | undefined): Map<string, JsonRecord> {
  const tree = record(data?.tree);
  const entries = dataRows(tree?.nodes ? tree : data?.tree, ['nodes'])
    .map(node => [stringValue(node.id) ?? stringValue(node.key) ?? '', node] as const)
    .filter(([id]) => Boolean(id));
  return new Map(entries);
}

function adaptTree(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  weaponSet: number,
  skillContext?: SelectedSkillContext,
): void {
  const tree = record(build.tree);
  if (!tree) return;
  const configuredMovement = record(build.calculation)?.movementState;
  const movementState = configuredMovement === 'moving' || configuredMovement === 'stationary'
    ? configuredMovement : undefined;
  const bodyArmour = record(record(build.equipment)?.['body-armour']);
  const rarity = stringValue(bodyArmour?.rarity)?.toLowerCase();
  const normalBodyArmour = !bodyArmour ? null : rarity === 'normal' ? true
    : rarity && ['magic', 'rare', 'unique'].includes(rarity) ? false : undefined;
  const weaponClasses = selectedWeaponItems(build, weaponSet).map(([, item]) => {
    const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
    return stringValue(baseId ? lookupRows(data?.items, ['bases', 'items'], baseId)?.itemClass : undefined)
      ?? stringValue(item.itemClass);
  });
  const usingQuarterstaff = weaponClasses.some(type => type === 'Warstaff') ? true
    : weaponClasses.some(type => !type) ? undefined : false;
  const supportCounts = socketedSupportCounts(build, data, weaponSet);
  const activeItems = [
    ...Object.entries(record(build.equipment) ?? {}).filter(([slot]) => !['main-hand', 'off-hand'].includes(slot))
      .map(([, item]) => item).filter(item => !!record(item)),
    ...selectedWeaponItems(build, weaponSet).map(([, item]) => item),
  ];
  const augmentCatalog = record(data?.augments)?.entries;
  const augmentCounts = countNonIdolEquipmentAugments(activeItems,
    Array.isArray(augmentCatalog) ? augmentCatalog : undefined);
  if (tree.pointBudgetProvenance === 'unverified') {
    warnings.push('Imported passive tree point budget is unverified; legality cannot be established from this allocation.');
  }
  const allocated = Array.isArray(tree.allocatedNodeIds)
    ? tree.allocatedNodeIds.filter((id): id is string => typeof id === 'string')
    : [];
  const nodeSets = record(tree.nodeWeaponSets);
  const nodes = treeNodes(data);
  const className = normalizeCharacterIdentity(build, characterClasses(data)).className;
  const smallPassiveEffect = resolveSmallPassiveSkillEffect({ tree, treeData: data?.tree, className, weaponSet });
  for (const id of new Set(allocated)) {
    const assignedSets = Array.isArray(nodeSets?.[id]) ? nodeSets[id] as unknown[] : undefined;
    if (assignedSets?.length && !assignedSets.includes(weaponSet)) continue;
    const node = nodes.get(id);
    const nodeId = `passive:${id}`;
    if (!node) {
      warnings.push(`Allocated passive ${id} is absent from the loaded tree snapshot.`);
      continue;
    }
    const unsupported: string[] = [];
    const issues: Poe2UnsupportedIssue[] = [];
    const dataTree = record(data?.tree);
    const classOverrides = record(dataTree?.classNodeOverrides) ?? record(dataTree?.classOverrides);
    const classRows = record(classOverrides?.[className]);
    const effectiveNode = { ...node, ...record(classRows?.[id]) };
    const modifiers = normalizedModifiers(effectiveNode.modifiers, nodeId, unsupported, issues);
    if (effectiveNode.isGenericAttribute === true) {
      const choice = record(tree.attributeSelections)?.[id];
      const stat = choice === 'strength' || choice === 'dexterity' || choice === 'intelligence' ? choice : undefined;
      const attributeLines = lines(effectiveNode.stats);
      const match = attributeLines.length === 1 ? /^\+(\d+) to any \[Attributes\|Attribute\]$/.exec(attributeLines[0]) : null;
      const alternative = attributeAlternativeModifiers(choice, nodeId, hasTravellersWisdom(tree, weaponSet));
      if (alternative && match && Number(match[1]) === 5) {
        modifiers.push(...alternative);
        if (choice === 'costEfficiency') issues.push({ effect: `Passive ${id}: skill cost efficiency is outside the supported calculation scope.`, domains: ['cost'] });
      }
      else if (stat && match) modifiers.push(makeModifier(`${nodeId}:attribute`, stat, 'BASE', Number(match[1])));
      else issues.push({ effect: `Passive ${id} needs a verified attribute selection.`,
        domains: ['strength', 'dexterity', 'intelligence'] });
    } else {
      // Direct gem-level passives are resolved against each selected gem's tags
      // before its level table is read.
      let nodeStats = lines(effectiveNode.stats).filter(text =>
        !parsePassiveGemLevelLine(text) && !isTravellersWisdomDescription(text, id));
      nodeStats = nodeStats.filter((text, lineIndex) => {
        const runeforging = id === '15622' ? mapRuneforgingWard(text, `${nodeId}:runeforging:${lineIndex}`) : undefined;
        if (runeforging) {
          modifiers.push(...runeforging);
          return false;
        }
        const augmentRule = mapNonIdolAugmentResistance(text, nodeId, 0);
        if (augmentRule) {
          const mapped = mapNonIdolAugmentResistance(text, `${nodeId}:augment-count:${lineIndex}`,
            augmentCounts.known ? augmentCounts.count : null);
          if (mapped) modifiers.push(...mapped);
          else issues.push({ effect: `Equipped augment types are unknown: ${text}`,
            domains: ['fireResistance', 'coldResistance', 'lightningResistance'] });
          return false;
        }
        const recognized = mapSocketedSupportResistance(text, nodeId, { r: 0, g: 0, b: 0 });
        if (recognized === undefined) return true;
        const mapped = mapSocketedSupportResistance(text, `${nodeId}:socket-count:${lineIndex}`, supportCounts.counts);
        if (mapped) modifiers.push(...mapped);
        else {
          const plain = plainStatText(text);
          const domains: Poe2IssueDomain[] = /all Maximum Elemental Resistances/i.test(plain)
            ? ['fireResistance', 'coldResistance', 'lightningResistance']
            : /Maximum Fire Resistance/i.test(plain) ? ['fireResistance']
              : /Maximum Cold Resistance/i.test(plain) ? ['coldResistance'] : ['lightningResistance'];
          issues.push({ effect: `Socketed support colours are unknown: ${text}. ${supportCounts.reasons.join(' ')}`, domains });
        }
        return false;
      });
      if (effectiveNode.type === 'choiceParent') {
        const choices = [...new Set(allocated)].filter(childId =>
          nodes.get(childId)?.multipleChoiceParent === id &&
          (!Array.isArray(nodeSets?.[childId]) || !(nodeSets[childId] as unknown[]).length ||
            (nodeSets[childId] as unknown[]).includes(weaponSet)));
        if (choices.length !== 1) unsupported.push(`Passive ${id} requires exactly one allocated choice option.`);
        // The source instruction describes selection UI, not a stat effect.
        if (choices.length === 1) nodeStats = nodeStats.filter(text =>
          text !== 'Choose a culture from which to learn and unlock passive benefits');
      }
      if (effectiveNode.isMultipleChoiceVariant === true &&
          typeof record(tree.variantSelections)?.[id] === 'number' &&
          asRows(effectiveNode.variantEffects ?? effectiveNode.variants).some(row =>
            row.effectId === record(tree.variantSelections)?.[id])) {
        nodeStats = nodeStats.filter(text => !isPassiveVariantInstruction(text, effectiveNode));
      }
      addLineModifiers(modifiers, unsupported, nodeStats, nodeId, skillContext, issues, movementState, normalBodyArmour, usingQuarterstaff);
    }
    const selectedVariant = record(tree.variantSelections)?.[id];
    if (effectiveNode.isMultipleChoiceVariant === true && selectedVariant === undefined) {
      unsupported.push(`Passive ${id} requires a selected variant effect.`);
    }
    if (selectedVariant !== undefined && (typeof selectedVariant !== 'number' || !Number.isInteger(selectedVariant))) {
      unsupported.push(`Passive ${id} has an invalid variant selection.`);
    }
    if (typeof selectedVariant === 'number' && Number.isInteger(selectedVariant)) {
      const variant = asRows(effectiveNode.variantEffects ?? effectiveNode.variants).find(row => row.effectId === selectedVariant);
      if (variant) addLineModifiers(modifiers, unsupported, variant.stats ?? variant.effects, `${nodeId}:variant:${selectedVariant}`, skillContext, issues, movementState, normalBodyArmour, usingQuarterstaff);
      else unsupported.push(`Selected passive variant ${selectedVariant} has no normalized effect record.`);
    }
    const mastery = record(tree.masterySelections)?.[id];
    if (effectiveNode.isMastery === true && mastery === undefined) {
      unsupported.push(`Passive ${id} requires a selected mastery effect.`);
    }
    if (mastery !== undefined && typeof mastery !== 'string') {
      unsupported.push(`Passive ${id} has an invalid mastery selection.`);
    }
    if (typeof mastery === 'string') {
      const masteryMap = record(effectiveNode.masteryEffects) ?? record(effectiveNode.masteries);
      const masteryRow = record(masteryMap?.[mastery]) ?? asRows(effectiveNode.masteryEffects ?? effectiveNode.masteries).find(row => row.id === mastery);
      if (masteryRow) addLineModifiers(modifiers, unsupported, masteryRow.stats ?? masteryRow.effects, `${nodeId}:mastery:${mastery}`, skillContext, issues, movementState, normalBodyArmour, usingQuarterstaff);
      else unsupported.push(`Selected mastery ${mastery} has no normalized effect record.`);
    }
    const scaledModifiers = isSmallPassiveForEffect(effectiveNode)
      ? modifiers.map(modifier => scaleSmallPassiveModifier(modifier, smallPassiveEffect)) : modifiers;
    addSource(sources, nodeId, 'passive', scaledModifiers, unsupported, issues);
  }
}

function skillDefinitions(data: Poe2CalculationData | undefined): Map<string, JsonRecord> {
  const rows = dataRows(data?.skills, ['gems', 'skills', 'activeSkills']);
  const definitions = rows.flatMap(row => {
    const nested = Array.isArray(row.skillDefinitions) ? row.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
    return [row, ...nested];
  });
  const entries = definitions.map(row => [stringValue(row.id) ?? stringValue(row.skillId) ?? '', row] as const)
    .filter(([id]) => Boolean(id));
  return new Map(entries);
}

function numericRanges(value: unknown): Partial<Record<Poe2DamageType, Poe2DamageRange>> | undefined {
  const object = record(value);
  if (!object) return undefined;
  const result: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  for (const type of ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const) {
    const raw = record(object[type]);
    if (!raw) continue;
    const min = finite(raw.min);
    const max = finite(raw.max);
    if (min !== undefined && max !== undefined && min >= 0 && max >= min) result[type] = { min, max };
  }
  return result;
}

function skillDamageFromLines(linesValue: unknown, selectedLevel: number): Partial<Record<Poe2DamageType, Poe2DamageRange>> {
  const damage: Partial<Record<Poe2DamageType, Poe2DamageRange>> = {};
  const rows = Array.isArray(linesValue) ? linesValue : [];
  for (const rowValue of rows) {
    const row = record(rowValue);
    const text = stringValue(row?.text) ?? stringValue(row?.description) ?? '';
    const values = Array.isArray(row?.values) ? row.values.map(finite).filter((item): item is number => item !== undefined) : [];
    const element = text.match(/\b(physical|fire|cold|lightning|chaos) damage\b/i)?.[1]?.toLowerCase() as Poe2DamageType | undefined;
    if (!element || values.length < 2) continue;
    const levelValues = record(row?.byLevel) ?? record(row?.levels);
    const levelRange = record(levelValues?.[String(selectedLevel)]);
    const min = finite(levelRange?.min) ?? values[0];
    const max = finite(levelRange?.max) ?? values[1];
    if (min !== undefined && max !== undefined && max >= min) damage[element] = { min, max };
  }
  return damage;
}

function weaponProfile(item: JsonRecord | undefined, data?: Poe2CalculationData): {
  damage?: Partial<Record<Poe2DamageType, Poe2DamageRange>>;
  baseTime?: number;
  baseCritChance?: number;
  accuracy?: number;
  weaponBaseAccuracy?: number;
} {
  if (!item) return {};
  const source = { ...itemCatalogRecord(item, data), ...item };
  const profile: ReturnType<typeof weaponProfile> = {};
  const canonicalStats: Record<string, unknown> = {};
  for (const type of poe2DamageTypes) {
    const minimum = numberFrom(source, [`${type}DamageMin`, `${type}_damage_min`, `${type}Min`, `min_${type}_damage`, `min_${type === 'physical' ? 'physical' : type}_damage`]);
    const maximum = numberFrom(source, [`${type}DamageMax`, `${type}_damage_max`, `${type}Max`, `max_${type}_damage`, `max_${type === 'physical' ? 'physical' : type}_damage`]);
    if (minimum !== undefined) canonicalStats[`${type}DamageMin`] = minimum;
    if (maximum !== undefined) canonicalStats[`${type}DamageMax`] = maximum;
  }
  const itemLines = [...itemModifierLines(item.implicit), ...itemModifierLines(item.explicit),
    ...itemModifierLines(item.implicitMods), ...itemModifierLines(item.explicitMods)];
  const normalized = normalizedModifiers(item.modifiers, 'weapon-profile', []);
  const splitLines = item.implicit !== undefined || item.explicit !== undefined || item.implicitMods !== undefined || item.explicitMods !== undefined;
  const itemModifierRows = splitLines ? itemLines : [...itemLines, ...itemModifierLines(item.modifiers)];
  const lineRolls = itemModifierRows.flatMap(line => {
    const increased = line.text.match(/^(\d+)% increased (Physical|Fire|Cold|Lightning|Chaos) Damage$/i);
    return increased ? [{ stat: `${increased[2]!.toLowerCase()}Damage`, kind: 'INC', value: Number(increased[1]) }] : [];
  });
  const itemLocalModifiers = normalized.filter(modifier => modifier.scope !== 'global' &&
    (modifier.stat.endsWith('Damage') || modifier.stat === 'attackSpeed' || modifier.stat === 'critChance' || modifier.stat === 'accuracy') &&
    !lineRolls.some(line => line.stat === modifier.stat && line.kind === modifier.kind && line.value === modifier.value))
    .map(modifier => ({ ...modifier, scope: 'local' as const }));
  const alreadyRolled = source.alreadyRolled === true || source.rolled === true || item.alreadyRolled === true || item.rolled === true;
  const attackTimeMs = numberFrom(source, ['attackTimeMs', 'attack_time', 'attackTime']);
  const importedAttackRate = numberFrom(source, ['attackRate', 'attacksPerSecond', 'baseAttackRate']);
  const displayedSeconds = attackTimeMs === undefined ? undefined : attackTimeMs > 20 ? attackTimeMs / 1000 : attackTimeMs;
  const baseRate = displayedSeconds !== undefined && displayedSeconds > 0 ? Math.round(100 / displayedSeconds) / 100 : undefined;
  const critRaw = numberFrom(source, ['baseCritChancePercent', 'baseCritChance', 'criticalStrikeChance', 'critical_strike_chance', 'critChance']);
  const baseCrit = source.critical_strike_chance === critRaw && critRaw !== undefined && critRaw > 100 ? critRaw / 100 : critRaw;
  const accuracy = numberFrom(source, ['accuracy', 'baseAccuracy']);
  if (baseRate !== undefined && baseRate > 0) canonicalStats.attackTimeSeconds = 1 / baseRate;
  if (baseCrit !== undefined) canonicalStats.baseCritChancePercent = baseCrit;
  if (accuracy !== undefined) canonicalStats.accuracy = accuracy;
  const resolved = resolvePoe2Item({
    sourceId: 'weapon-profile', slot: 'main-hand',
    alreadyRolled,
    quality: ordinaryItemQuality(source),
    baseStats: canonicalStats,
    modifiers: itemLocalModifiers,
    explicit: itemModifierRows,
  });
  if (Object.keys(resolved.damage).length) profile.damage = resolved.damage;
  if (alreadyRolled && importedAttackRate !== undefined && importedAttackRate > 0) {
    profile.baseTime = 1 / (Math.round(importedAttackRate * 100) / 100);
  } else if (resolved.attackTimeSeconds !== undefined) profile.baseTime = resolved.attackTimeSeconds;
  const crit = resolved.criticalChancePercent;
  if (crit !== undefined && crit >= 0 && crit <= 100) profile.baseCritChance = crit;
  const resolvedAccuracy = finite(canonicalStats.accuracy);
  if (resolvedAccuracy !== undefined && resolvedAccuracy >= 0) profile.accuracy = resolvedAccuracy;
  const baseId = stringValue(item.baseId) ?? stringValue(item.itemId) ?? stringValue(item.id);
  const catalog = baseId ? lookupRows(data?.items, ['bases', 'items'], baseId) : undefined;
  const baseAccuracyStats = catalog ? record(catalog.baseStats) : !alreadyRolled ? record(item.baseStats) : undefined;
  if ((catalog || baseAccuracyStats) && !resolved.diagnostics.some(message => /accuracy/i.test(message))) {
    const baseAccuracy = numberFrom(baseAccuracyStats, ['accuracy', 'baseAccuracy']) ?? 0;
    profile.weaponBaseAccuracy = baseAccuracy + resolved.modifiers
      .filter(mod => mod.stat === 'accuracy' && mod.kind === 'BASE' && mod.scope !== 'global')
      .reduce((sum, mod) => sum + mod.value, 0);
  }
  return profile;
}

function selectedLinesHaveWeaponOverride(set: JsonRecord | undefined, row: JsonRecord | undefined): boolean {
  const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
    ...(Array.isArray(row?.statLines) ? row.statLines : [])];
  return lines.some(line => Array.isArray(record(line)?.sourceIds) &&
    (record(line)!.sourceIds as unknown[]).some(id => typeof id === 'string' &&
      /^(?:main|off)_hand_weapon_(?:minimum|maximum)_/.test(id)));
}

function shieldAttackDamage(
  row: JsonRecord,
  offHand: JsonRecord | undefined,
  data: Poe2CalculationData | undefined,
): Poe2DamageRange | undefined {
  const base = record(row.basePhysicalOffHand);
  const per = record(row.shieldPhysicalPerInterval);
  const baseMin = finite(base?.min);
  const baseMax = finite(base?.max);
  const min = finite(per?.min);
  const max = finite(per?.max);
  const ids = Array.isArray(per?.ids) ? per.ids.filter((id): id is string => typeof id === 'string') : [];
  if (!offHand || baseMin === undefined || baseMax === undefined || min === undefined || max === undefined) return undefined;
  const rule = shieldDamageRule(ids, { min, max });
  if (!rule) return undefined;
  const baseId = stringValue(offHand.baseId) ?? stringValue(offHand.itemId) ?? stringValue(offHand.id);
  const pinnedBase = baseId ? lookupRows(data?.items, ['bases'], baseId) : undefined;
  const itemClass = stringValue(pinnedBase?.itemClass) ?? stringValue(offHand.itemClass);
  if (!['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(itemClass ?? '')) return undefined;
  const sources: Poe2ModifierSource[] = [];
  addItemSource(sources, 'shield-profile', offHand, data);
  const source = sources[0];
  const armour = source?.modifiers.find(modifier => modifier.id === 'shield-profile:resolved:armour')?.value;
  const evasion = source?.modifiers.find(modifier => modifier.id === 'shield-profile:resolved:evasion')?.value;
  // A pinned base's absent defence is zero. Custom items must supply the
  // required defence explicitly.
  const knownBase = !!record(pinnedBase?.baseStats);
  return resolveShieldPhysicalDamage({ min: baseMin, max: baseMax }, rule, {
    armour: armour ?? (knownBase ? 0 : undefined),
    evasion: evasion ?? (knownBase ? 0 : undefined),
  });
}

function skillInput(
  group: JsonRecord,
  definition: JsonRecord | undefined,
  weapon: JsonRecord | undefined,
  characterStats: JsonRecord,
  data: Poe2CalculationData | undefined,
  unsupported: string[],
  singleWeapon?: boolean,
  offHand?: JsonRecord,
): Poe2CalculationInput['skill'] | undefined {
  const nestedDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const requestedDefinition = stringValue(group.skillDefinitionId);
  if (!requestedDefinition && nestedDefinitions.length > 1 &&
      nestedDefinitions.filter(entry => entry.primary === true).length !== 1) {
    unsupported.push('Selected skill definition is ambiguous; choose an exact granted skill.');
    return undefined;
  }
  const nested = (requestedDefinition ? nestedDefinitions.find(entry => entry.id === requestedDefinition) : undefined) ??
    nestedDefinitions.find(entry => entry.primary === true) ?? nestedDefinitions[0] ?? definition;
  if (requestedDefinition && !nestedDefinitions.some(entry => entry.id === requestedDefinition)) {
    unsupported.push(`Selected skill definition ${requestedDefinition} is absent from the pinned record.`);
    return undefined;
  }
  const pinnedStatSets = Array.isArray(nested?.statSets) && nested.statSets.length > 0;
  if (pinnedStatSets && (record(group.calculation) || group.damage !== undefined || group.baseTime !== undefined)) {
    unsupported.push('Selected skill caller calculation overrides are unsupported for a pinned skill stat set.');
  }
  const calculation = pinnedStatSets ? {} :
    record(group.calculation) ?? record(nested?.calculation) ?? record(definition?.calculation) ?? {};
  const calculationLevelRows = Array.isArray(calculation.levels)
    ? calculation.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry))
    : [];
  const statSets = Array.isArray(nested?.statSets)
    ? nested.statSets.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
  const directBuildCalculation = Object.keys(calculation).length > 0 && !statSets.length && !calculationLevelRows.length;
  const selectedLevel = finite(group.level) ?? (directBuildCalculation ? 1 : undefined);
  if (selectedLevel === undefined || !Number.isInteger(selectedLevel) || selectedLevel < 1) {
    unsupported.push('Selected skill level is missing or invalid; no level fallback was used.');
    return undefined;
  }
  const requestedSet = stringValue(group.statSetId);
  const requestedPart = finite(group.skillPart);
  if (!requestedSet && requestedPart === undefined && statSets.length > 1) {
    unsupported.push('Selected skill part is ambiguous; choose an exact stat set.');
    return undefined;
  }
  const statSet = requestedSet
    ? statSets.find(entry => entry.id === requestedSet)
    : statSets[requestedPart === undefined ? 0 : Math.trunc(requestedPart) - 1];
  if (requestedSet && !statSet) {
    unsupported.push(`Selected skill stat set ${requestedSet} is absent from the pinned record.`);
    return undefined;
  }
  if (requestedPart !== undefined && (!Number.isInteger(requestedPart) || requestedPart < 1 || requestedPart > statSets.length)) {
    unsupported.push(`Selected skill part ${requestedPart} has no pinned stat set.`);
    return undefined;
  }
  if (requestedSet && requestedPart !== undefined && statSets[requestedPart - 1] !== statSet) {
    unsupported.push('Selected skill part and stat set do not identify the same source record.');
    return undefined;
  }
  const levelRows = Array.isArray(statSet?.levels) ? statSet.levels.map(record).filter((entry): entry is JsonRecord => Boolean(entry)) : [];
  const levelRow = levelRows.find(row => row.level === selectedLevel);
  const levelCalculation = calculationLevelRows.find(row => row.level === selectedLevel);
  if ((statSets.length && !levelRow) || (calculationLevelRows.length && !levelCalculation)) {
    unsupported.push(`Selected skill level ${selectedLevel} is absent from its pinned stat set.`);
    return undefined;
  }
  const baseStats = { ...characterStats, ...(record(definition?.baseStats) ?? {}) };
  const profile = weaponProfile(weapon, data);
  const spellDamage = activeSpellDamage(levelRow, statSet);
  unsupported.push(...spellDamage.issues);
  const damage = numericRanges(levelRow?.damage) ?? numericRanges(levelCalculation?.damage) ??
    numericRanges(calculation.damage) ?? (!pinnedStatSets ? numericRanges(group.damage) : undefined) ??
    (Object.keys(spellDamage.damage).length ? spellDamage.damage : skillDamageFromLines(levelRow?.statLines, selectedLevel));
  const types = Array.isArray(nested?.types) ? nested.types.filter((value): value is string => typeof value === 'string') : [];
  const description = stringValue(nested?.description) ?? stringValue(definition?.description) ?? '';
  if (/\b(?:series of (?:spinning )?strikes|strikes? \d+ (?:additional )?times|repeatedly strikes?)\b/i.test(description)) {
    unsupported.push('Selected skill describes multiple strikes; total hit multiplicity and activation timing are not normalized.');
  }
  const actorUnsupported = types.find(type => /^(?:Minion|Totem|Trap|Mine|Triggered|Meta|Buff|Persistent|OngoingSkill)$/i.test(type));
  if (actorUnsupported) {
    unsupported.push(`${actorUnsupported} skill actors/deliveries are outside the player hit model.`);
    return undefined;
  }
  if (!statSet && types.some(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type))) {
    unsupported.push(`Selected skill has unsupported delivery/repetition tags (${types.filter(type => /^(?:Projectile|ProjectilesFromUser|Multicastable|Repeatable|Channel|DamageOverTime|Duration)$/i.test(type)).join(', ')}); calculated hit is one supported hit only.`);
  }
  const hasAttack = types.some(type => /^Attack$/i.test(type));
  const hasSpell = types.some(type => /^Spell$/i.test(type));
  const explicitKind = calculation.kind === 'attack' || calculation.kind === 'spell' ? calculation.kind : undefined;
  if (!explicitKind && hasAttack === hasSpell) {
    unsupported.push(hasAttack ? 'Skill is tagged as both attack and spell; its actor is ambiguous.'
      : 'Pinned skill data does not identify an attack or spell actor.');
    return undefined;
  }
  const kind = explicitKind ?? (hasSpell ? 'spell' : 'attack');
  const shieldSource = kind === 'attack' &&
    (levelRow?.basePhysicalOffHand !== undefined || levelRow?.shieldPhysicalPerInterval !== undefined);
  const weaponSource = kind === 'attack' && (!pinnedStatSets ||
    (!types.some(type => ['NonWeaponAttack', 'ShieldSkill', 'Shapeshift', 'Concoction'].includes(type)) &&
      !selectedLinesHaveWeaponOverride(statSet, levelRow)));
  const directTime = numberFrom(levelCalculation, ['baseTime', 'attackTime', 'castTime']) ??
    numberFrom(calculation, ['baseTime', 'attackTime', 'castTime']) ??
    (directBuildCalculation ? numberFrom(group, ['baseTime']) : undefined);
  const castTimeMs = finite(nested?.castTimeMs);
  const castAddition = kind === 'spell' && statSet && levelRow ? additiveSpellCastTimeSeconds(statSet, levelRow) : undefined;
  const selectedLines = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : [])];
  const hasCastAddition = selectedLines.some(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) && ids.includes('base_spell_cast_time_ms');
  });
  const sourceBaseTime = directTime ?? (kind === 'spell' && castTimeMs !== undefined && castTimeMs > 0
    ? hasCastAddition && castAddition === undefined ? undefined : castTimeMs / 1000 + (castAddition ?? 0)
    : weaponSource ? profile.baseTime : undefined);
  const baseAttackSpeedModifier = numberFrom(levelRow, ['attackSpeedModifier']);
  const supplementarySpeed = kind === 'attack' && statSet && levelRow
    ? selectedSupplementaryAttackSpeed(statSet, levelRow) : undefined;
  const attackSpeedModifier = supplementarySpeed === undefined ? baseAttackSpeedModifier
    : supplementarySpeed === null ? undefined
      : combineAttackSpeedFactors(baseAttackSpeedModifier ?? 0, supplementarySpeed);
  const additionalAttackTime = numberFrom(levelRow, ['additionalAttackTime']);
  const sourceIds = [...(Array.isArray(statSet?.staticLines) ? statSet.staticLines : []),
    ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : [])]
    .flatMap(line => Array.isArray(record(line)?.sourceIds)
      ? (record(line)!.sourceIds as unknown[]).filter((id): id is string => typeof id === 'string') : []);
  const defaultStrike = kind === 'attack' &&
    isDefaultMeleeStrike(stringValue(definition?.id), types, sourceIds, singleWeapon);
  const defaultProjectile = kind === 'attack' && singleWeapon === true
    ? defaultProjectileAttack(stringValue(definition?.id), types, sourceIds) : undefined;
  // Pinned PoB2 CalcOffence first scales the weapon AttackRate by the skill
  // speed modifier, converts that rate back to time, then adds additional
  // attack time divided by the same factor. The net action-time increment is
  // therefore the source weapon time plus the exact additionalAttackTime.
  const attackTiming = kind === 'attack' && directTime === undefined
    ? resolveAttackTiming(sourceBaseTime, additionalAttackTime ?? (defaultStrike || defaultProjectile ? 0 : undefined), attackSpeedModifier) : undefined;
  const baseTime = supplementarySpeed === null || (supplementarySpeed !== undefined && attackSpeedModifier === undefined)
    ? undefined : kind === 'attack' && directTime === undefined
    ? attackTiming?.baseTime ?? (!pinnedStatSets ? sourceBaseTime : undefined) : sourceBaseTime;
  const multiplier = numberFrom(levelRow, ['damageMultiplier']) ?? numberFrom(levelCalculation, ['damageMultiplier']);
  const damageEffectiveness = numberFrom(levelRow, ['damageEffectiveness']) ??
    numberFrom(levelCalculation, ['damageEffectiveness']) ?? numberFrom(calculation, ['damageEffectiveness']) ??
    (multiplier !== undefined ? multiplier / 100 : defaultStrike || defaultProjectile ? 1 : undefined);
  const shieldDamage = shieldSource && levelRow ? shieldAttackDamage(levelRow, offHand, data) : undefined;
  if (shieldSource && !shieldDamage) unsupported.push('Selected shield attack requires a verified equipped shield and exact source damage.');
  const weaponDamage = damageEffectiveness === undefined ? undefined : shieldSource
    ? shieldDamage ? { physical: shieldDamage } : undefined
    : weaponSource ? profile.damage : undefined;
  if ((!damage || !Object.keys(damage).length) && (!weaponDamage || !Object.keys(weaponDamage).length)) {
    unsupported.push(`Selected level ${selectedLevel} has no normalized hit damage range.`);
    return undefined;
  }
  const id = stringValue(group.skillId) ?? stringValue(group.id) ?? 'selected-skill';
  const sourceCritChance = numberFrom(levelRow, ['baseCritChance', 'critChance']) ?? numberFrom(levelCalculation, ['baseCritChance', 'critChance']) ??
    numberFrom(calculation, ['baseCritChance', 'critChance']) ??
    (!pinnedStatSets ? numberFrom(nested, ['baseCritChance', 'critChance', 'criticalStrikeChance']) : undefined) ??
    (weaponSource ? profile.baseCritChance : undefined);
  const baseCritChance = sourceCritChance !== undefined && sourceCritChance >= 0 && sourceCritChance <= 100
    ? sourceCritChance : undefined;
  const intrinsicConversion = kind === 'attack' ? selectedIntrinsicPhysicalConversion(selectedLines) : undefined;
  const critMultiplier = numberFrom(levelRow, ['critMultiplier']) ?? numberFrom(calculation, ['critMultiplier']) ?? numberFrom(nested, ['critMultiplier']);
  const accuracy = numberFrom(calculation, ['accuracy']) ?? (!pinnedStatSets ? numberFrom(nested, ['accuracy']) : undefined) ??
    (weaponSource ? profile.accuracy : undefined);
  return {
    id,
    ...(stringValue(nested?.id) ? { skillDefinitionId: stringValue(nested?.id) } : {}),
    ...(stringValue(statSet?.id) ? { statSetId: stringValue(statSet?.id) } : {}),
    name: stringValue(group.name) ?? stringValue(definition?.name) ?? stringValue(nested?.displayName),
    kind,
    mechanicProfile: skillMechanicProfile(nested, statSet, levelRow, selectedLevel, kind, singleWeapon, stringValue(definition?.id), !!shieldDamage),
    damage: damage ?? {},
    ...(weaponDamage ? { weaponDamage } : {}),
    ...(damageEffectiveness !== undefined ? { damageEffectiveness } : {}),
    ...(intrinsicConversion ? { intrinsicPhysicalConversion: intrinsicConversion } : {}),
    ...(baseTime !== undefined && baseTime > 0 ? { baseTime } : {}),
    ...(attackSpeedModifier !== undefined ? { baseSpeedModifier: attackSpeedModifier } : {}),
    ...(statSet ? { skillPart: statSets.indexOf(statSet) + 1 }
      : requestedPart !== undefined ? { skillPart: requestedPart } : {}),
    ...(baseCritChance !== undefined ? { baseCritChance } : {}),
    ...(critMultiplier !== undefined ? { critMultiplier } : {}),
    ...(accuracy !== undefined ? { accuracy } : {}),
    ...(weaponSource && singleWeapon === true && profile.weaponBaseAccuracy !== undefined
      ? { weaponBaseAccuracy: profile.weaponBaseAccuracy } : {}),
  };
}

// Source effect identities establish meaning, rather than naming approved support gems
// or captured link combinations. Unknown, composite, and conditional effects stay open.
const reviewedSupportEffects: Readonly<Record<string, readonly [Poe2Stat, Poe2Modifier['kind']] | 'movement-only' | 'skill-speed' | 'element-pair'>> = {
  'support_melee_physical_damage_+%_final': ['physicalDamage', 'MORE'],
  'support_melee_physical_damage_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_deliberation_damage_+%_final': ['damage', 'MORE'],
  'support_deliberation_movement_speed_penalty_+%_final_while_performing_action': 'movement-only',
  'support_additional_accurary_rating_+%_final': ['accuracy', 'MORE'],
  'support_pinpoint_critical_strike_chance_+%_final': ['critChance', 'MORE'],
  'support_pinpoint_critical_strike_multiplier_+%_final': ['critMultiplier', 'MORE'],
  'base_critical_strike_multiplier_+': ['critMultiplier', 'INC'],
  'support_critical_damage_critical_strike_chance_+%_final': ['critChance', 'MORE'],
  'support_slow_cast_cast_speed_+%_final': ['castSpeed', 'MORE'],
  'support_slow_cast_spell_damage_+%_final': ['damage', 'MORE'],
  'support_controlled_destruction_spell_damage_+%_final': ['damage', 'MORE'],
  'support_deadly_poison_hit_damage_+%_final': ['damage', 'MORE'],
  'support_deep_cuts_hit_damage_+%_final': ['damage', 'MORE'],
  'support_wall_fortress_hit_damage_+%_final': ['damage', 'MORE'],
  'support_faster_attacks_damage_+%_final': ['damage', 'MORE'],
  'support_hourglass_damage_+%_final': ['damage', 'MORE'],
  'support_multiple_damage_+%_final': ['damage', 'MORE'],
  'support_meginord_damage_+%_final': ['damage', 'MORE'],
  'support_gem_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_overextend_critical_strike_multiplier_+%_final': ['critMultiplier', 'MORE'],
  'support_ancestral_call_damage_+%_final': ['damage', 'MORE'],
  'support_nova_projectiles_damage_+%_final': ['damage', 'MORE'],
  'support_combo_finisher_damage_+%_final': ['damage', 'MORE'],
  'support_deadly_heralds_damage_+%_final': ['damage', 'MORE'],
  'support_decay_damage_+%_final': ['damage', 'MORE'],
  'support_echoing_cry_damage_+%_final': ['damage', 'MORE'],
  'support_attack_skills_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_steel_infusion_elemental_damage_+%_final': ['elementalDamage', 'MORE'],
  'support_brutality_physical_damage_+%_final': ['physicalDamage', 'MORE'],
  'support_additional_fissures_damage_+%_final': ['damage', 'MORE'],
  'support_clustertrap_damage_+%_final': ['damage', 'MORE'],
  'support_spell_cascade_damage_+%_final': ['damage', 'MORE'],
  'support_multicast_cast_speed_+%_final': ['castSpeed', 'MORE'],
  'support_auto_shotgun_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_auto_shotgun_damage_+%_final': ['damage', 'MORE'],
  'support_overpower_damage_+%_final': ['damage', 'MORE'],
  'support_short_fuse_damage_+%_final': ['damage', 'MORE'],
  'support_stronger_ignites_hit_damage_+%_final': ['damage', 'MORE'],
  'support_unstable_earth_damage_+%_final': ['damage', 'MORE'],
  'support_zerphis_legacy_damage_+%_final': ['damage', 'MORE'],
  'support_dual_cascade_aftershocks_attack_speed_+%_final': ['attackSpeed', 'MORE'],
  'support_crit_cooldown_crit_chance_+%_final': ['critChance', 'MORE'],
  'support_fusillade_skill_speed_+%_final': 'skill-speed',
  'support_mobile_assault_skill_speed_+%_final': 'skill-speed',
  'support_scattershot_skill_speed_+%_final': 'skill-speed',
  'support_additional_fissures_skill_speed_+%_final': 'skill-speed',
  'support_fire_and_lightning_damage_+%_final': 'element-pair',
  'support_cold_and_lightning_damage_+%_final': 'element-pair',
  'support_cold_and_fire_damage_+%_final': 'element-pair',
  'attack_speed_+%': ['attackSpeed', 'INC'],
  'base_cast_speed_+%': ['castSpeed', 'INC'],
};

function supportEffectText(text: string): string {
  return text.replace(/^Supported (?:Skills|Spells|Spell Skills)\s+(?:deal|have)\s+/i, '')
    .replace(/chance to Critically Hit$/i, 'Critical Hit Chance')
    .replace(/Elemental Attack damage$/i, 'Elemental Damage with Attacks')
    .replace(/^(.*?% (?:more|less|increased|reduced)) (?:Hit Damage|Damage with Hits)$/i, '$1 Damage');
}

function parseSupportEffect(text: string, id: string, sourceId: string): Poe2Modifier[] {
  if (reviewedSupportEffects[sourceId] === 'element-pair') {
    const pair = supportEffectText(text).match(/^([+-]?\d+(?:\.\d+)?% (?:more|less|increased|reduced)) (Fire|Cold|Lightning) and (Fire|Cold|Lightning) Damage$/i);
    if (!pair || pair[2]!.toLowerCase() === pair[3]!.toLowerCase()) return [];
    const expected = sourceId.slice('support_'.length).split('_damage_')[0];
    if ([pair[2]!, pair[3]!].map(element => element.toLowerCase()).join('_and_') !== expected) return [];
    return [pair[2]!, pair[3]!].flatMap((element, index) =>
      parsePoe2StatLine(`${pair[1]} ${element} Damage`, `${id}:${index}`));
  }
  return parsePoe2StatLine(supportEffectText(text), id);
}

export function reviewedSupportLine(value: unknown): boolean {
  const line = record(value);
  const text = stringValue(line?.text);
  const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [];
  if (!text || ids.length !== 1) return false;
  if (resolveSupportEffect(line ?? {}, 'review') !== undefined) return true;
  const id = ids[0]!;
  // A source identity and its complete translated line must agree. This
  // recognizes equivalent unconditional effects across support definitions.
  const direct = id.match(/^support_[a-z0-9_]+_(physical|fire|cold|lightning|chaos|elemental)_damage_\+%_final$/);
  const generic = /^support_[a-z0-9_]+_(?:hit_)?damage_\+%_final$/.test(id);
  const speed = id.match(/^support_[a-z0-9_]+_(attack|cast)_speed_\+%(_final)?$/);
  const critical = id.match(/^support_[a-z0-9_]+_critical_strike_(chance|multiplier)_\+%(_final)?$/);
  const rule = reviewedSupportEffects[id] ?? (direct
    ? [`${direct[1]}Damage` as Poe2Stat, 'MORE'] as const
    : generic ? ['damage', 'MORE'] as const
    : speed ? [speed[1] === 'attack' ? 'attackSpeed' : 'castSpeed', speed[2] ? 'MORE' : 'INC'] as const
    : critical ? [critical[1] === 'chance' ? 'critChance' : 'critMultiplier', critical[2] ? 'MORE' : 'INC'] as const
    : undefined);
  if (!rule) return false;
  if (rule === 'movement-only') return /movement speed/i.test(text) && !/attack speed|cast speed|damage/i.test(text);
  const parsed = parseSupportEffect(text, `review:${id}`, id);
  const sourceValue = finite(record(line?.valuesById)?.[id]);
  if (rule === 'element-pair') return sourceValue !== undefined && parsed.length === 2 &&
    parsed.every(mod => mod.kind === 'MORE' && mod.value === sourceValue) &&
    new Set(parsed.map(mod => mod.stat)).size === 2;
  if (rule === 'skill-speed') return sourceValue !== undefined && parsed.length === 2 &&
    parsed.every(mod => mod.kind === 'MORE' && mod.value === sourceValue) &&
    parsed.some(mod => mod.stat === 'attackSpeed') && parsed.some(mod => mod.stat === 'castSpeed');
  return parsed.length === 1 && parsed[0]!.stat === rule[0] && parsed[0]!.kind === rule[1] &&
    sourceValue !== undefined && parsed[0]!.value === sourceValue;
}

/** Quality is harmless to the modeled hit and reservation only when every
 * normal-quality source stat is known to affect geometry or ailment magnitude. */
export function qualityOutsideHitAndReservation(statSet: JsonRecord | undefined): boolean {
  if (!statSet || !Array.isArray(statSet.qualityLines)) return false;
  return statSet.qualityLines.every(value => {
    const ids = record(value)?.sourceIds;
    return Array.isArray(ids) && ids.length > 0 && ids.every(id => typeof id === 'string' &&
      /^(?:active_skill_base_(?:area_of_effect|tertiary_area_of_effect)_radius|active_skill_chill_effect_\+%_final|active_skill_hit_damage_freeze_multiplier_\+%_final|global_knockback|shock_effect_\+%)$/.test(id));
  });
}

/** Count only supports whose selected source and compatibility are established. */
function verifiedOtherSupportCount(group: JsonRecord, gem: JsonRecord, definition: JsonRecord,
  data: Poe2CalculationData | undefined, currentId: string): number | undefined {
  const gems = dataRows(data?.skills, ['gems']);
  const types = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  const metadata = record(group.supportMetadata) ?? {};
  const ids = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string' && record(metadata[id])?.enabled !== false) : [];
  if (!ids.includes(currentId) || new Set(ids).size !== ids.length) return undefined;
  for (const id of ids) {
    const meta = record(metadata[id]);
    const support = gems.find(row => row.id === id);
    if (!meta || meta.verified === false || !support || !Number.isInteger(meta.level) || Number(meta.level) < 1 ||
        !Number.isInteger(meta.quality) || Number(meta.quality) < 0 ||
        supportCompatibility(gem as unknown as SkillGem, support as unknown as SkillGem, types,
          stringValue(definition.id)).state !== 'eligible' ||
        (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.some(other => ids.includes(String(other))))) return undefined;
    const defs = Array.isArray(support.skillDefinitions) ? support.skillDefinitions.map(record).filter(Boolean) : [];
    const def = defs.find(row => record(row?.supportRules));
    const sets = Array.isArray(def?.statSets) ? def.statSets.map(record).filter(Boolean) : [];
    const set = stringValue(meta.statSetId) ? sets.find(row => row?.id === meta.statSetId) : sets.length === 1 ? sets[0] : undefined;
    if (!Array.isArray(set?.levels) || !set.levels.some(row => record(row)?.level === meta.level)) return undefined;
  }
  return ids.length - 1;
}

/** Resolve bonuses from enabled, compatible supports at their exact source levels. */
function supportedGemBonuses(group: JsonRecord, gem: JsonRecord | undefined, definition: JsonRecord | undefined,
  data: Poe2CalculationData | undefined): { level: number; quality: number } {
  const result = { level: 0, quality: 0 };
  if (!gem || !definition) return result;
  const gems = dataRows(data?.skills, ['gems']);
  const knownTypes = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  const ids = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : [];
  for (const id of new Set(ids)) {
    if (ids.filter(value => value === id).length !== 1) continue;
    const meta = record(record(group.supportMetadata)?.[id]);
    const support = gems.find(row => row.id === id);
    const level = finite(meta?.level);
    const quality = finite(meta?.quality);
    if (meta?.enabled === false || meta?.verified === false || !support || level === undefined ||
        !Number.isInteger(level) || level < 1 || quality === undefined || !Number.isInteger(quality) || quality < 0) continue;
    if (supportCompatibility(gem as unknown as SkillGem, support as unknown as SkillGem, knownTypes,
      stringValue(definition.id)).state !== 'eligible') continue;
    const defs = Array.isArray(support.skillDefinitions)
      ? support.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const def = defs.find(row => record(row.supportRules)) ?? (defs.length === 1 ? defs[0] : undefined);
    const sets = Array.isArray(def?.statSets)
      ? def.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(meta?.statSetId), undefined);
    const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === level) : undefined;
    if (!row) continue;
    const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
      ...(Array.isArray(row.statLines) ? row.statLines : [])];
    const otherSupportCount = verifiedOtherSupportCount(group, gem, definition, data, id);
    for (const value of lines) {
      const line = record(value);
      if (!line) continue;
      result.level += resolveConditionalSupportedGemLevelBonus(line, otherSupportCount) ?? 0;
      result.quality += resolveSupportedGemQualityBonus(line) ?? 0;
    }
  }
  return result;
}

/** Normal gem quality uses thousandths of a stat per quality point in
 * RePoE. Truncate the product as the pinned reference does before applying
 * the resulting stat. Unknown translations remain unresolved. */
function skillQualityModifiers(statSet: JsonRecord | undefined, quality: number, skillId: string):
  { complete: boolean; modifiers: Poe2Modifier[] } {
  if (quality === 0) return { complete: true, modifiers: [] };
  if (!statSet || !Array.isArray(statSet.qualityLines)) return { complete: false, modifiers: [] };
  const modifiers: Poe2Modifier[] = [];
  let complete = true;
  for (const [index, value] of statSet.qualityLines.entries()) {
    const line = record(value);
    if (line && resolveQualityReservationEfficiency(line, quality) !== undefined) continue;
    const effect = line && resolveQualityHitEffect(line, quality);
    if (effect) {
      modifiers.push({ ...makeModifier(`quality:${skillId}:${index}`, effect.stat, effect.kind, effect.value),
        scope: 'global', skillId });
    } else if (!qualityOutsideHitAndReservation({ qualityLines: [value] })) complete = false;
  }
  return { complete, modifiers };
}

function adaptSkills(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  sources: Poe2ModifierSource[],
  warnings: string[],
  activeWeaponSet: number,
): Poe2CalculationInput['skill'] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const roots = dataRows(data?.skills, ['gems']);
  // Persistent skill effects may alter the selected hit even when the group
  // is not selected. Keep unmodeled buffs out of eligible offence results.
  for (const [index, group] of groups.entries()) {
    if (group.enabled === false || (finite(group.weaponSet) ?? 1) !== activeWeaponSet) continue;
    const gem = roots.find(row => row.id === stringValue(group.skillId));
    const defs = Array.isArray(gem?.skillDefinitions)
      ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requested = stringValue(group.skillDefinitionId);
    const def = requested ? defs.find(row => row.id === requested)
      : defs.find(row => row.primary === true) ?? (defs.length === 1 ? defs[0] : undefined);
    const types = Array.isArray(def?.types) ? def.types : [];
    const hasReservation = Array.isArray(def?.statSets) && def.statSets.some(set => {
      const levels = record(set)?.levels;
      return Array.isArray(levels) && levels.some(row => record(record(row)?.reservations)?.spirit !== undefined);
    });
    if (!(gem?.gemType === 'spirit' && !types.length) && !hasReservation &&
        !types.some(type => ['Persistent', 'HasReservation', 'OngoingSkill'].includes(String(type)))) continue;
    const sets = Array.isArray(def?.statSets) ? def.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const set = resolveStatSet(sets, stringValue(group.statSetId), finite(group.skillPart));
    const level = finite(group.level);
    const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === level) : undefined;
    const lines = [...(Array.isArray(set?.staticLines) ? set.staticLines : []),
      ...(Array.isArray(row?.statLines) ? row.statLines : []),
      ...(Number(group.quality) > 0 && Array.isArray(set?.qualityLines) ? set.qualityLines : [])];
    const domains = new Set<Poe2IssueDomain>();
    let unknownScope = false;
    for (const line of lines.map(record)) {
      const text = stringValue(line?.text) ?? '';
      const ids = Array.isArray(line?.sourceIds) ? line.sourceIds.join(' ') : '';
      const terms = text + ' ' + ids.replaceAll('_', ' ');
      // These source effects trigger secondary hits or apply Withered. They
      // do not change the reservation cost of the persistent skill itself.
      if (/^(?:display_herald_of_ice_behaviour|herald_of_thunder_storm_max_hits|skill_withering_presence_frequency_ms|herald_of_ash_overkill_threshold_%)$/.test(ids)) {
        domains.add('offence');
        continue;
      }
      if (/\b(?:damage|critical|accuracy|attack speed|cast speed)\b/i.test(terms)) domains.add('offence');
      if (/\bstrength\b/i.test(terms)) domains.add('strength');
      if (/\bdexterity\b/i.test(terms)) domains.add('dexterity');
      if (/\bintelligence\b/i.test(terms)) domains.add('intelligence');
      if (/\battributes?\b/i.test(terms)) {
        domains.add('strength'); domains.add('dexterity'); domains.add('intelligence');
      }
      if (/\blife\b/i.test(terms)) domains.add('life');
      if (/\bmana\b/i.test(terms)) domains.add('mana');
      if (/\bspirit\b/i.test(terms)) domains.add('spirit');
      if (/\barmou?r\b/i.test(terms)) domains.add('armour');
      if (/\bevasion\b/i.test(terms)) domains.add('evasion');
      if (/\benergy shield\b/i.test(terms)) domains.add('energyShield');
      if (/\bresistances?\b/i.test(terms)) domains.add('resistance');
      if (!/\b(?:damage|critical|accuracy|attack speed|cast speed|strength|dexterity|intelligence|attributes?|life|mana|spirit|armou?r|evasion|energy shield|resistances?)\b/i.test(terms) &&
          !/^(?:base_skill_effect_duration|active_skill_base_area_of_effect_radius|global_knockback)$/.test(ids))
        unknownScope = true;
    }
    const linkedSupports = Array.isArray(group.supports) && group.supports.some(supportId => {
      const meta = record(record(group.supportMetadata)?.[String(supportId)]);
      if (meta?.enabled === false) return false;
      const support = roots.find(root => root.id === supportId);
      const definitions = Array.isArray(support?.skillDefinitions)
        ? support.skillDefinitions.map(record).filter((entry): entry is JsonRecord => !!entry) : [];
      const definition = definitions.find(entry => entry.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
      const sets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter((entry): entry is JsonRecord => !!entry) : [];
      const set = resolveStatSet(sets, stringValue(meta?.statSetId), undefined);
      const row = Array.isArray(set?.levels) ? set.levels.map(record).find(entry => entry?.level === meta?.level) : undefined;
      if (!set || !row || meta?.quality !== 0) return true;
      const lines = [...(Array.isArray(set.staticLines) ? set.staticLines : []),
        ...(Array.isArray(row.statLines) ? row.statLines : [])].map(record);
      // This support changes reservation, without changing maximum Life or player hit damage.
      return !lines.length || !lines.every(line => Array.isArray(line?.sourceIds) &&
        line.sourceIds.length === 1 && line.sourceIds[0] === 'skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit' &&
        Number.isFinite(record(line.valuesById)?.['skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit']));
    });
    if (domains.size || unknownScope || linkedSupports || !set || !row) {
      const effect = `Persistent skill ${stringValue(gem?.name) ?? stringValue(group.skillId) ?? index} has unresolved effects.`;
      addSource(sources, `persistent-effects:${stringValue(group.groupId) ?? index}`, 'skill', [], [],
        [{ effect, domains: unknownScope || linkedSupports || !set || !row ? [] : [...domains] }]);
    }
  }
  const selected = groups.find(row => row.selected === true && (row.weaponSet === undefined || row.weaponSet === activeWeaponSet));
  if (!selected) {
    if (groups.length) warnings.push('No skill group is selected for the active weapon set.');
    return undefined;
  }
  if (selected.enabled === false) {
    warnings.push('The selected skill group is disabled.');
    return undefined;
  }
  const id = stringValue(selected.skillId) ?? stringValue(selected.id) ?? '';
  const definitions = skillDefinitions(data);
  const definition = definitions.get(id);
  const weapon = selectedWeaponItems(build, activeWeaponSet).find(([slot]) => slot === 'main-hand')?.[1] ??
    record(record(characterClasses(data).find(row => row.name === build.className)?.baseStats)?.unarmed);
  const characterStats = record(build.baseStats) ?? record(build.stats) ?? {};
  const unsupported: string[] = [];
  const gemDefinitions = Array.isArray(definition?.skillDefinitions)
    ? definition.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requestedDefinition = stringValue(selected.skillDefinitionId);
  const selectedDefinition = requestedDefinition ? gemDefinitions.find(row => row.id === requestedDefinition)
    : gemDefinitions.find(row => row.primary === true) ?? (gemDefinitions.length === 1 ? gemDefinitions[0] : undefined);
  const supportBonuses = supportedGemBonuses(selected, roots.find(row => row.id === id), selectedDefinition, data);
  let qualityModifiers: Poe2Modifier[] = [];
  if (definition) {
    const quality = finite(selected.quality);
    if (quality === undefined || !Number.isInteger(quality) || quality < 0) {
      unsupported.push('Selected skill quality is missing or invalid; quality effects are unresolved.');
    } else {
      const set = Array.isArray(selectedDefinition?.statSets)
        ? resolveStatSet(selectedDefinition.statSets.map(record).filter((row): row is JsonRecord => !!row),
          stringValue(selected.statSetId), finite(selected.skillPart))
        : undefined;
      const result = skillQualityModifiers(set, quality + supportBonuses.quality, id);
      qualityModifiers = result.modifiers;
      if (!result.complete) unsupported.push('Selected skill quality effects are not normalized.');
    }
  }
  if (qualityModifiers.length) addSource(sources, `quality:${id}`, 'skill', qualityModifiers, []);
  const singleWeapon = singleWeaponForProfile(selectedWeaponItems(build, activeWeaponSet), data);
  const gemBonus = equippedGemLevelBonus(build, activeWeaponSet, selectedDefinition,
    record(definition?.requirementWeights), definition);
  const treeGemBonus = passiveGemLevelBonus(build, data, activeWeaponSet, definition);
  if (!gemBonus.known || !treeGemBonus.known) unsupported.push('Equipped or passive skill level modifiers or their skill applicability are unresolved.');
  const savedLevel = finite(selected.level);
  const effectiveSelected = savedLevel === undefined || !gemBonus.known || !treeGemBonus.known ? selected :
    { ...selected, level: savedLevel + gemBonus.bonus + treeGemBonus.bonus + supportBonuses.level };
  const offHand = selectedWeaponItems(build, activeWeaponSet).find(([slot]) => slot === 'off-hand')?.[1];
  const skill = skillInput(effectiveSelected, definition, weapon, characterStats, data, unsupported, singleWeapon, offHand);
  if (!definition && !record(selected.calculation)) unsupported.push(`Selected skill ${id || '(missing ID)'} is absent from the loaded skill snapshot.`);
  if (!skill && !unsupported.length) unsupported.push(`No normalized base damage and action time are available for ${stringValue(selected.name) ?? id}; offence is suppressed.`);
  const supportIds = Array.isArray(selected.supports)
    ? selected.supports.filter((support): support is string => typeof support === 'string')
    : [];
  const verifiedSupports = new Set<string>();
  const activeGem = roots.find(row => row.id === id);
  const activeSkillDefinitions = Array.isArray(activeGem?.skillDefinitions)
    ? activeGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => Boolean(row)) : [];
  const activeDefinition = requestedDefinition
    ? activeSkillDefinitions.find(row => row.id === requestedDefinition)
    : activeSkillDefinitions.find(row => row.primary === true) ??
      (activeSkillDefinitions.length === 1 ? activeSkillDefinitions[0] : undefined);
  const types = Array.isArray(activeDefinition?.types)
    ? activeDefinition!.types.filter((type): type is string => typeof type === 'string') : [];
  for (const supportId of supportIds) {
    const otherSupportCount = activeGem && activeDefinition
      ? verifiedOtherSupportCount(selected, activeGem, activeDefinition, data, supportId) : undefined;
    const metadata = record(record(selected.supportMetadata)?.[supportId]);
    if (metadata?.enabled === false) continue;
    if (metadata?.verified === false) { unsupported.push(`Support ${supportId} compatibility is unverified; its effects are not calculated.`); continue; }
    const support = definitions.get(supportId);
    if (!support) {
      unsupported.push(`Support ${supportId} is not present in the loaded gem snapshot.`);
      continue;
    }
    if (metadata?.level === undefined || !Number.isInteger(metadata.level) || Number(metadata.level) < 1) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} has no selected level; no level fallback was used.`);
      continue;
    }
    const supportQuality = finite(metadata.quality);
    if (supportQuality === undefined || !Number.isInteger(supportQuality) || supportQuality < 0) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality is missing or invalid.`);
    }
    const root = roots.find(row => row.id === supportId);
    const supportDef = (Array.isArray(root?.skillDefinitions) ? root!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [])
      .find(row => record(row.supportRules) !== undefined) ??
      (Array.isArray(root?.skillDefinitions) ? record(root!.skillDefinitions[0]) : undefined);
    if (!root || !supportDef || !activeGem) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} eligibility is not source-resolved.`);
      continue;
    }
    const knownSkillTypes = Array.isArray(record(data?.skills)?.skillTypes)
      ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
    const compatibility = supportCompatibility(activeGem as unknown as SkillGem, root as unknown as SkillGem, knownSkillTypes, stringValue(activeDefinition?.id));
    if (compatibility.state !== 'eligible') {
      unsupported.push(`${stringValue(support.name) ?? supportId}: ${compatibility.message}`);
      continue;
    }
    const supportSets = Array.isArray(supportDef?.statSets)
      ? supportDef!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const requestedSupportSet = stringValue(metadata.statSetId);
    const supportSet = requestedSupportSet ? supportSets.find(row => row.id === requestedSupportSet)
      : supportSets.length === 1 ? supportSets[0] : undefined;
    if (!supportSet) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} stat set is missing or ambiguous.`);
      continue;
    }
    const supportQualityResult = skillQualityModifiers(supportSet, supportQuality ?? 0, id);
    if (!supportQualityResult.complete) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} quality effects are not normalized.`);
    }
    const supportLevels = Array.isArray(supportSet?.levels)
      ? supportSet!.levels.map(record).filter((row): row is JsonRecord => !!row) : [];
    const supportLevel = supportLevels.find(row => row.level === metadata.level);
    if (!supportLevel) {
      unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} is absent from its pinned stat set.`);
      continue;
    }
    const staticLines = Array.isArray(supportSet?.staticLines) ? supportSet.staticLines : [];
    const levelLines = Array.isArray(supportLevel.statLines) ? supportLevel.statLines : [];
    const supportLines = [...staticLines, ...levelLines];
    const scopedSupportResolved = (line: unknown) => !!activeDefinition && types.length > 0 &&
      Array.isArray(activeDefinition.statSets) && activeDefinition.statSets.length === 1 &&
      !types.some(type => ['Minion', 'Totem', 'Proxy', 'DamageOverTime'].includes(type)) &&
      !(types.includes('Melee') && types.includes('Projectile')) &&
      !types.some(type => ['Duration', 'Channel'].includes(type)) &&
      resolveSupportDamageEffect(record(line) ?? {}, 'review', types) !== undefined;
    const supportMods = supportLines.flatMap((lineValue, index) => {
      const text = stringValue(record(lineValue)?.text);
      if (!text) return [];
      const bonusLine = record(lineValue) ?? {};
      if (resolveConditionalSupportedGemLevelBonus(bonusLine, otherSupportCount) !== undefined ||
          resolveSupportedGemQualityBonus(bonusLine) !== undefined || isNonHitSupportEffect(bonusLine)) return [];
      const scopedEffect = resolveSupportDamageEffect(record(lineValue) ?? {},
        `support:${supportId}:level:${metadata.level}:${index}`, types);
      if (scopedEffect !== undefined && scopedSupportResolved(lineValue)) {
        return scopedEffect.map(modifier => ({ ...modifier, skillId: id }));
      }
      if (scopedEffect !== undefined) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: selected hit delivery for ${text} is unresolved.`);
        return [];
      }
      const ordinaryEffect = resolveSupportEffect(record(lineValue) ?? {},
        `support:${supportId}:level:${metadata.level}:${index}`);
      if (ordinaryEffect !== undefined) return ordinaryEffect.map(modifier => ({ ...modifier, skillId: id }));
      // Only source-reviewed effects may contribute to the calculation.
      if (!reviewedSupportLine(lineValue)) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      const sourceId = (record(lineValue)?.sourceIds as string[])[0]!;
      if (reviewedSupportEffects[sourceId] === 'movement-only') return [];
      const effect = supportEffectText(text);
      // PoB2 distinguishes support compatibility from modifier flags. The
      // Heavy Swing support is link-compatible with Skewer, but its
      // ModFlag.Melee physical bonus does not affect the Travel hit; its
      // Attack speed penalty still applies to attacks.
      if (/\bMelee Physical Damage\b/i.test(effect) && types.includes('Travel')) return [];
      const parsed = parseSupportEffect(text, `support:${supportId}:level:${metadata.level}:${index}`, sourceId);
      if (!parsed.length) {
        unsupported.push(`${stringValue(support.name) ?? supportId}: unresolved supported effect: ${text.replace(/\s+/g, ' ').trim()}`);
        return [];
      }
      return parsed.map(modifier => ({ ...modifier, skillId: id }));
    });
    const reviewedForSelection = (line: unknown) => resolveConditionalSupportedGemLevelBonus(record(line) ?? {}, otherSupportCount) !== undefined ||
      resolveSupportedGemQualityBonus(record(line) ?? {}) !== undefined || isNonHitSupportEffect(record(line) ?? {}) || scopedSupportResolved(line) ||
      resolveSupportEffect(record(line) ?? {}, 'review') !== undefined ||
      (resolveSupportDamageEffect(record(line) ?? {}, 'review', types) === undefined && reviewedSupportLine(line));
    if (supportLines.length > 0 && supportLines.every(reviewedForSelection)) verifiedSupports.add(supportId);
    supportMods.push(...supportQualityResult.modifiers.map(mod => ({ ...mod, skillId: id, id: `support:${supportId}:${mod.id}` })));
    if (supportMods.length) addSource(sources, `support:${supportId}`, 'skill', supportMods, []);
    else if (!supportLines.every(reviewedForSelection)) unsupported.push(`Support ${stringValue(support.name) ?? supportId} level ${metadata.level} has no normalized supported hit effect.`);
    if (Array.isArray(support.incompatibleSupportIds) && support.incompatibleSupportIds.includes(id)) {
      unsupported.push(`${stringValue(support.name) ?? supportId} is marked incompatible with ${stringValue(selected.name) ?? id}.`);
    }
  }
  // These errors arise only from the hit/activation resolver. Reservation
  // resolves its own selected stat set and cost independently below.
  const hitOnly = (effect: string) => /^Selected level \d+ has no normalized hit damage range\.$/.test(effect) ||
    /^Selected (?:attack has no resolved weapon attack time|spell has no pinned cast time)\.$/.test(effect);
  const hitIssues: Poe2UnsupportedIssue[] = unsupported.filter(hitOnly)
    .map(effect => ({ effect, domains: ['offence'] }));
  addSource(sources, `skill:${id || 'selected'}`, 'skill', [], unsupported.filter(effect => !hitOnly(effect)), hitIssues);
  const enabledSupportIds = supportIds.filter(supportId => record(record(selected.supportMetadata)?.[supportId])?.enabled !== false);
  return skill ? { ...skill, supportMechanicsVerified: new Set(enabledSupportIds).size === enabledSupportIds.length &&
    enabledSupportIds.every(id => verifiedSupports.has(id)) } : skill;
}

export function reservationGroupsForBuild(
  build: Poe2CalculationBuild,
  data: Poe2CalculationData | undefined,
  activeWeaponSet: number,
): Poe2ReservationGroupInput[] {
  const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).filter((row): row is JsonRecord => !!row) : [];
  const gems = dataRows(data?.skills, ['gems']);
  const knownTypes = Array.isArray(record(data?.skills)?.skillTypes)
    ? (record(data?.skills)!.skillTypes as unknown[]).filter((type): type is string => typeof type === 'string') : [];
  return groups.filter(group => {
    const groupSet = finite(group.weaponSet) ?? 1;
    const skillId = stringValue(group.skillId) ?? stringValue(group.id);
    const gem = gems.find(row => row.id === skillId);
    const definitions = Array.isArray(gem?.skillDefinitions)
      ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const selectedId = stringValue(group.skillDefinitionId);
    const definition = selectedId ? definitions.find(row => row.id === selectedId)
      : definitions.find(row => row.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
    const types = Array.isArray(definition?.types) ? definition.types : [];
    return isPoe2ReservationInWeaponSet(groupSet, activeWeaponSet, types);
  }).map((group, index) => {
    const skillId = stringValue(group.skillId) ?? stringValue(group.id) ?? '';
    const gem = gems.find(row => row.id === skillId);
    const skillDefinitions = Array.isArray(gem?.skillDefinitions)
      ? gem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
    const selectedDefinition = stringValue(group.skillDefinitionId);
    const primary = selectedDefinition ? skillDefinitions.find(row => row.id === selectedDefinition)
      : skillDefinitions.find(row => row.primary === true) ?? (skillDefinitions.length === 1 ? skillDefinitions[0] : undefined);
    const isPersistent = gem
      ? (gem.gemType === 'spirit' && (!primary || !Array.isArray(primary.types) || !primary.types.length)) ||
        (primary ? [primary] : skillDefinitions).some(row =>
        (Array.isArray(row.types) && row.types.some(type => typeof type === 'string' &&
          /^(?:Persistent|HasReservation|OngoingSkill)$/i.test(type))) ||
        (Array.isArray(row.statSets) && row.statSets.some(set => {
          const levels = record(set)?.levels;
          return Array.isArray(levels) && levels.some(level => record(record(level)?.reservations)?.spirit !== undefined);
        })))
      : group.enabled !== false && !record(group.calculation);
    if (!isPersistent) return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`, level: Math.max(1, Math.trunc(finite(group.level) ?? 1)),
      weaponSet: activeWeaponSet, enabled: group.enabled !== false, persistent: false,
    };
    const savedLevel = finite(group.level);
    const gemBonus = equippedGemLevelBonus(build, activeWeaponSet, primary, record(gem?.requirementWeights), gem);
    const treeGemBonus = passiveGemLevelBonus(build, data, activeWeaponSet, gem);
    const supportBonuses = supportedGemBonuses(group, gem, primary, data);
    const level = savedLevel === undefined || !gemBonus.known || !treeGemBonus.known ? undefined :
      savedLevel + gemBonus.bonus + treeGemBonus.bonus + supportBonuses.level;
    const validLevel = level !== undefined && Number.isInteger(level) && level >= 1 ? level : 1;
    const unresolved: string[] = [];
    if (!gem || !primary) unresolved.push(`Gem ${skillId || '(missing ID)'} is absent from the pinned skill data.`);
    if (level === undefined || !Number.isInteger(level) || level < 1) unresolved.push('Selected persistent skill level is missing or invalid.');
    const statSets = Array.isArray(primary?.statSets) ? primary!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
    const part = finite(group.skillPart);
    const setId = stringValue(group.statSetId);
    const selectedSet = setId ? statSets.find(row => row.id === setId)
      : part !== undefined && Number.isInteger(part) && part >= 1 ? statSets[part - 1]
        : statSets.length === 1 ? statSets[0] : undefined;
    if (!selectedSet || (setId && part !== undefined && statSets[part - 1] !== selectedSet)) {
      unresolved.push('Selected persistent skill stat set or part is missing, ambiguous, or inconsistent.');
    }
    const quality = finite(group.quality);
    const effectiveQuality = (quality ?? 0) + supportBonuses.quality;
    const qualityLines = Array.isArray(selectedSet?.qualityLines) ? selectedSet.qualityLines.map(record) : [];
    const reservationQualityKnown = !!selectedSet && Array.isArray(selectedSet.qualityLines) && qualityLines.every(line =>
      !!line && (resolveQualityReservationEfficiency(line, effectiveQuality) !== undefined ||
        qualityOutsideHitAndReservation({ qualityLines: [line] })));
    const reservationEfficiency = qualityLines.reduce((sum, line) =>
      sum + (line ? resolveQualityReservationEfficiency(line, effectiveQuality) ?? 0 : 0), 0);
    if (quality === undefined || !Number.isInteger(quality) || quality < 0 ||
        (effectiveQuality > 0 && !reservationQualityKnown)) {
      unresolved.push('Persistent skill quality is missing, invalid, or not normalized.');
    }
    const levelRows = Array.isArray(selectedSet?.levels)
      ? selectedSet.levels.map(record).filter((row): row is JsonRecord => !!row) : [];
    const levelRow = levelRows.find(row => row.level === validLevel && record(row.reservations)?.spirit !== undefined);
    const baseSpirit = finite(record(levelRow?.reservations)?.spirit);
    if (baseSpirit === undefined) unresolved.push(`Level ${validLevel} Spirit reservation is unavailable in the selected gem stat set.`);
    const skillReservationLines = [
      ...(Array.isArray(selectedSet?.staticLines) ? selectedSet.staticLines : []),
      ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : []),
    ];
    for (const line of skillReservationLines) {
      const text = stringValue(record(line)?.text) ?? '';
      if (/spirit|reserv(?:e|es|ation)/i.test(text)) {
        unresolved.push(`Unresolved skill reservation effect: ${text}`);
      }
    }
    const supportRows = Array.isArray(group.supports) ? group.supports.filter((value): value is string => typeof value === 'string') : [];
    const metadata = record(group.supportMetadata) ?? {};
    const supports = supportRows.flatMap(supportId => {
      const meta = record(metadata[supportId]);
      if (meta?.enabled === false) return [];
      const supportGem = gems.find(row => row.id === supportId);
      const supportDefinitions = Array.isArray(supportGem?.skillDefinitions)
        ? supportGem!.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
      const supportDefinition = supportDefinitions.find(row => record(row.supportRules)) ?? supportDefinitions[0];
      const supportLevel = finite(meta?.level);
      const supportIssues: string[] = [];
      const quality = finite(meta?.quality);
      if (quality === undefined || !Number.isInteger(quality) || quality < 0) {
        supportIssues.push('Support quality is missing, invalid, or not normalized.');
      }
      if (!supportGem || !supportDefinition) supportIssues.push('Support source data is unavailable.');
      if (supportLevel === undefined || !Number.isInteger(supportLevel) || supportLevel < 1) {
        supportIssues.push('Support level is unspecified.');
      }
      if (supportGem && gem) {
        const compatibility = supportCompatibility(gem as unknown as SkillGem, supportGem as unknown as SkillGem, knownTypes, stringValue(primary?.id));
        if (compatibility.state !== 'eligible') supportIssues.push(compatibility.message);
      }
      const supportStatSets = Array.isArray(supportDefinition?.statSets)
        ? supportDefinition!.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
      const requestedSupportSet = stringValue(meta?.statSetId);
      const supportStatSet = requestedSupportSet ? supportStatSets.find(row => row.id === requestedSupportSet)
        : supportStatSets.length === 1 ? supportStatSets[0] : undefined;
      if (quality !== undefined && quality > 0 && !qualityOutsideHitAndReservation(supportStatSet)) {
        supportIssues.push('Support quality reservation effects are not normalized.');
      }
      if (!supportStatSet) supportIssues.push('Support stat set is missing or ambiguous.');
      const supportLevelRow = Array.isArray(supportStatSet?.levels)
        ? supportStatSet!.levels.map(record).find(row => row?.level === supportLevel) : undefined;
      if (supportLevel !== undefined && !supportLevelRow) supportIssues.push(`Level ${supportLevel} data is unavailable.`);
      const reservationLines = [
        ...(Array.isArray(supportStatSet?.staticLines) ? supportStatSet.staticLines : []),
        ...(Array.isArray(supportLevelRow?.statLines) ? supportLevelRow.statLines : []),
      ];
      const effects = resolvePoe2SpiritSupportLines(reservationLines.map(record)
        .filter((line): line is JsonRecord => !!line).map(line => ({
          sourceIds: Array.isArray(line.sourceIds) ? line.sourceIds.filter((id): id is string => typeof id === 'string') : [],
          valuesById: record(line.valuesById) as Record<string, number> | undefined,
        })));
      supportIssues.push(...(effects.unresolved ?? []));
      const recognized = new Set(['skill_reserves_X_life_permyriad_per_spirit_instead_of_spirit']);
      for (const lineValue of reservationLines) {
        const line = record(lineValue);
        const text = stringValue(line?.text) ?? '';
        const ids = Array.isArray(line?.sourceIds) ? line.sourceIds : [];
        if (ids.length && ids.every(id => typeof id === 'string' && recognized.has(id))) continue;
        if (/reserv(?:e|es|ation).*\b(?:life|mana)\b|\b(?:life|mana)\b.*reserv/i.test(text.replace(/\\n|\n/g, ' '))) {
          supportIssues.push(`Unresolved resource reservation effect: ${text}`);
          continue;
        }
        if (/spirit|reserv(?:e|es|ation)/i.test(text)) supportIssues.push(`Unresolved reservation effect: ${text}`);
      }
      const addedSpirit = effects.addedSpirit;
      const multiplier = effects.multiplier;
      return [{ id: supportId, ...(supportLevel !== undefined ? { level: supportLevel } : {}),
        ...(addedSpirit !== undefined ? { addedSpirit } : {}),
        ...(effects.lifePercentPerSpirit !== undefined ? { lifePercentPerSpirit: effects.lifePercentPerSpirit } : {}),
        ...(multiplier !== undefined ? { multiplier } : {}), ...(supportIssues.length ? { unresolved: supportIssues } : {}) }];
    });
    return {
      sourceId: `skill-group:${stringValue(group.groupId) ?? index}`,
      skillId: skillId || `unknown:${index}`,
      ...(stringValue(group.name) ? { name: stringValue(group.name) } : {}),
      level: validLevel,
      ...(stringValue(selectedSet?.id) ? { statSetId: stringValue(selectedSet?.id) } : {}),
      ...(part !== undefined ? { partId: String(part) } : {}),
      weaponSet: activeWeaponSet,
      enabled: group.enabled !== false,
      persistent: true,
      ...(Array.isArray(primary?.types) ? { skillTypes: primary.types.filter((type): type is string => typeof type === 'string') } : {}),
      ...(baseSpirit !== undefined ? { baseSpirit } : {}),
      ...(reservationEfficiency ? { reservationEfficiency } : {}),
      ...(supports.length ? { supports } : {}),
      ...(unresolved.length ? { unresolved } : {}),
    };
  });
}

function selectedBowContext(build: Poe2CalculationBuild, data: Poe2CalculationData | undefined, weaponSet: number):
  SelectedSkillContext | undefined {
  const selected = Array.isArray(build.poe2Skills) ? build.poe2Skills.map(record).find(row =>
    row?.selected === true && (finite(row.weaponSet) ?? 1) === weaponSet) : undefined;
  const id = stringValue(selected?.skillId) ?? stringValue(selected?.id);
  if (!id) return undefined;
  const gem = dataRows(data?.skills, ['gems']).find(row => row.id === id);
  const definitions = Array.isArray(gem?.skillDefinitions)
    ? gem.skillDefinitions.map(record).filter((row): row is JsonRecord => !!row) : [];
  const requested = stringValue(selected?.skillDefinitionId);
  const definition = requested ? definitions.find(row => row.id === requested)
    : definitions.find(row => row.primary === true) ?? (definitions.length === 1 ? definitions[0] : undefined);
  const types = Array.isArray(definition?.types) ? definition.types : [];
  if (!types.includes('Attack') && !types.includes('Spell')) return undefined;
  const stringTypes = types.filter((type): type is string => typeof type === 'string');
  const sets = Array.isArray(definition?.statSets) ? definition.statSets.map(record).filter((row): row is JsonRecord => !!row) : [];
  const selectedSet = resolveStatSet(sets, stringValue(selected?.statSetId), finite(selected?.skillPart));
  const level = finite(selected?.level);
  const levelRow = Array.isArray(selectedSet?.levels)
    ? selectedSet.levels.map(record).find(row => row?.level === level) : undefined;
  const sourceIds = [...(Array.isArray(selectedSet?.staticLines) ? selectedSet.staticLines : []),
    ...(Array.isArray(levelRow?.statLines) ? levelRow.statLines : [])]
    .flatMap(line => Array.isArray(record(line)?.sourceIds)
      ? (record(line)!.sourceIds as unknown[]).filter((id): id is string => typeof id === 'string') : []);
  // A mixed delivery may contain both a projectile/melee hit and an area
  // component. Its damage flag cannot be inferred from the gem tag alone.
  const mixed = types.some(type => ['Area', 'Duration', 'Travel', 'Minion', 'Totem', 'DamageOverTime', 'Channel'].includes(String(type)));
  const singleStatSet = !Array.isArray(definition?.statSets) || definition.statSets.length === 1;
  const mainHand = selectedWeaponItems(build, weaponSet).find(([slot]) => slot === 'main-hand')?.[1];
  const baseId = stringValue(mainHand?.baseId) ?? stringValue(mainHand?.itemId) ?? stringValue(mainHand?.id) ?? '';
  const base = lookupRows(data?.items, ['bases'], baseId);
  const tags = Array.isArray(base?.tags) ? base.tags : [];
  const weaponHands = types.includes('Attack') && !types.includes('Unarmed')
    ? tags.includes('onehand') ? 1 : tags.includes('twohand') ? 2 : undefined
    : undefined;
  const weaponClass = weaponHands
    ? ['flail', 'bow', 'spear', 'sword', 'dagger', 'crossbow', 'axe', 'mace', 'claw', 'warstaff', 'staff', 'wand'].find(name => tags.includes(name))
    : undefined;
  const singleStrike = isSingleMeleeStrike(stringTypes, sourceIds, true) ||
    isDefaultMeleeStrike(id, stringTypes, sourceIds, true);
  const spellArea = singleStatSet && types.includes('Spell') &&
    !types.some(type => ['Projectile', 'Duration', 'Travel', 'Minion', 'Totem', 'Channel', 'DamageOverTime'].includes(String(type)))
    ? types.includes('Area') : undefined;
  const meleeWeapon = typeof base?.itemClass === 'string'
    ? /^(?:One Hand|Two Hand) (?:Sword|Axe|Mace)$|^(?:Spear|Dagger|Claw|Warstaff|Flail|Staff)$/.test(base.itemClass)
    : undefined;
  const martialWeapon = Array.isArray(base?.tags) ? tags.includes('weapon')
    : !mainHand ? false : undefined;
  const offHand = selectedWeaponItems(build, weaponSet).find(([slot]) => slot === 'off-hand')?.[1];
  const offId = stringValue(offHand?.baseId) ?? stringValue(offHand?.itemId) ?? stringValue(offHand?.id);
  const offBase = offId ? lookupRows(data?.items, ['bases', 'items'], offId) : undefined;
  const offClass = stringValue(offBase?.itemClass) ?? stringValue(offHand?.itemClass);
  const holdingShield = !offHand ? false : offClass
    ? ['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(offClass) : undefined;
  const offSingle = singleWeaponForProfile(selectedWeaponItems(build, weaponSet), data);
  const dualWielding = !offHand ? false : offSingle === true ? false
    : offSingle === false && tags.includes('onehand') && Array.isArray(offBase?.tags) && offBase.tags.includes('onehand')
      ? true : undefined;
  const attackArea = !singleStatSet ? undefined : !types.includes('Attack') || !types.includes('Area') ? false
    : types.some(type => ['Melee', 'Projectile', 'Travel', 'Duration', 'Minion', 'Totem', 'Channel', 'DamageOverTime'].includes(String(type)))
      ? undefined : true;
  const enabledSupports = Array.isArray(selected?.supports) ? selected.supports.filter(supportId =>
    typeof supportId === 'string' && record(record(selected?.supportMetadata)?.[supportId])?.enabled !== false) : [];
  const triggeredSpell = !types.includes('Spell') ? false : types.includes('Triggered') ? true
    : enabledSupports.length ? undefined : false;
  return { id, kind: types.includes('Attack') ? 'attack' : 'spell', bow: types.includes('Bow'),
    skillTypes: types.filter((type): type is string => typeof type === 'string'),
    herald: types.includes('Herald'), channel: types.includes('Channel'),
    ...(triggeredSpell !== undefined ? { triggeredSpell } : {}),
    ...(attackArea !== undefined ? { attackArea } : {}),
    ...(spellArea !== undefined ? { spellArea } : {}),
    ...(weaponHands ? { weaponHands } : {}),
    ...(weaponClass ? { weaponClass } : {}),
    ...(meleeWeapon !== undefined ? { meleeWeapon } : {}),
    ...(martialWeapon !== undefined ? { martialWeapon } : {}),
    ...(holdingShield !== undefined ? { holdingShield } : {}),
    ...(dualWielding !== undefined ? { dualWielding } : {}),
    melee: !singleStatSet ? undefined : types.includes('Melee') ? singleStrike || (!mixed && !types.includes('Projectile')) ? true : undefined : false,
    projectile: !singleStatSet ? undefined : types.includes('Projectile') ? mixed || types.includes('Melee') ? undefined : true : false };
}

/** Build a calculation input from the game-scoped UI state and pinned PoE2 data snapshots. */
export function adaptPoe2Build(
  rawBuild: Record<string, unknown>,
  data?: Poe2CalculationData,
  incomingHit?: { damage: Partial<Record<Poe2DamageType, number>> },
): Poe2CalculationInput {
  const build = rawBuild as Poe2CalculationBuild;
  const requestedWeaponSet = build.weaponSet;
  const activeWeaponSet = (requestedWeaponSet === 2 || requestedWeaponSet === 3) &&
    weaponSetsFor(build as unknown as Build).includes(requestedWeaponSet) ? requestedWeaponSet : 1;
  const sources: Poe2ModifierSource[] = [];
  const warnings: string[] = [];
  const { pools: suppliedPools, baseResistances } = poolValues(build);
  const equipment = record(build.equipment) ?? {};
  const activeWeapons = selectedWeaponItems(build, activeWeaponSet);
  const shieldItem = activeWeapons.find(([slot]) => slot === 'off-hand')?.[1];
  const shieldBaseId = shieldItem && (stringValue(shieldItem.baseId) ?? stringValue(shieldItem.itemId) ?? stringValue(shieldItem.id));
  const shieldBase = shieldBaseId ? lookupRows(data?.items, ['bases'], shieldBaseId) : undefined;
  const shieldClass = stringValue(shieldBase?.itemClass);
  const shieldBaseBlock = finite(record(shieldBase?.baseStats)?.block);
  let shieldBlock: number | undefined;
  if (shieldClass && ['Shield', 'TowerShield', 'CrestShield', 'Targe', 'Buckler'].includes(shieldClass) &&
      shieldItem && shieldBaseBlock !== undefined) {
    const split = ['implicit', 'explicit', 'implicitMods', 'explicitMods'].some(field => shieldItem[field] !== undefined);
    const fields = [...(split ? [] : ['modifiers']), 'implicit', 'explicit', 'implicitMods', 'explicitMods', 'modLines', 'lines'];
    const lines = fields.flatMap(field => itemModifierLines(shieldItem[field]));
    const unknown = lines.some(line => /block/i.test(`${line.text} ${line.stats?.map(stat => stat.id).join(' ') ?? ''}`) &&
      localShieldBlockIncrease(line) === undefined &&
      !line.stats?.every(stat => stat.id === 'block_chance_+%') && !mapBlockChanceSource(line.text, 'check') &&
      !/blocked hits/i.test(line.text));
    if (!unknown) shieldBlock = resolveLocalShieldBlock(shieldBaseBlock,
      lines.reduce((sum, line) => sum + (localShieldBlockIncrease(line) ?? 0), 0));
  }
  const selectedContext = selectedBowContext(build, data, activeWeaponSet);
  const enemyDistance = numberFrom(record(record(build.calculation)?.enemy), ['distanceMeters', 'distance']);
  const bowContext = selectedContext && { ...selectedContext, enemyDistanceMeters: enemyDistance };
  for (const [slot, itemValue] of Object.entries(equipment)) {
    const item = record(itemValue);
    if (item && !['main-hand', 'off-hand'].includes(slot)) {
      addItemSource(sources, `equipment:${slot}`, item, data, undefined, bowContext);
    }
  }
  for (const [slot, item] of activeWeapons) {
    addItemSource(sources, `weapon-set-${activeWeaponSet}:${slot}`, item, data, activeWeaponSet, bowContext);
  }
  adaptTree(build, data, sources, warnings, activeWeaponSet, bowContext);
  const skill = adaptSkills(build, data, sources, warnings, activeWeaponSet);
  const character = characterInput(build, data);
  if (!character.baseAttributes || !Object.keys(character.baseAttributes).length ||
      character.baseLife === undefined || character.baseMana === undefined) {
    warnings.push('Pinned class base data for Strength, Dexterity, Intelligence, Life, Mana, and Accuracy is incomplete.');
  }
  const calculation = record(build.calculation) ?? {};
  const campaignRewards = record(calculation.campaignRewards);
  validatePoe2CampaignRewardState(campaignRewards);
  const resistancePenalty = numberFrom(calculation, ['resistancePenalty']) ?? numberFrom(build, ['resistancePenalty']);
  const enemy = record(calculation.enemy) ?? {};
  const enemyResistances = record(enemy.resistances) ?? {};
  const enemyInput = {
    ...(numberFrom(enemy, ['distanceMeters', 'distance']) !== undefined
      ? { distanceMeters: numberFrom(enemy, ['distanceMeters', 'distance']) } : {}),
    ...(numberFrom(enemy, ['accuracy']) !== undefined ? { accuracy: numberFrom(enemy, ['accuracy']) } : {}),
    ...(numberFrom(enemy, ['evasion']) !== undefined ? { evasion: numberFrom(enemy, ['evasion']) } : {}),
    resistances: Object.fromEntries(['fire', 'cold', 'lightning', 'chaos'].flatMap(type => {
      const value = finite(enemyResistances[type]);
      return value === undefined ? [] : [[type, value]];
    })),
  };
  if (warnings.length) addSource(sources, 'calculation:adapter', 'configuration', [], warnings);
  return {
    version: 1,
    ruleset: poe2Rules.id,
    sources,
    ...(calculation.movementState === 'moving' || calculation.movementState === 'stationary'
      ? { conditions: [calculation.movementState] } : {}),
    weaponSet: activeWeaponSet,
    ...(shieldBlock !== undefined && shieldBlock >= 0 ? { baseBlockChance: shieldBlock } : {}),
    pools: suppliedPools,
    character,
    ...(campaignRewards ? { campaignRewards: campaignRewards as Poe2CampaignRewardState } : {}),
    equipment: requirementsForBuild(build, data, activeWeaponSet),
    reservationGroups: reservationGroupsForBuild(build, data, activeWeaponSet),
    resistances: baseResistances,
    ...(resistancePenalty !== undefined ? { resistancePenalty } : {}),
    ...(Object.keys(enemyInput.resistances).length || enemyInput.accuracy !== undefined || enemyInput.evasion !== undefined
      ? { enemy: enemyInput } : {}),
    ...(skill ? { skill: { ...skill, ...(bowContext?.weaponClass && skill.kind === 'attack'
      ? { weaponClass: bowContext.weaponClass } : {}) } } : {}),
    ...(incomingHit ? { incomingHit } : {}),
  };
}

export function calculatePoe2Build(
  build: Record<string, unknown>,
  data?: Poe2CalculationData,
  incomingHit?: { damage: Partial<Record<Poe2DamageType, number>> },
): Poe2CalculationResult {
  return evaluatePoe2(adaptPoe2Build(build, data, incomingHit)).result;
}

export type { Poe2CalculationResult };
