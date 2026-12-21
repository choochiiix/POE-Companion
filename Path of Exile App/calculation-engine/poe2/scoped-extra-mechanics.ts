import type { Poe2IssueDomain, Poe2Modifier } from './model.ts';
import type { Poe2LineContext } from './scoped-stat-lines.ts';

function plain(text: string): string {
  return text.trim().replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g,
    (_match, key: string, display: string | undefined) => display ?? key)
    .replace(/[.,;]+$/, '').replace(/\s+/g, ' ');
}

/** Flat critical damage bonus from a selected two-handed melee weapon. */
export function mapExtraScopedStatLine(
  text: string, id: string, context?: Poe2LineContext,
): Poe2Modifier[] | undefined {
  const line = plain(text);
  const heraldCrit = /^\+(\d+(?:\.\d+)?)% to Critical Hit Chance of Herald Skills$/i.exec(line);
  if (heraldCrit) {
    if (!context?.kind || context.herald === undefined) return undefined;
    if (!context.herald) return [];
    return [{ id, stat: 'critChance', kind: 'BASE', value: Number(heraldCrit[1]),
      scope: 'global', skillId: context.skillId, skillKind: context.kind }];
  }
  const shieldDamage = /^(\d+(?:\.\d+)?)% (increased|reduced|more|less) Damage with Shield Skills$/i.exec(line);
  if (shieldDamage) {
    if (!context?.skillTypes) return undefined;
    if (!context.skillTypes.some(type => type.toLowerCase() === 'shieldskill')) return [];
    const direction = shieldDamage[2]!.toLowerCase();
    return [{ id, stat: 'damage', kind: direction === 'more' || direction === 'less' ? 'MORE' : 'INC',
      value: Number(shieldDamage[1]) * (direction === 'less' || direction === 'reduced' ? -1 : 1),
      scope: 'global', skillId: context.skillId }];
  }
  const tagged = /^Detonator Skills have (\d+(?:\.\d+)?)% (increased|reduced) Damage$/i.exec(line) ??
    /^(\d+(?:\.\d+)?)% (increased|reduced) (Damage) with Detonator Skills$/i.exec(line);
  if (tagged) {
    if (!context?.skillTypes) return undefined;
    if (!context.skillTypes.some(type => type.toLowerCase() === 'detonator')) return [];
    return [{ id, stat: 'damage', kind: 'INC', value: Number(tagged[1]) *
      (tagged[2]!.toLowerCase() === 'reduced' ? -1 : 1), scope: 'global', skillId: context.skillId }];
  }
  const match = /^\+(\d+(?:\.\d+)?)% to Critical Damage Bonus with Two Handed Melee Weapons$/i.exec(line);
  if (!match || !context?.kind) return undefined;
  if (context.kind !== 'attack' || context.meleeWeapon === false || context.weaponHands === 1) return [];
  if (context.meleeWeapon === undefined || context.weaponHands === undefined) return undefined;
  return [{ id, stat: 'critMultiplier', kind: 'BASE', value: Number(match[1]),
    scope: 'global', skillId: context.skillId, skillKind: 'attack' }];
}

/** Complete source clauses for distinct mechanics without a numeric model. */
export function deferredExtraTreeMechanicDomains(text: string): readonly Poe2IssueDomain[] | undefined {
  const line = plain(text);
  const rules: readonly [RegExp, readonly Poe2IssueDomain[]][] = [
    [/^\+\d+ to Maximum Energy Shield per \d+ Maximum Life$/i, ['energyShield']],
    [/^Invocation Spells have \d+% (?:increased|reduced) Critical Damage Bonus$/i, ['offence']],
    [/^\d+% increased Projectile Damage if you've dealt a Melee Hit in the past eight seconds$/i, ['offence']],
    [/^\d+% increased (?:Fire|Cold|Lightning) Damage while affected by Herald of (?:Ash|Ice|Thunder)$/i, ['offence']],
    [/^\d+% increased Attack Speed (?:if you've killed Recently|while not on Low Mana)$/i, ['offence']],
    [/^\d+% increased Evasion Rating if you've Dodge Rolled Recently$/i, ['evasion']],
    [/^\d+% increased Evasion Rating while Parrying$/i, ['evasion']],
    [/^\d+% increased Movement Speed while Surrounded$/i, ['movement']],
    [/^\d+% of Evasion Rating also grants Elemental Damage reduction$/i, ['mitigation']],
    [/^Converts all Evasion Rating to Armour$/i, ['evasion', 'armour']],
    [/^\d+% more Armour from Equipped Body Armour$/i, ['armour']],
    [/^Take \d+% less Damage$/i, ['mitigation']],
    [/^\d+% increased Mana Cost Efficiency of Channelling Skills$/i, ['cost']],
    [/^\d+% increased Mana Cost Efficiency while on Low Mana$/i, ['cost']],
    [/^Skills gain a Base Life Cost equal to Base Mana Cost$/i, ['cost']],
    [/^\d+% chance for Projectiles to Pierce Enemies within \d+(?:\.\d+)?m distance of you$/i, ['projectile']],
    [/^Thorns Damage has \d+% chance to ignore Enemy Armour$/i, ['thorns']],
    [/^\d+% increased Spell Damage if you have Shapeshifted to Human form Recently$/i, ['offence']],
    [/^Boosted Skills have a \d+% chance to Intimidate on hit$/i, ['offence']],
    [/^\d+% increased Damage while affected by a Herald$/i, ['offence']],
    [/^\d+% increased Stun Buildup with Melee Damage$/i, ['stunThreshold']],
    [/^\+?\d+ to Stun Threshold per (?:Dexterity|Strength|Intelligence)$/i, ['stunThreshold']],
    [/^Temporary Minion Skills have \+\d+ to Limit of Minions summoned$/i, ['minion']],
    [/^\d+% increased Freeze Buildup with Empowered Attacks$/i, ['ailment']],
    [/^Skills which require Glory generate \d+ Glory every \d+ seconds$/i, ['offence']],
    [/^\+\d+ Charm Slot$/i, ['recovery', 'mitigation']],
    [/^\+\d+ to Maximum Darkness$/i, ['mitigation']],
  ];
  return rules.find(([pattern]) => pattern.test(line))?.[1];
}
