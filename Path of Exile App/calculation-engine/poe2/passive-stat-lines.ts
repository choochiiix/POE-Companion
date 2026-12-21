import type { Poe2DefenceItemClass, Poe2Modifier, Poe2Stat } from './model.ts';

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

/** Translate only simple, unambiguous source lines; everything else is reported. */
export function mapOrdinaryPassiveStatLine(
  text: string, id: string, context?: OrdinaryPassiveContext,
): Poe2Modifier[] | undefined {
  const line = plainStatText(text.trim())
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  const channel = /^Channelling Skills deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Damage$/i.exec(line);
  const triggered = /^Triggered Spells deal ([+-]?\d+(?:\.\d+)?)% (increased|reduced|more|less) Spell Damage$/i.exec(line);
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
  'mitigation' | 'armour-break';

export function deferredPassiveFamily(text: string): DeferredPassiveFamily | undefined {
  const line = text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
  // Conditions on player damage can affect hits, so only recognize complete families.
  const families: readonly [DeferredPassiveFamily, RegExp][] = [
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
