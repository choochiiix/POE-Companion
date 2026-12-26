const names: Record<string, string> = {
  'trigger:fire': 'Trigger a socketed Fire spell',
  'trigger:eruption': 'Trigger an eruption on an Ignited enemy',
  'payoff:ailments': 'Increase damage taken for distinct elemental ailments',
  'payoff:player-ailments': 'Increase your damage per elemental ailment type',
  'event:you-ignite': 'Ignite an enemy yourself',
  'used:attack': 'Use an Attack yourself',
  'self:physical': 'Take Physical damage yourself',
  'self:chaos-over-time': 'Take Chaos damage over time',
  'loss:life': 'Lose Life',
  'loss:mana': 'Lose Mana',
  'loss:energy-shield': 'Lose Energy Shield',
  'recovery:life:offset': 'Life regeneration',
  'recovery:mana:offset': 'Mana regeneration',
  'recovery:energy-shield:offset': 'Energy Shield regeneration',
  'mitigation:physical:hit': 'Armour against Physical hits',
  'mitigation:chaos:over-time': 'Chaos Resistance',
  'self:fire': 'Take Fire damage yourself',
  'hit:melee': 'Land a melee attack hit',
  'hit:strike': 'Use a Strike yourself and hit',
  'hit:attack': 'Deliver an attack hit',
  'hit:spell': 'Deliver a spell hit',
  'payload:fire': 'Socket an eligible Fire spell',
  'delivery:repeat:attack': 'Repeat an empowered attack',
  'target:corpse': 'Find a destructible corpse',
  'target:consumable-ailment': 'Have the required ailment available to consume',
  'event:corpse-consumed': 'Complete the ritual and consume the corpse',
  'event:freeze': 'Freeze an enemy',
  'event:electrocute': 'Electrocute an enemy',
  'event:pin': 'Pin an enemy',
  'condition:persistent-skill-active': 'Activate the persistent skill',
  'event:third-quick-use': 'Use this same attack three times in quick succession',
  'attack:final-strike-enabled': 'Use an attack with a Final Strike',
  'event:heavy-stun': 'Heavy Stun the target',
  'hit:sand-disk': 'Hit with the specified Sand Disk',
  'damage:hit': 'Establish that the damage is a hit',
  'damage:dot': 'Establish damage over time',
  'state:ignite': 'The target is already Ignited',
  'hit:quarterstaff': 'Hit with a quarterstaff',
  'self:fire:hit': 'Establish that the self-damage is a Fire hit',
  'test:shock': 'Pass the Shock chance check on this enemy',
  'jewel:access': 'Allocate a Jewel Socket or use Gloves with a verified Jewel Socket',
  'test:ignite': 'Pass the Ignite chance check from Flammability',
  'test:freeze': 'Reach 100% Freeze buildup on this enemy',
  'test:chill': 'Meet the minimum Chill magnitude',
  'test:electrocute': 'Reach the Electrocute threshold on this enemy',
};
export const titleCase = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export function factLabel(fact: string): string {
  if (Object.hasOwn(names, fact)) return names[fact]!;
  const [prefix, ...parts] = fact.split(':');
  const text = parts.join(' ').replace(/[-_]/g, ' ');
  if (prefix === 'augment') {
    if (parts[0] === 'socket' || parts[0] === 'bonded') {
      const name = parts[2]
        ?.split('/')
        .pop()
        ?.replace(/([a-z])([A-Z])/g, '$1 $2');
      return (
        (parts[0] === 'bonded' ? 'Verify the bonded effect of ' : 'Place ') +
        (name || 'this augment') +
        ' on ' +
        parts[1]
      );
    }
    if (parts[0]?.startsWith('socketed-'))
      return 'Equipped ' + titleCase(text.replace('socketed ', '')) + ' count';
  }
  if (prefix === 'jewel' && parts[0] === 'socketed')
    return 'Socket the Jewel carrying this exact modifier';
  if (prefix === 'item' && parts[0] === 'level') return 'Base item level';
  if (prefix === 'affix')
    return parts[0] === 'rolled'
      ? 'Check the roll for ' + parts[1]?.replace(/([a-z])([A-Z])/g, '$1 $2')
      : 'Check that this base can roll ' + parts[1];
  if (prefix === 'access')
    return (
      'Verify the equipment granting ' +
      text
        .split('/')
        .pop()!
        .replace(/^SkillGem/, '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
    );
  if (prefix === 'charge') {
    const [kind, state] = parts;
    if (kind === 'benefit') return titleCase(state ?? '') + ' Charge scaling';
    if (kind === 'payoff') return 'Charge payoff';
    if (state === 'spent-recently') return 'Recently spent a ' + titleCase(kind ?? '') + ' Charge';
    return titleCase(kind ?? '') + ' Charge ' + (state ?? '').replaceAll('-', ' ');
  }
  if (prefix === 'hit') return 'Deal ' + titleCase(text) + ' damage with a hit';
  if (prefix === 'can') return 'Allow hits to contribute to ' + titleCase(text);
  if (prefix === 'state') return titleCase(text) + ' on this enemy';
  if (prefix === 'weapon') return 'Equip a ' + text;
  if (prefix === 'attribute') return titleCase(text);
  if (prefix === 'distinct')
    return 'Maintain ' + text + ' distinct elemental ailments on one enemy';
  return titleCase(fact.replace(/[:_-]+/g, ' '));
}
export function weaponName(input: string): string {
  const raw = input.toLowerCase().trim().replace(/[_ ]+/g, '-');
  return (
    (
      {
        warstaff: 'quarterstaff',
        warstaves: 'quarterstaff',
        quarterstaves: 'quarterstaff',
        'dual-swords': 'dual-sword',
        'one-handed-sword': 'one-hand-sword',
        'two-handed-sword': 'two-hand-sword',
      } as Record<string, string>
    )[raw] ?? raw
  );
}

/** The item catalog's internal Warstaff class is Quarterstaff in player skill
 * requirements. Raw slot and source text remain available in the inspector. */
export function displayItemClass(itemClass: string | undefined) {
  return itemClass && weaponName(itemClass) === 'quarterstaff' ? 'Quarterstaff' : itemClass;
}
