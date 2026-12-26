import { handClass, restrictionFit } from '../../../../calculation-engine/poe2/discovery/weapons.ts';
import type { ItemRecord, SkillRecord, TheoryRelation, TreeNode } from './theory-data.ts';

// Relationships are evidence for investigation. A tag is not a damage component,
// and an entire modifier must match before any part of it can create an edge.
const plainText = (text: string) => text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1')
  .replace(/\s+/g, ' ').trim();

function scopes(gem: SkillRecord) {
  const grants = gem.skillDefinitions.filter(definition => definition.primary);
  const primary = grants.length === 1 ? grants[0] : gem.skillDefinitions.length === 1 ? gem.skillDefinitions[0] : undefined;
  const keys = new Set<string>();
  if (!primary || !gem.selectable || gem.kind !== 'active') return keys;
  const types = new Set(primary.types);
  keys.add('level:All');
  for (const type of ['Fire', 'Cold', 'Lightning', 'Chaos', 'Physical', 'Minion', 'Melee',
    'Spell', 'Attack', 'Projectile', 'Bow', 'Trap', 'Warcry', 'Curse', 'Totem', 'Slam']) {
    if (types.has(type)) keys.add('level:' + type);
  }
  if (types.has('Minion') && types.has('CreatesMinion')) {
    keys.add('damage:Minion');
    if (types.has('Duration')) keys.add('duration:Minion');
  }
  if (['Minion', 'Totem', 'Trap', 'Mine', 'Proxy', 'Trigger', 'Triggered', 'InbuiltTrigger']
    .some(type => types.has(type))) return keys;
  if (types.has('Duration')) keys.add('duration:Skill');
  if (types.has('Area')) {
    keys.add('area:Area');
    for (const type of ['Attack', 'Spell', 'Warcry', 'Slam', 'Banner', 'Herald']) {
      if (types.has(type)) keys.add('area:' + type);
    }
  }
  if (!types.has('Hit')) return keys;
  keys.add('damage:Hit');
  for (const type of ['Spell', 'Attack', 'Projectile', 'Melee']) {
    if (types.has(type)) keys.add('damage:' + type);
  }
  if (types.has('AreaSpell') && types.has('Spell')) keys.add('damage:Spell Area');
  if (types.has('Area') && types.has('Attack')) keys.add('damage:Attack Area');
  if (types.has('Spell') && primary.manuallyCasted) keys.add('speed:Cast');
  if (types.has('Attack')) keys.add('speed:Attack');
  if (primary.manuallyCasted) keys.add('speed:Skill');
  if (types.has('Projectile')) keys.add('speed:Projectile');
  for (const type of ['Spear', 'Bow', 'Crossbow', 'Flail', 'Quarterstaff']) {
    if (!types.has(type) || !types.has('Attack')) continue;
    keys.add('weapon:' + type);
  }
  const damage = primary.calculation?.damage ?? primary.calculation?.levels?.find(row => row.level === 1)?.damage;
  if (damage) for (const [kind, range] of Object.entries(damage)) {
    if (range && range.max > 0) keys.add('damage:' + kind[0].toUpperCase() + kind.slice(1));
  }
  const first = primary.statSets[0];
  for (const line of first?.levels[0]?.statLines ?? []) {
    const roll = plainText(line.text).match(/^Deals [0-9.]+ to [0-9.]+ (Physical|Fire|Lightning|Cold|Chaos) Damage$/);
    if (roll) keys.add('damage:' + roll[1]);
  }
  for (const element of ['Fire', 'Cold', 'Lightning']) {
    if (keys.has('damage:' + element)) {
      keys.add('damage:Elemental');
      keys.add('penetration:' + element);
    }
  }
  return keys;
}

const amount = '(?:[1-9]\\d*|\\([1-9]\\d*-[1-9]\\d*\\))';
const patterns = [
  ['level', '^\\+' + amount + ' to Level of all (\\w+) Skills$'],
  ['level:All', '^\\+' + amount + ' to Level of all Skills$'],
  ['damage', '^' + amount + '% increased ([A-Za-z ]+) Damage$'],
  ['damage:Hit', '^' + amount + '% increased Damage$'],
  ['damage:Minion', '^Minions deal ' + amount + '% increased Damage$'],
  ['speed', '^' + amount + '% increased (Cast|Attack|Skill|Projectile) Speed$'],
  ['duration:Skill', '^' + amount + '% increased Skill Effect Duration$'],
  ['duration:Minion', '^' + amount + '% increased Minion Duration$'],
  ['area:Area', '^' + amount + '% increased Area of Effect$'],
  ['area:Attack', '^' + amount + '% increased Area of Effect for Attacks$'],
  ['area', '^(Spell|Slam|Banner|Warcry|Herald) Skills have ' + amount + '% increased Area of Effect$'],
  ['penetration', '^Damage Penetrates ' + amount + '% (Lightning|Fire|Cold) Resistance$'],
  ['weapon', '^' + amount + '% increased (?:Attack Speed|Damage) with (Spear|Bow|Crossbow|Flail)s$'],
  ['weapon:Quarterstaff', '^' + amount + '% increased (?:Attack Speed|Damage) with Quarterstaves$'],
].map(([family, pattern]) => ({ family, expression: new RegExp(pattern) }));

function clause(line: string) {
  const plain = plainText(line);
  for (const { family, expression } of patterns) {
    const match = plain.match(expression);
    if (match) return { key: match[1] ? family + ':' + match[1] : family, plain };
  }
}

const conditions: Record<string, string> = {
  level: 'Requires a matching grant and a supported gem level within its cap.',
  speed: 'Action and projectile speeds affect different stages. Cooldowns and repeat limits still apply.',
  duration: 'Applies to the matching duration. Uptime and damage per second require separate evidence.',
  area: 'Applies to the area component. It does not establish extra hits or overlaps.',
  penetration: 'Requires a hit dealing the named element and an applicable enemy resistance.',
  weapon: 'Requires the matching equipped weapon and a compatible attack.',
};

// Only flag a definite conflict between two sources. Leave unspecified gear open.
export function pairingConflict(gem: SkillRecord, item: ItemRecord) {
  const slots = Array.isArray(item.allowedSlots) ? item.allowedSlots : [];
  if (!item.itemClass || !slots.length) return;
  const type = handClass(item.itemClass, item.tags);
  const restrictions = [gem.card?.weapons?.split(',') ?? [], gem.weaponTypes];
  for (const list of restrictions) {
    const allowed = list.map(value => value.trim()).filter(Boolean);
    if (allowed.length && slots.every(slot => {
      if (slot === 'main-hand') return restrictionFit(allowed, type) === 'no';
      if (slot === 'off-hand') return restrictionFit(allowed, type === 'Quiver' ? 'Bow' : undefined, type) === 'no';
      return false;
    })) return gem.name + ' requires ' + allowed.join(' or ') + '.';
  }
}

export function interactions(gems: SkillRecord[], items: ItemRecord[], nodes: TreeNode[], skillId?: string, itemId?: string, scope: 'summary' | 'tree' = 'summary') {
  const results: TheoryRelation[] = [];
  const profiles = gems.filter(gem => itemId || gem.id === skillId).map(gem => ({gem, keys: scopes(gem)}));
  function consider(target: TreeNode | ItemRecord, lines: string[], kind: TheoryRelation['kind']) {
    const passive = kind === 'skill-passive' || kind === 'skill-ascendancy';
    const weapon = !passive && Array.isArray(target.allowedSlots) && target.allowedSlots.includes('main-hand');
    const effects = [...new Set(lines)].map(clause).filter(effect => !!effect)
      .filter(effect => !weapon || !['damage:Physical', 'speed:Attack'].includes(effect.key));
    if (!effects.length) return;
    for (const {gem, keys} of profiles) {
      const matches = effects.filter(row => keys.has(row.key));
      if (!matches.length) continue;
      const sourceId = itemId ?? gem.id;
      const targetId = itemId ? gem.id : target.id;
      const context = passive
        ? 'Allocate a connected path' + (target.ascendancyName ? ' as ' + target.ascendancyName : '') + '.'
        : 'Equip the variant with this modifier and meet its requirements.';
      const conditionsForMatch = matches.map(row => {
        const [family, scope] = row.key.split(':');
        return conditions[family] ?? (scope === 'Minion'
          ? 'Only damage dealt by the summoned minion is in scope.'
          : 'Only the matching hit component is considered. Conversion and secondary effects can change the result.');
      });
      results.push({
        id: [kind, sourceId, targetId].join(':'), kind, sourceId, targetId,
        explanation: (target.name || 'Passive') + ' · ' + matches.map(row => row.plain).join(' · ') +
          '. ' + gem.name + ' matches the ' + [...new Set(matches.map(row => row.key.split(':')[1]))].join(' / ') + ' scope.',
        conditions: [...new Set([context, ...conditionsForMatch])], status: 'conditional',
        sourceRefs: [{ dataset: 'RePoE', recordId: gem.id }, { dataset: passive ? 'GGG tree' : 'PoB2', recordId: target.id }],
      });
    }
  }
  for (const item of items) {
    if (itemId && item.id !== itemId) continue;
    consider(item, [...(item.implicit ?? []), ...(item.explicit ?? [])].map(mod => mod.text ?? ''), itemId ? 'item-skill' : 'skill-item');
  }
  if (!itemId) for (const node of nodes) {
    if (node.type === 'masteryMarker') continue;
    if (scope === 'summary' && !node.isNotable && !node.isKeystone && !node.ascendancyId) continue;
    consider(node, node.stats ?? [], node.ascendancyId ? 'skill-ascendancy' : 'skill-passive');
  }
  return results;
}

let pendingSkill: string | undefined;
export function exploreSkill(id: string) { pendingSkill = id; location.hash = 'theorycrafting'; }
export function takeSkill() {
  const id = pendingSkill;
  pendingSkill = undefined;
  return id;
}
