import type { ItemRecord, SkillRecord, TheoryRelation, TreeNode } from './theory-data.ts';

// Match complete, unconditional modifier clauses to the primary granted skill.
// A Fire tag alone does not establish that a skill actually deals fire damage.
function scopes(gem: SkillRecord) {
  const primary = gem.skillDefinitions.find(skill => skill.primary) ?? gem.skillDefinitions[0];
  const types = new Set(primary?.types);
  const keys = new Set<string>();
  if (!primary || !gem.selectable || gem.kind !== 'active') return keys;
  for (const type of ['Fire', 'Cold', 'Lightning', 'Chaos', 'Physical', 'Minion', 'Melee', 'Spell', 'Projectile']) {
    if (types.has(type)) keys.add('level:' + type);
  }
  if (!types.has('Hit') || ['Minion','Totem','Trap','Mine','Proxy','Trigger','Triggered'].some(t => types.has(t))) return keys;
  for (const type of ['Spell', 'Attack', 'Projectile', 'Melee']) {
    if (types.has(type)) keys.add('damage:' + type);
  }
  if (types.has('AreaSpell') && types.has('Spell')) keys.add('damage:Spell Area');
  if (types.has('Spell') && primary.manuallyCasted) keys.add('speed:Cast');
  if (types.has('Attack')) keys.add('speed:Attack');
  const damage = primary.calculation?.damage ?? primary.calculation?.levels?.[1]?.damage;
  if (damage) for (const [kind, range] of Object.entries(damage)) {
    if (range && range.max > 0) keys.add('damage:' + kind[0].toUpperCase() + kind.slice(1));
  }
  for (const line of primary.statSets[0]?.levels[0]?.statLines ?? []) {
    const roll = line.text.replace(/[\[\]]/g, '').match(/^Deals [0-9.]+ to [0-9.]+ (Physical|Fire|Lightning|Cold|Chaos) Damage$/);
    if (roll) keys.add('damage:' + roll[1]);
  }
  return keys;
}

function clause(line: string) {
  const plain = line.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').trim();
  const amount = '(?:[1-9]\\d*|\\([1-9]\\d*-[1-9]\\d*\\))';
  for (const [key, pattern] of [
    ['level', '^\\+' + amount + ' to Level of all (\\w+) Skills$'],
    ['damage', '^' + amount + '% increased ([A-Za-z ]+) Damage$'],
    ['speed', '^' + amount + '% increased (Cast|Attack) Speed$'],
  ]) {
    const match = plain.match(new RegExp(pattern));
    if (match) return { key: key + ':' + match[1], plain };
  }
}

export function interactions(gems: SkillRecord[], items: ItemRecord[], nodes: TreeNode[], skillId?: string, itemId?: string) {
  const results: TheoryRelation[] = [];
  const profiles = gems.filter(gem => itemId || gem.id === skillId).map(gem => ({gem, keys: scopes(gem)}));
  function consider(target: TreeNode | ItemRecord, lines: string[], kind: TheoryRelation['kind']) {
    const effects = lines.map(clause).filter(effect => !!effect);
    if (!effects.length) return;
    for (const {gem, keys} of profiles) {
      const effect = effects.find(row => keys.has(row.key));
      if (!effect) continue;
      const passive = kind === 'skill-passive' || kind === 'skill-ascendancy';
      const sourceId = itemId ?? gem.id;
      const targetId = itemId ? gem.id : target.id;
      const [family, scope] = effect.key.split(':');
      const context = passive
        ? 'Allocate a connected path' + (target.ascendancyName ? ' as ' + target.ascendancyName : '') + '.'
        : 'Equip the variant with this modifier and meet its requirements.';
      const condition = family === 'level' ? 'Applies to the matching skill level, subject to its level cap.'
        : family === 'speed' ? 'Applies to the action time, not cooldown recovery.'
        : 'Only the matching hit component is considered. Conversion and secondary effects can change the result.';
      results.push({
        id: [kind, sourceId, targetId].join(':'), kind, sourceId, targetId,
        explanation: target.name + ' grants “' + effect.plain + '”. ' + gem.name + ' matches its ' + scope + ' scope.',
        conditions: [context, condition], status: 'conditional',
        sourceRefs: [{ dataset: 'RePoE', recordId: gem.id }, { dataset: passive ? 'GGG tree' : 'PoB2', recordId: target.id }],
      });
    }
  }
  for (const item of items) {
    if (itemId && item.id !== itemId) continue;
    consider(item, (item.explicit ?? []).map(mod => mod.text ?? ''), itemId ? 'item-skill' : 'skill-item');
  }
  if (!itemId) for (const node of nodes) {
    if (!node.isNotable && !node.isKeystone && !node.ascendancyId) continue;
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
