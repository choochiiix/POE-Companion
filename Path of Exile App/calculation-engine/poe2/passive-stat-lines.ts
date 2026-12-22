import type { Poe2DefenceItemClass, Poe2IssueDomain, Poe2Modifier, Poe2Stat } from './model.ts';
import { mapOrdinaryItemScaling } from './ordinary-item-scaling.ts';
import { mapOrdinaryResourceScaling } from './ordinary-resource-scaling.ts';
import { mapWeaponAccuracyScaling } from './weapon-accuracy-scaling.ts';
import { mapBaseCritArmourScope } from './base-crit-armour-scope.ts';
import { mapDefenceGainScaling } from './defence-gain-scaling.ts';
import { mapSpiritSourceFlag } from './spirit-source-flags.ts';
import { mapDefenceCap } from './defence-cap-mapping.ts';
import { mapReservationScope } from './reservation-scope-mapping.ts';
import { mapJewelleryBonusEffect } from './jewellery-bonus-effect.ts';
import { mapAccuracyPenalty } from './accuracy-penalty-mapping.ts';
import { mapDoubledInherentAttributeBonuses, mapHalvedLifeFromStrength, mapNoManaOverride } from './inherent-attribute-bonuses.ts';
import { mapResistancePassiveLine } from './resistance-passive-transforms.ts';
import { mapExcessHitCriticalChance } from './excess-hit-critical-chance.ts';
import { mapHighestGemRequirementAttribute } from './highest-gem-requirement-attribute.ts';
import { mapElementalDamageTaken } from './elemental-damage-taken.ts';

function makeModifier(id: string, stat: Poe2Stat, kind: 'BASE' | 'INC' | 'MORE', value: number): Poe2Modifier {
  return { id, stat, kind, value };
}
function plainStatText(text: string): string {
  return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key);
}
function normalizeStat(value: string): Poe2Stat | undefined {
  const names: Record<string, Poe2Stat> = {
    strength: 'strength', dexterity: 'dexterity', intelligence: 'intelligence',
    life: 'life', mana: 'mana', spirit: 'spirit', energyShield: 'energyShield',
    armour: 'armour', armor: 'armour', evasion: 'evasion', ward: 'ward', accuracy: 'accuracy',
    fireResistance: 'fireResistance', coldResistance: 'coldResistance', lightningResistance: 'lightningResistance', chaosResistance: 'chaosResistance',
    fireMaximumResistance: 'fireMaximumResistance', coldMaximumResistance: 'coldMaximumResistance',
    lightningMaximumResistance: 'lightningMaximumResistance', chaosMaximumResistance: 'chaosMaximumResistance',
  };
  return names[value];
}
export interface OrdinaryPassiveContext {
  readonly movementState?: 'moving' | 'stationary';
  readonly skillId?: string;
  readonly skillKind?: 'attack' | 'spell';
  /** Selected skill's source Channel type, not current movement state. */
  readonly channel?: boolean;
  /** Whether this selected spell is actually triggered in this configuration. */
  readonly triggered?: boolean;
}

/** Complete conditional defensive clauses whose activation state is unavailable.
 * Return only the domains actually modified by the unconditional prefix.
 */
export function conditionalDefenceDomains(text: string): readonly Poe2IssueDomain[] | undefined {
  const line = plainStatText(text.trim()).replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const frozen = /^(\+\d+ to (?:Armour|Evasion Rating|Maximum Life|Maximum Energy Shield)) while Frozen$/i.exec(line);
  if (frozen) {
    const mapped = mapOrdinaryPassiveStatLine(frozen[1]!, 'conditional');
    if (mapped?.length) return mapped.map(mod => mod.stat as Poe2IssueDomain);
  }
  const match = /^(.+) (?:(?:while|when) (?:moving|stationary|Surrounded|Shapeshifted|Bleeding|Channelling|Leeching|Sprinting|on (?:Full|Low) Life|on Full Energy Shield|you have (?:a Totem|Energy Shield)|your Companion is in your Presence|a Buried Blade is in your Presence)|if you(?:'ve| have) (?:consumed an? (?:Frenzy|Power|Endurance) Charge (?:in the past \d+ seconds|Recently)|been Hit Recently|haven't been Hit Recently|hit an Enemy Recently|used a (?:Life|Mana) Flask in the past \d+ seconds|Shapeshifted to (?:an Animal|Human) form Recently)|if you haven't been Hit Recently|if you have at least \d+ (?:Red|Green|Blue) Support Gems Socketed)$/i.exec(line);
  if (!match) return undefined;
  const mapped = mapOrdinaryPassiveStatLine(match[1]!, 'conditional');
  const allowed = new Set<Poe2Stat>(['armour', 'evasion', 'energyShield', 'ward', 'life', 'mana', 'spirit',
    'accuracy', 'strength', 'dexterity', 'intelligence', 'fireResistance', 'coldResistance', 'lightningResistance', 'chaosResistance',
    'fireMaximumResistance', 'coldMaximumResistance', 'lightningMaximumResistance', 'chaosMaximumResistance']);
  if (!mapped?.length || !mapped.every(modifier => allowed.has(modifier.stat))) return undefined;
  return [...new Set(mapped.map(modifier => modifier.stat.replace('MaximumResistance', 'Resistance') as Poe2IssueDomain))];
}

/** Conditional player effects without a modelled activation state remain
 * unresolved for their own metrics. Recognize complete source clauses only.
 */
export function conditionalOffenceDomains(text: string): readonly Poe2IssueDomain[] | undefined {
  const line = plainStatText(text.trim()).replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const condition = /^(.+) (?:if you have used a skill from Ready Stance Recently|while a Rare or Unique Enemy is in your Presence|while you have an Ally in your Presence|while Shapeshifted|while Leeching Life|while on Full Energy Shield|while you have no Life Flask uses left|if you've used a (?:Life|Mana) Flask in the past \d+ seconds|if you have been Heavy Stunned Recently|if your Projectile Attack has Hit Recently)$/i.exec(line);
  if (condition) {
    const prefix = condition[1]!;
    const ordinary = mapOrdinaryPassiveStatLine(prefix, 'conditional');
    if (ordinary?.length && ordinary.every(mod => ['damage', 'attackDamage', 'spellDamage', 'physicalDamage',
      'fireDamage', 'coldDamage', 'lightningDamage', 'chaosDamage', 'elementalDamage', 'attackSpeed',
      'castSpeed', 'actionSpeed', 'critChance', 'critMultiplier'].includes(mod.stat))) return ['offence'];
    const nested = conditionalOffenceDomains(prefix);
    if (nested) return nested;
  }
  if (/^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:(?:Physical|Fire|Cold|Lightning|Chaos|Elemental|Attack|Spell) )?Damage against (?:Demons|High Alert Enemies|Heavy Stunned Enemies with Maces)$/i.test(line) ||
      /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage against Rare and Unique Enemies$/i.test(line) ||
      /^Projectiles deal [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage against Heavy Stunned Enemies$/i.test(line) ||
      /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Damage|(?:Fire|Cold|Lightning|Chaos|Elemental) Damage) if you've (?:Triggered a Skill|Chilled an Enemy|Shocked an Enemy|Killed) Recently$/i.test(line)) return ['offence'];
  // These delivery scopes require enemy distance or an earlier hit, which is
  // unavailable in the current selected-hit context.
  if (/^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Melee Damage (?:against (?:Immobilised|Heavy Stunned) Enemies|with Hits on targets within \d+ metres|after (?:hitting an Enemy with a Projectile Attack|a Projectile Attack has Hit)|if you've dealt a Projectile Attack Hit in the past (?:\d+|eight) seconds)$/i.test(line) ||
      /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Spell Damage with Spells that cost Life$/i.test(line) ||
      /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Critical Damage Bonus against (?:Unique Enemies|Enemies with Fully Broken Armour)$/i.test(line) ||
      /^Skills used while Readied have [+-]?\d+(?:\.\d+)?% increased Critical Damage Bonus$/i.test(line) ||
      /^Projectiles deal [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage with Hits against Enemies (?:within|further than) \d+m$/i.test(line)) return ['offence'];
  const match = /^(.+) (?:(?:while|when) (?:Surrounded|Shapeshifted|Bleeding|(?:on )?(?:Full|Low) Life|you have a Totem|you have Arcane Surge|a Buried Blade is in your Presence|your Companion is in your Presence)|if you(?:'ve| have| haven't| have not) (?:consumed an? (?:Frenzy|Power|Endurance) Charge in the past \d+ seconds|been Hit Recently|hit an Enemy Recently|dealt a Critical Hit Recently|used a Mana Flask in the past \d+ seconds|consumed an Elemental Infusion Recently|consumed a Corpse Recently)|against (?:(?:Immobilised|Stunned|Dazed|Maimed|Bleeding|Blinded|Burning|Ignited|Heavy Stunned|Undead|Rare or Unique) Enemies|Enemies (?:that are on (?:Low|Full) Life|affected by (?:Elemental )?Ailments|with Fully Broken Armour|that have exited your Presence Recently))|against Enemies with Fully Broken Armour|with (?:Hits|Melee Hits) (?:against (?:Blinded|Pinned|Burning|Ignited|Hindered|Rare and Unique) Enemies|on targets within \d+ metres))$/i.exec(line);
  if (!match) return undefined;
  const prefix = match[1]!.replace(/ with Hits$/i, '');
  const mapped = mapOrdinaryPassiveStatLine(prefix, 'conditional');
  const offence = new Set<Poe2Stat>(['damage', 'attackDamage', 'spellDamage', 'physicalDamage', 'fireDamage',
    'coldDamage', 'lightningDamage', 'chaosDamage', 'elementalDamage', 'attackSpeed', 'castSpeed',
    'actionSpeed', 'critChance', 'critMultiplier']);
  return mapped?.length && mapped.every(mod => offence.has(mod.stat)) ? ['offence'] : undefined;
}

/** Translate only simple, unambiguous source lines; everything else is reported. */
export function mapOrdinaryPassiveStatLine(
  text: string, id: string, context?: OrdinaryPassiveContext,
): Poe2Modifier[] | undefined {
  const equippedScaling = mapOrdinaryItemScaling(text, id);
  if (equippedScaling) return equippedScaling;
  const resourceScaling = mapOrdinaryResourceScaling(text, id);
  if (resourceScaling) return resourceScaling;
  const weaponAccuracy = mapWeaponAccuracyScaling(text, id);
  if (weaponAccuracy) return weaponAccuracy;
  const baseCritArmour = mapBaseCritArmourScope(text, id);
  if (baseCritArmour) return baseCritArmour;
  const defenceGain = mapDefenceGainScaling(text, id);
  if (defenceGain) return defenceGain;
  const spiritFlag = mapSpiritSourceFlag(text, id);
  if (spiritFlag) return spiritFlag;
  const defenceCap = mapDefenceCap(text, id);
  if (defenceCap) return defenceCap;
  const reservationScope = mapReservationScope(text, id);
  if (reservationScope) return reservationScope;
  const jewelleryEffect = mapJewelleryBonusEffect(text, id);
  if (jewelleryEffect) return jewelleryEffect;
  const accuracyPenalty = mapAccuracyPenalty(text, id);
  if (accuracyPenalty) return accuracyPenalty;
  const inherentBonuses = mapDoubledInherentAttributeBonuses(text, id);
  if (inherentBonuses) return [inherentBonuses];
  const halvedLife = mapHalvedLifeFromStrength(text, id);
  if (halvedLife) return [halvedLife];
  const noMana = mapNoManaOverride(text, id);
  if (noMana) return [noMana];
  const resistanceTransform = mapResistancePassiveLine(text, id);
  if (resistanceTransform) return resistanceTransform;
  const excessHit = mapExcessHitCriticalChance(text, id);
  if (excessHit) return [excessHit];
  const highestGemAttribute = mapHighestGemRequirementAttribute(text, id);
  if (highestGemAttribute) return [highestGemAttribute];
  const elementalDamageTaken = mapElementalDamageTaken(text, id);
  if (elementalDamageTaken) return elementalDamageTaken;
  // The pinned tree combines these two independent operations in one node stat.
  // Doubling is multiplicative with increased Accuracy. Zero critical chance
  // is multiplicative with all increased and more critical chance modifiers.
  const compound = plainStatText(text).trim().replace(/\r\n/g, '\n');
  if (/^Accuracy Rating is Doubled\nNever deal Critical Hits$/i.test(compound)) {
    return [makeModifier(`${id}:accuracy`, 'accuracy', 'MORE', 100),
      makeModifier(`${id}:critical`, 'critChance', 'MORE', -100)];
  }
  const line = plainStatText(text.trim())
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ')
    .replace(/^Attack Skills deal ([+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less)) Damage(?= while )/i, '$1 Attack Damage');
  const requirements = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced) Attribute Requirements$/i.exec(line) ??
    /^Equipment and Skill Gems have ([+-]?\d+(?:\.\d+)?)% (increased|reduced) Attribute Requirements$/i.exec(line);
  if (requirements) return [makeModifier(id, 'attributeRequirements', 'INC',
    Math.abs(Number(requirements[1])) * (requirements[2]!.toLowerCase() === 'reduced' ? -1 : 1))];
  const weaponRequirements = /^Martial Weapons have ([+-]?\d+(?:\.\d+)?)% (increased|reduced) Attribute Requirements$/i.exec(line);
  if (weaponRequirements) return [makeModifier(id, 'weaponAttributeRequirements', 'INC',
    Math.abs(Number(weaponRequirements[1])) * (weaponRequirements[2]!.toLowerCase() === 'reduced' ? -1 : 1))];
  const quiverEffect = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced) bonuses gained from Equipped Quiver$/i.exec(line);
  if (quiverEffect) return [makeModifier(id, 'quiverEffect', 'INC', Math.abs(Number(quiverEffect[1])) *
    (quiverEffect[2]!.toLowerCase() === 'reduced' ? -1 : 1))];
  const manaScaling = /^(\d+(?:\.\d+)?)% increased Spell Damage per (\d+) maximum Mana$/i.exec(line);
  if (manaScaling && Number(manaScaling[2]) > 0 && Number.isFinite(Number(manaScaling[1]))) {
    return [{ ...makeModifier(id, 'spellDamage', 'INC', Number(manaScaling[1])),
      perResource: { resource: 'mana', divisor: Number(manaScaling[2]) } }];
  }
  const lowestScaling = /^(\d+(?:\.\d+)?)% increased Damage per (\d+) of your lowest Attribute$/i.exec(line);
  if (lowestScaling && Number(lowestScaling[2]) > 0 && Number.isFinite(Number(lowestScaling[1]))) {
    return [{ ...makeModifier(id, 'damage', 'INC', Number(lowestScaling[1])),
      lowestAttribute: { divisor: Number(lowestScaling[2]) } }];
  }
  const attributeAccuracy = /^Gain Accuracy Rating equal to your (Strength|Intelligence)$/i.exec(line);
  if (attributeAccuracy) {
    return [{ ...makeModifier(id, 'accuracy', 'BASE', 1),
      perAttribute: { attribute: attributeAccuracy[1]!.toLowerCase() as 'strength' | 'intelligence', divisor: 1 } }];
  }
  const attributeScaling = /^(.+) per (\d+) (Strength|Dexterity|Intelligence)(?:, up to a maximum of (\d+(?:\.\d+)?)%)?$/i.exec(line);
  if (attributeScaling && Number(attributeScaling[2]) > 0) {
    const ordinary = mapOrdinaryPassiveStatLine(attributeScaling[1]!, id, context);
    const allowed: readonly Poe2Stat[] = ['life', 'mana', 'energyShield', 'armour', 'evasion', 'damage',
      'attackDamage', 'spellDamage', 'attackSpeed', 'castSpeed', 'accuracy'];
    if (ordinary?.length === 1 && allowed.includes(ordinary[0]!.stat) && ordinary[0]!.kind !== 'MORE' &&
        (attributeScaling[4] === undefined || (ordinary[0]!.kind === 'INC' && ordinary[0]!.value >= 0))) {
      return [{ ...ordinary[0]!, perAttribute: {
        attribute: attributeScaling[3]!.toLowerCase() as 'strength' | 'dexterity' | 'intelligence',
        divisor: Number(attributeScaling[2]),
        ...(attributeScaling[4] !== undefined ? { maximum: Number(attributeScaling[4]) } : {}),
      } }];
    }
  }
  const itemScaling = /^(.+) per (\d+) Item (Armour|Evasion|Energy Shield) on Equipped (Boots|Gloves|Helmet|Body Armour|Shield|Focus)$/i.exec(line);
  if (itemScaling && Number(itemScaling[2]) > 0) {
    const ordinary = mapOrdinaryPassiveStatLine(itemScaling[1]!, id, context);
    const pools = { armour: 'armour', evasion: 'evasion', 'energy shield': 'energyShield' } as const;
    const classes = { boots: 'Boots', gloves: 'Gloves', helmet: 'Helmet', 'body armour': 'Body Armour',
      shield: 'Shield', focus: 'Focus' } as const;
    const pool = pools[itemScaling[3]!.toLowerCase() as keyof typeof pools];
    const itemClass = classes[itemScaling[4]!.toLowerCase() as keyof typeof classes];
    if (ordinary?.length === 1 && ordinary[0]!.kind === 'BASE' &&
        ['armour', 'evasion', 'energyShield'].includes(ordinary[0]!.stat)) {
      return [{ ...ordinary[0]!, perEquippedDefence: { itemClass, divisor: Number(itemScaling[2]), pools: [pool] } }];
    }
  }
  const shieldScaling = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced) Attack Damage per (\d+) Item Armour and Evasion on Equipped Shield$/i.exec(line);
  if (shieldScaling && Number(shieldScaling[3]) > 0) return [{
    ...makeModifier(id, 'attackDamage', 'INC', Math.abs(Number(shieldScaling[1])) *
      (shieldScaling[2]!.toLowerCase() === 'reduced' ? -1 : 1)),
    perEquippedDefence: { itemClass: 'Shield', divisor: Number(shieldScaling[3]), pools: ['armour', 'evasion'] },
  }];
  const reservation = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced) (?:(Spirit )?Reservation Efficiency(?: of Skills)?|Reservation Efficiency of (Herald) Skills)$/i.exec(line);
  if (reservation) return [makeModifier(id, reservation[4] ? 'heraldReservationEfficiency' : reservation[3] ? 'spiritReservationEfficiency' : 'reservationEfficiency',
    'INC', Math.abs(Number(reservation[1])) * (reservation[2]!.toLowerCase() === 'reduced' ? -1 : 1))];
  const channel = /^Channelling Skills deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Damage$/i.exec(line);
  const channelSpeed = /^([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Skill Speed with Channelling Skills$/i.exec(line);
  const triggered = /^Triggered Spells deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Spell Damage$/i.exec(line);
  if (channelSpeed) {
    if (!context?.skillId || !context.skillKind || context.channel === undefined) return undefined;
    if (!context.channel) return [];
    const direction = channelSpeed[2]!.toLowerCase();
    return [{ id, stat: context.skillKind === 'attack' ? 'attackSpeed' : 'castSpeed',
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      value: Math.abs(Number(channelSpeed[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      scope: 'global', skillId: context.skillId, skillKind: context.skillKind }];
  }
  if (channel || triggered) {
    const match = (channel ?? triggered)!;
    if (!context?.skillId) return undefined;
    if (triggered && context.skillKind === 'attack') return [];
    const applies = channel ? context.channel : context.triggered;
    if (applies === undefined || (triggered && context.skillKind === undefined)) return undefined;
    if (!applies) return [];
    const direction = match[2]!.toLowerCase();
    return [{ id, stat: channel ? 'damage' : 'spellDamage',
      kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      value: Math.abs(Number(match[1])) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      scope: 'global', skillId: context.skillId,
      ...(triggered ? { skillKind: 'spell' as const } : {}) }];
  }
  const movement = /^(.+) while (moving|stationary)$/i.exec(line);
  if (movement) {
    // Only complete ordinary clauses are eligible. Recovery and other
    // secondary mechanics have their own classification.
    const ordinary = mapOrdinaryPassiveStatLine(movement[1]!, id);
    if (!ordinary?.length || !context?.movementState) return undefined;
    return context.movementState === movement[2]!.toLowerCase() ? ordinary : [];
  }
  const value = '([+-]?\\d+(?:\\.\\d+)?)';
  const attackRange = line.match(/^Adds (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) (Physical|Fire|Cold|Lightning|Chaos) Damage to (Attacks)$/i);
  if (attackRange && Number(attackRange[2]) >= Number(attackRange[1])) {
    return [{ ...makeModifier(id, `${attackRange[3]!.toLowerCase()}Damage` as Poe2Stat, 'BASE', 0),
      scope: 'global', skillKind: attackRange[4]!.toLowerCase() === 'attacks' ? 'attack' : 'spell',
      damageRange: { min: Number(attackRange[1]), max: Number(attackRange[2]) } }];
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
  // Flat critical chance is added to the base before increased/more scaling.
  const flatCriticalChance = line.match(/^([+-]?\d+(?:\.\d+)?)% to Critical (?:Hit|Strike) Chance$/i);
  if (flatCriticalChance) return [makeModifier(id, 'critChance', 'BASE', Number(flatCriticalChance[1]))];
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
      return { ...makeModifier(id + ':' + element, stat, 'BASE', Number(allElements[1])), resistanceGroup: 'elemental' as const };
    });
  }
  const allResistances = line.match(/^([+-]?\d+)% to all (maximum )?resistances$/i);
  if (allResistances) {
    return ['fire', 'cold', 'lightning', 'chaos'].map(element => {
      const stat = normalizeStat(element + (allResistances[2] ? 'Maximum' : '') + 'Resistance')!;
      return { ...makeModifier(`${id}:${element}`, stat, 'BASE', Number(allResistances[1])), resistanceGroup: 'all' as const };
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
  if (!increase) return undefined;
  const direction = increase[2]!.toLowerCase();
  const kind = direction === 'more' || direction === 'less' ? 'MORE' : 'INC';
  const amount = Number(increase[1]);
  const modifierValue = direction === 'less' || direction === 'reduced' ? -Math.abs(amount) : amount;
  const description = increase[3]!.toLowerCase().replace(/^maximum /, '').replace(/\s+$/, '');
  // Equipped-item increases are applied to that item's local defence before
  // the global rating modifiers, using the selected item class.
  const equipped = /^(armour|evasion(?: rating)?|energy shield|armour, evasion and energy shield) from equipped (body armour|helmet|gloves|boots|shield|focus)$/i.exec(description);
  if (kind === 'INC' && equipped) {
    const classes: Record<string, Poe2DefenceItemClass> = { 'body armour': 'Body Armour', helmet: 'Helmet',
      gloves: 'Gloves', boots: 'Boots', shield: 'Shield', focus: 'Focus' };
    const itemClass = classes[equipped[2]!]!;
    const pools = equipped[1] === 'armour, evasion and energy shield' ? ['armour', 'evasion', 'energyShield'] as const
      : equipped[1] === 'armour' ? ['armour'] as const : equipped[1]!.startsWith('evasion') ? ['evasion'] as const
      : ['energyShield'] as const;
    return pools.map(stat => ({ ...makeModifier(`${id}:${stat}`, stat, 'INC', modifierValue),
      scope: 'global', equippedDefenceClass: itemClass }));
  }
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
    'fire damage': ['fireDamage'], 'cold damage': ['coldDamage'],
    'lightning damage': ['lightningDamage'], 'chaos damage': ['chaosDamage'],
    strength: ['strength'], dexterity: ['dexterity'], intelligence: ['intelligence'],
    attributes: ['strength', 'dexterity', 'intelligence'],
  };
  const candidates = Object.hasOwn(simple, description) ? simple[description]! : [];
  if (!candidates.length) return undefined;
  return candidates.map((stat, index) => makeModifier(`${id}:${index}`, stat, kind, modifierValue));
}


/** Classification of complete passive source lines outside the player hit/pool model.
 * A deferred line remains visible to consumers; this does not translate its effect.
 */
export type DeferredPassiveFamily = 'recovery' | 'minion' | 'ailment' | 'conversion' |
  'flask' | 'movement' | 'duration' | 'area' | 'stun' | 'other-actor' | 'projectile' |
  'mitigation' | 'armour-break' | 'penetration' | 'conditional-offence' |
  'cost' | 'routing' | 'charge' | 'rage' | 'thorns' | 'skill-mechanic' | 'reservation';

/** Resource conversion changes maximum pools directly. Damage routing changes
 * mitigation and does not change the maximum of the receiving pool.
 */
export function routingPassiveDomains(text: string): readonly Poe2IssueDomain[] | undefined {
  const line = plainStatText(text.trim()).replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  if (/^[+-]?\d+(?:\.\d+)?% of Maximum Life Converted to Energy Shield$/i.test(line)) {
    return ['life', 'energyShield'];
  }
  if (/^[+-]?\d+(?:\.\d+)?% of (?:Elemental )?Damage taken bypasses Energy Shield$/i.test(line) ||
      /^[+-]?\d+(?:\.\d+)?% of Damage from Hits is taken from your (?:nearest Totem's|Damageable Companion's|nearest Shade's) Life before you$/i.test(line) ||
      /^[+-]?\d+(?:\.\d+)?% of (?:Elemental )?Damage is taken from Mana before Life(?: if you've used a Mana Flask in the past \d+ seconds)?$/i.test(line)) {
    return ['mitigation'];
  }
  return undefined;
}

export function deferredPassiveFamily(text: string): DeferredPassiveFamily | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  // Conditions on player damage can affect hits, so only recognize complete families.
  const families: readonly [DeferredPassiveFamily, RegExp][] = [
    ['mitigation', /^(?:[+-]?\d+(?:\.\d+)?% to maximum Block chance|[+-]?\d+(?:\.\d+)?% chance for Damage of Enemies Hitting you to be Unlucky)$/i],
    ['thorns', /^[+-]?\d+(?:\.\d+)?% increased Thorns Critical Damage Bonus$/i],
    ['projectile', /^Projectiles have [+-]?\d+(?:\.\d+)?% chance for an additional Projectile when Forking$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% faster Curse Activation$/i],
    ['skill-mechanic', /^(?:[+-]?\d+(?:\.\d+)?% chance to Gain Arcane Surge when you deal a Critical Hit|[+-]?\d+(?:\.\d+)?% increased effect of Intimidate|You can apply an additional Curse|[+-]?\d+(?:\.\d+)? metres to Melee Strike Range(?: with Swords)?)$/i],
    ['flask', /^(?:Charms applied to you have [+-]?\d+(?:\.\d+)?% increased Effect|[+-]?\d+(?:\.\d+)?% chance for Flasks you use to not consume Charges|[+-]?\d+(?:\.\d+)?% chance when a Charm is used to use another Charm without consuming Charges)$/i],
    ['ailment', /^(?:Damaging Ailments deal damage [+-]?\d+(?:\.\d+)?% faster|[+-]?\d+(?:\.\d+)?% increased chance to inflict Ailments against Rare or Unique Enemies|[+-]?\d+(?:\.\d+)?% increased Magnitude of (?:Poison|Bleeding) you inflict on targets that are not Poisoned)$/i],
    ['stun', /^[+-]?\d+(?:\.\d+)?% increased (?:Stun Buildup against enemies within \d+ metres|Immobilisation buildup against Constructs|Stun buildup if you have Shapeshifted to an Animal form Recently)$/i],
    ['minion', /^(?:Minions cause [+-]?\d+(?:\.\d+)?% increased Stun Buildup|Allies in your Presence Regenerate [+-]?\d+(?:\.\d+)?% of your Maximum Life per second|Minions Recoup [+-]?\d+(?:\.\d+)?% of Damage taken as Life)$/i],
    ['duration', /^(?:(?:Mark Skills have [+-]?\d+(?:\.\d+)?% increased Use Speed)|[+-]?\d+(?:\.\d+)?% increased Sand Disk Travel Distance|Shapeshift Skills have [+-]?\d+(?:\.\d+)?% increased Skill Effect Duration)$/i],
    ['recovery', /^(?:Archon recovery period expires [+-]?\d+(?:\.\d+)?% faster|Leech Mana [+-]?\d+(?:\.\d+)?% faster|[+-]?\d+(?:\.\d+)?% increased Mana Regeneration Rate while not on Low Mana|[+-]?\d+(?:\.\d+)?% increased Life Regeneration Rate while on Low Life|Regenerate [+-]?\d+(?:\.\d+)?% of maximum Life over \d+ seconds? when Stunned)$/i],
    ['skill-mechanic', /^(?:[+-]?\d+(?:\.\d+)?% chance to build an additional Combo on Hit|[+-]?\d+(?:\.\d+)?% Surpassing Chance to gain a Puppet Master stack whenever you use a Command Skill|\+?\d+% to Quality of all Skills|[+-]?\d+(?:\.\d+)?% chance to create an additional Remnant|[+-]?\d+(?:\.\d+)?% Surpassing chance for Fissures to Branch an additional time)$/i],
    ['armour-break', /^(?:Critical Hits Break [+-]?\d+(?:\.\d+)?% increased Armour|Hits Break [+-]?\d+(?:\.\d+)?% increased Armour on targets with Ailments|[+-]?\d+(?:\.\d+)?% reduced Armour Break taken)$/i],
    ['penetration', /^Damage Penetrates [+-]?\d+(?:\.\d+)?% of Enemy Elemental Resistances while Shapeshifted$/i],
    ['mitigation', /^\+?[+-]?\d+(?:\.\d+)?% of Armour also applies to Elemental Damage while Shapeshifted$/i],
    ['ailment', /^Add [+-]?\d+(?:\.\d+)?% of maximum Energy Shield to your Freeze Threshold$/i],
    ['routing', /^[+-]?\d+(?:\.\d+)?% of Damage is taken from Mana before Life if you've used a Mana Flask in the past \d+ seconds$/i],
    ['cost', /^[+-]?\d+(?:\.\d+)?% of Spell Mana Cost Converted to Life Cost$/i],
    ['skill-mechanic', /^(?:Banner Skills have [+-]?\d+(?:\.\d+)?% increased Aura Magnitudes|[+-]?\d+(?:\.\d+)?% increased Magnitude of Impales inflicted with Spells)$/i],
    ['area', /^(?:(?:Warcry|Detonator) Skills have [+-]?\d+(?:\.\d+)?% increased Area of Effect|[+-]?\d+(?:\.\d+)?% increased Area of Effect of Ancestrally Boosted Attacks|[+-]?\d+(?:\.\d+)?% increased Area of Effect if you have Stunned an Enemy Recently|Sand Disks have [+-]?\d+(?:\.\d+)?% increased Area of Effect)$/i],
    ['flask', /^[+-]?\d+(?:\.\d+)?% reduced Flask Charges used from Mana Flasks$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% reduced Movement Speed Penalty while Readied$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% reduced additional Life Loss from Corrupted Blood$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% increased Magnitude of Jagged Ground you create$/i],
    ['projectile', /^(?:[+-]?\d+(?:\.\d+)?% (?:Surpassing )?chance (?:to Pierce an Enemy|for (?:Spell|Lightning) Skills to (?:fire [+-]?\d+ additional Projectiles|Chain an additional time)|for Projectiles to Pierce Enemies within \d+ metres distance of you)|Projectiles have [+-]?\d+(?:\.\d+)?% chance to Chain an additional time from terrain|Bow Attacks have \+?\d+(?:\.\d+)?% Surpassing chance to fire an additional Projectile|\+?\d+(?:\.\d+)?% Surpassing chance to fire an additional Projectile)$/i],
    ['stun', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:(?:Projectile )?Stun Buildup(?: with (?:Maces|Quarterstaves))?|Stun Threshold (?:while (?:Parrying|Channelling)|if you haven't been Stunned Recently))$/i],
    ['recovery', /^(?:Leech Life [+-]?\d+(?:\.\d+)?% slower|[+-]?\d+(?:\.\d+)?% (?:increased|reduced) (?:Energy Shield Recharge Rate|Life Regeneration rate|Mana Regeneration rate|amount of Life Leeched) while (?:Shapeshifted|in Stealth|Channelling)|[+-]?\d+(?:\.\d+)?% of Damage taken Recouped as Life while Channelling|[+-]?\d+(?:\.\d+)?% faster start of Energy Shield Recharge (?:while Shapeshifted|when not on Full Life))$/i],
    ['ailment', /^(?:Fragment Skills have [+-]?\d+(?:\.\d+)?% increased Freeze Buildup|[+-]?\d+(?:\.\d+)?% increased Freeze Buildup with Quarterstaves|Targets can be affected by \+?\d+ of your Poisons at the same time|[+-]?\d+(?:\.\d+)?% increased Withered Magnitude|Remove Ignite on you when you use a Mana Flask)$/i],
    ['routing', /^[+-]?\d+(?:\.\d+)?% of Damage from Hits is taken from your nearest Totem's Life before you$/i],
    ['minion', /^Companions have [+-]?\d+(?:\.\d+)?% increased Area of Effect$/i],
    ['charge', /^[+-]?\d+(?:\.\d+)?% chance (?:that if you would gain (Frenzy|Power|Endurance) Charges, you instead gain up to (?:your )?maximum (?:number of )?\1 Charges|when you gain an? (Frenzy|Power|Endurance) Charge to gain an additional \2 Charge)$/i],
    ['mitigation', /^Enemies Blinded by you have [+-]?\d+(?:\.\d+)?% reduced Critical Hit Chance$/i],
    ['penetration', /^Enemies Frozen by you have [+-]?\d+(?:\.\d+)?% to Cold Resistance$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Magnitude of Daze|chance to inflict Ailments with Projectiles|duration of Ailments on (?:Beasts|you)|Chill and Freeze Duration on Enemies|duration of Ailments against enemies with Exposure)$/i],
    ['cost', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Cost Efficiency(?: of Attacks)?|Mana Cost Efficiency of Attacks if you've used a Mana Flask in the past \d+ seconds)$/i],
    ['flask', /^(?:Gain [+-]?\d+ Life per enemy killed|[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Flask Charges used|Flask and Charm Charges gained|Charm Charges used|Life Recovery from Flasks used when on Low Life))$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Magnitude of (?:Daze|Ignite|Bleeding) on you|effect of (?:Shock|Withered) on you|(?:Shock|Freeze|Ignite) Duration on you|duration of Ailments on you)$/i],
    ['reservation', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Reservation Efficiency of (?:Meta|Companion|Minion) Skills$/i],
    ['reservation', /^(?:Meta Skills have [+-]?\d+(?:\.\d+)?% increased Reservation Efficiency|Reserves [+-]?\d+(?:\.\d+)?% of Life)$/i],
    ['conversion', /^(?:Gain|Spells Gain) [+-]?\d+(?:\.\d+)?% of (?:(?:Physical|Fire|Cold|Lightning|Chaos) )?Damage as Extra (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i],
    ['mitigation', /^[+-]?\d+(?:\.\d+)?% of (?:Physical|Fire|Cold|Lightning|Chaos) Damage taken as (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Duration of Ignite, Shock and Chill on Enemies|Magnitude of (?:Daze|Withered) you inflict|Freeze Buildup|Pin Buildup)$/i],
    ['minion', /^(?:Offerings have [+-]?\d+(?:\.\d+)?% increased Maximum Life|Companions gain [+-]?\d+(?:\.\d+)?% Damage as Extra (?:Fire|Cold|Lightning|Chaos) Damage|Totems gain [+-]?\d+(?:\.\d+)?% to all (?:Maximum )?Elemental Resistances|Totems have [+-]?\d+(?:\.\d+)?% additional Physical Damage Reduction|[+-]?\d+(?:\.\d+)?% increased (?:Minion Duration|damage with Shades))$/i],
    ['recovery', /^(?:Recover [+-]?\d+(?:\.\d+)?% of maximum (?:Life|Mana) (?:for each (?:Endurance|Frenzy|Power) Charge consumed|when you consume a (?:Endurance|Frenzy|Power) Charge)|Recover [+-]?\d+(?:\.\d+)? Life when you Block|(?:Life|Mana) Leech (?:Life|Mana) [+-]?\d+(?:\.\d+)?% slower)$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Cooldown Recovery Rate for (?:throwing Traps|Grenade Skills)|(?:Mark|Slam|Offering|Warcry) (?:Skill Effect Duration|Duration|Area of Effect)|(?:Grenade|Offering) Area of Effect|Parry Range|Hinder Duration|Daze Duration|Projectile Speed for Spell Skills|Area of Effect while you have a Totem|Movement Speed if you've Killed Recently)$/i],
    ['skill-mechanic', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Decay inflicted|Impale Magnitude|Parried Debuff Magnitude|Deflection Rating|Parry Damage)$/i],
    ['skill-mechanic', /^[+-]?\d+(?:\.\d+)?% (?:Surpassing )?chance (?:for (?:Slam Skills you use yourself to cause an Aftershock|Spell Skills to fire additional Projectiles|Projectiles to Pierce an Enemy)|to (?:extract an additional Impale|create an additional Fissure))$/i],
    ['conditional-offence', /^(?:Skills which create Fissures deal|Invocated Spells deal|Opening Blows deal|Fragment Skills deal|Boosted Skills deal) [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage$/i],
    ['minion', /^(?:Minions|Companions|Allies in your Presence|Attacks used by Totems|Spells Cast by Totems) (?:deal|have|gain) [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Damage|maximum Life|Attack Speed|Cast Speed|Area of Effect)$/i],
    ['minion', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Trap|Ballista|Totem) (?:Damage|Life|Critical Damage Bonus|Immobilisation Buildup)$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Magnitude of (?:Damaging Ailments|Non-Damaging Ailments|Bleeding) you inflict(?: with Critical Hits)?|(?:Ignite|Chill|Shock) Duration on Enemies|Freeze Threshold|Freeze Buildup|Pin Buildup|Immobilisation Buildup|Flammability Magnitude)$/i],
    ['stun', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Stun Recovery|Stun Buildup with Quarterstaves|Stun Threshold while on (?:Full|Low) Life)$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Light Radius|Bolt Speed|Knockback Distance|Movement Speed while (?:in Stealth|Sprinting))$/i],
    ['duration', /^(?:[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Jagged Ground Duration|Charm Effect Duration|Warcry Duration|Area of Effect of Curses|Area of Effect of (?:Banner|Fragment|Warcry) Skills)|(?:Banner|Fragment) Skills have [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Duration|Detonation Time|Area of Effect))$/i],
    ['cost', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Mana Cost Efficiency of Skills used by Totems|Life Cost of Skills|Mana Cost of Skills)$/i],
    ['skill-mechanic', /^[+-]?\d+(?:\.\d+)?% increased (?:effect of (?:Withered|Puppet Master)|Effect of Curses on you|Effect of your Mark Skills|effect of Fully Broken Armour|Armour Break taken|Culling Strike Threshold|total Power counted by Warcries|Glory generation for Banner Skills)$/i],
    ['skill-mechanic', /^(?:You can apply [+-]?\d+ Maximum Impales on targets|[+-]?\d+ to maximum number of Summoned Totems|[+-]?\d+ to Buried Blade Limit|Select a Warband to reveal new Passive Skills)$/i],
    ['skill-mechanic', /^(?:[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Crossbow Reload Speed|Parry Hit Area of Effect|Seal gain frequency|Remnants you create have increased effect)|(?:Remnants|Remnants you create) (?:can be collected from [+-]?\d+(?:\.\d+)?% further away|have [+-]?\d+(?:\.\d+)?% increased effect))$/i],
    ['cost', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana) Cost of Skills$/i],
    ['cost', /^[+-]?\d+(?:\.\d+)?% increased (?:Life|Mana) Cost Efficiency$/i],
    ['cost', /^[+-]?\d+(?:\.\d+)?% of Skill Mana Costs Converted to Life Costs$/i],
    ['routing', /^[+-]?\d+(?:\.\d+)?% of Damage is taken from Mana before Life$/i],
    ['rage', /^(?:Gain [+-]?\d+(?:\.\d+)? Rage (?:on Melee Hit|when Hit by an Enemy)|[+-]?\d+ to Maximum Rage)$/i],
    ['thorns', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Thorns Damage$/i],
    ['skill-mechanic', /^Meta Skills gain [+-]?\d+(?:\.\d+)?% increased Energy$/i],
    ['skill-mechanic', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:effect of Curses on you|Effect of your Mark Skills|Effect of Fully Broken Armour)$/i],
    ['skill-mechanic', /^Aura Skills have [+-]?\d+(?:\.\d+)?% increased Magnitudes$/i],
    ['skill-mechanic', /^Debuffs you inflict have [+-]?\d+(?:\.\d+)?% increased Slow Magnitude$/i],
    ['charge', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Frenzy|Power|Endurance) Charge Generation$/i],
    ['mitigation', /^Hits against you have [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Critical Damage Bonus$/i],
    ['mitigation', /^[+-]?\d+(?:\.\d+)?% of Damage is taken from Mana before Life$/i],
    ['mitigation', /^[+-]?\d+(?:\.\d+)?% of Armour also applies to (?:Fire|Cold|Lightning|Chaos) Damage$/i],
    ['conditional-offence', /^(?:Empowered|Ancestrally Boosted) Attacks deal [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage with Hits against (?:Blinded Enemies|Enemies affected by Elemental Ailments)$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage with (?:Ambushing|Plant) Skills$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Grenade|Hazard) Damage$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Spell Damage if you have consumed an Elemental Infusion Recently$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Damage if you've consumed an? (?:Frenzy|Power|Endurance) Charge in the past \d+ seconds$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Frenzy|Power|Endurance) Charge (?:Duration|Generation)$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Charm|Life Flask|Mana Flask) Charges gained$/i],
    ['duration', /^(?:Life|Mana) Flasks gain [+-]?\d+(?:\.\d+)? charges per Second$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% increased (?:Glory|Rage) generation$/i],
    ['duration', /^Inherent (?:Rage loss starts [+-]?\d+(?:\.\d+)? seconds later|loss of Rage is [+-]?\d+(?:\.\d+)?% slower)$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Pin Duration|Shade Duration|Curse Magnitudes|effect of (?:Arcane Surge|Archon Buffs) on you)$/i],
    ['duration', /^(?:Debuffs|Buffs) on you expire [+-]?\d+(?:\.\d+)?% (?:faster|slower)$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Blind Effect|Exposure Effect|Magnitude of (?:Ignite|Poison|Bleeding) you inflict|Immobilisation Buildup)$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Slowing Potency of Debuffs on You$/i],
    ['minion', /^(?:Minions|Companions) gain [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Movement Speed|Attack Speed|Cast Speed)$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:(?:Spell|Attack|Physical|Fire|Cold|Lightning|Chaos|Elemental) )?(?:Damage|Critical Damage Bonus|Critical (?:Hit|Strike) Chance|Attack Speed|Cast Speed) (?:if you(?:'ve| have| haven't| have not) dealt a Critical Hit (?:Recently|in the past \d+ seconds)|if you haven't dealt a Critical Hit Recently)$/i],
    ['conditional-offence', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:(?:Attack|Spell) )?Damage (?:while Surrounded|while Shapeshifted|while your Companion is in your Presence|against (?:Bleeding|Blinded) Enemies)$/i],
    ['penetration', /^Damage Penetrates [+-]?\d+(?:\.\d+)?% (?:of Enemy )?(?:Fire|Cold|Lightning|Chaos|Elemental) Resistances?$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana|Energy Shield) Regeneration Rate while (?:stationary|moving)$/i],
    ['recovery', /^Regenerate [+-]?\d+(?:\.\d+)?% of maximum (?:Life|Mana|Energy Shield) per second while (?:stationary|moving)$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Movement Speed Penalty from using (?:Fire|Cold|Lightning|Chaos|Physical) Skills while moving$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Movement Speed Penalty from using Skills while moving$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Cooldown Recovery Rate|(?:Frenzy|Power|Endurance) Charge Duration|Endurance, Frenzy and Power Charge Duration|Archon Buff duration|Armour Break Duration|Curse Duration|Elemental Infusion Duration|Parried Debuff Duration|Hazard Duration|Totem Duration)$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Effect of Chill on you|Electrocute Buildup|Duration of Damaging Ailments on Enemies)$/i],
    ['ailment', /^(?:Ignites|Poisons) you inflict deal Damage [+-]?\d+(?:\.\d+)?% faster$/i],
    ['ailment', /^Bleeding you inflict deals damage [+-]?\d+(?:\.\d+)?% faster$/i],
    ['minion', /^Shades have [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) maximum Life$/i],
    ['minion', /^Minions Revive [+-]?\d+(?:\.\d+)?% faster$/i],
    ['minion', /^(?:Minions|Companions) have [+-]?\d+(?:\.\d+)?% to (?:all (?:Elemental )?Resistances|(?:Fire|Cold|Lightning|Chaos) Resistance)$/i],
    ['minion', /^(?:Minions|Companions) have [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Critical Damage Bonus|Critical (?:Strike|Hit) Chance|Movement Speed|Accuracy Rating|Cast Speed)$/i],
    ['area', /^Spell Skills have [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Area of Effect$/i],
    ['area', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Hazard Area of Effect$/i],
    ['mitigation', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Block chance$/i],
    ['stun', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Stun Threshold$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Freeze Buildup|Flammability Magnitude|Magnitude of Ailments you inflict)$/i],
    ['flask', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana) Flask Charges gained$/i],
    ['mitigation', /^Gain Deflection Rating equal to [+-]?\d+(?:\.\d+)?% of Evasion Rating$/i],
    ['mitigation', /^[+-]?\d+(?:\.\d+)?% of Armour also applies to Elemental Damage$/i],
    ['armour-break', /^Break [+-]?\d+(?:\.\d+)?% (?:increased|reduced) Armour$/i],
    ['stun', /^Add [+-]?\d+(?:\.\d+)?% of maximum Energy Shield to your Stun Threshold$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced) (?:Elemental Ailment Threshold|Ignite Magnitude)$/i],
    ['ailment', /^Add [+-]?\d+(?:\.\d+)?% of maximum Energy Shield to your Ailment Threshold$/i],
    ['minion', /^(?:[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Minion|Companion) (?:Damage|Life|Speed)|(?:Minions|Companions) (?:deal|have) [+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Damage|maximum Life|Attack Speed|Cast Speed))$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana|Energy Shield) (?:Regeneration Rate|Recovery Rate)$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% of Damage taken Recouped as (?:Life|Mana|Energy Shield)$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) amount of (?:Life|Mana|Energy Shield) Leeched$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana|Energy Shield) Leech (?:Rate|Duration)$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana|Energy Shield) Recovery Rate$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Energy Shield Recharge Rate$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% of (?:Physical|Elemental|Fire|Cold|Lightning|Chaos) Damage taken Recouped as (?:Life|Mana|Energy Shield)$/i],
    ['recovery', /^Recover [+-]?\d+(?:\.\d+)?% of maximum (?:Life|Mana|Energy Shield) on Kill$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% increased speed of Recoup Effects$/i],
    ['recovery', /^[+-]?\d+(?:\.\d+)?% faster start of Energy Shield Recharge$/i],
    ['recovery', /^Regenerate [+-]?\d+(?:\.\d+)?% of maximum (?:Life|Mana|Energy Shield) per second$/i],
    ['ailment', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:chance to (?:Shock|Ignite|Freeze|Poison|inflict Ailments)|(?:Poison|Bleeding|Ignite|Shock|Chill|Freeze) Duration|Magnitude of (?:Poison|Bleeding|Shock|Chill) you inflict)$/i],
    ['flask', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life|Mana) Recovery from Flasks$/i],
    ['flask', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Life and Mana Recovery from Flasks|Flask Effect Duration|Flask Charges gained)$/i],
    ['movement', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Movement Speed$/i],
    ['duration', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Skill Effect Duration$/i],
    ['area', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Area of Effect(?: for Attacks)?$/i],
    ['area', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Presence Area of Effect$/i],
    ['projectile', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Projectile Speed$/i],
    ['stun', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Stun Buildup$/i],
    ['other-actor', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) Totem (?:Damage|Life|Placement speed)$/i],
    ['other-actor', /^[+-]?\d+(?:\.\d+)?% (?:increased|reduced|more|less) (?:Warcry Speed|Warcry Cooldown Recovery Rate)$/i],
    ['conversion', /^[+-]?\d+(?:\.\d+)?% of (?:Physical|Fire|Cold|Lightning|Chaos) Damage Converted to (?:Physical|Fire|Cold|Lightning|Chaos) Damage$/i],
  ];
  return families.find(([, pattern]) => pattern.test(line))?.[0];
}
