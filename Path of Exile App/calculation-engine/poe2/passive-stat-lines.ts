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
