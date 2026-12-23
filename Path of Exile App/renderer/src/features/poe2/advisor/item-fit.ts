import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, itemStableId, type Poe2EquipmentSlot } from '../character-model.ts';
import type { ItemRecord, TheoryRelation } from '../theory-data.ts';
import type { DamageType, Profile } from './types.ts';

type Status = 'candidate' | 'review' | 'equipped' | 'blocked';
export type ItemFit = { id: string; name: string; slots: string[]; explanation: string; risks: string[]; status: Status };
const elements = new Set<DamageType>(['Fire','Cold','Lightning']);
const classes = new Set(['Unarmed','One Hand Mace','Two Hand Mace','One Hand Sword','Two Hand Sword','One Hand Axe','Two Hand Axe',
  'Dagger','Bow','Spear','Crossbow','Warstaff','Staff','Claw','Wand','Sceptre','Flail','Talisman','TowerShield','Targe','CrestShield','Buckler','Focus','Quiver']);
const twoHand = /^(?:Two Hand |Bow$|Crossbow$|Staff$|Warstaff$)/i;
const oneHand = /^(?:One Hand |Wand$|Sceptre$|Dagger$|Claw$|Flail$|Spear$)/i;
const plain = (text: string) => text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').replace(/\s+/g, ' ').trim();
const strings = (value: unknown) => Array.isArray(value) ? value.filter((row): row is string => typeof row === 'string') : [];

function activeSet(profile: Profile): 1 | 2 | 3 {
  const value = profile.draft.weaponSet ?? profile.group.weaponSet;
  return value === 2 || value === 3 ? value : 1;
}

function equipped(profile: Profile, slot: Poe2EquipmentSlot) {
  const set = activeSet(profile);
  if ((slot === 'main-hand' || slot === 'off-hand') &&
      (!isRecord(profile.draft.weaponSets) || !isRecord(profile.draft.weaponSets[String(set)]))) {
    const legacy = isRecord(profile.draft.equipment) ? profile.draft.equipment[slot] : undefined;
    return isRecord(legacy) ? legacy : null;
  }
  return getEquippedItem(profile.draft, slot, set);
}

function weaponClass(item: Record<string, unknown> | null, byId: Map<string, ItemRecord>): string | undefined {
  if (!item) return undefined;
  const base = typeof item.baseId === 'string' ? byId.get(item.baseId) : undefined;
  const raw = base?.itemClass ?? (typeof item.itemClass === 'string' ? item.itemClass : undefined);
  if (!raw) return undefined;
  if (raw === 'Quarterstaff') return 'Warstaff';
  const tags = [...strings(base?.tags), ...strings(item.tags), ...strings(item.sourceTags)];
  if (['Mace','Sword','Axe'].includes(raw)) {
    if (tags.includes('one_hand_weapon') || tags.includes('onehand')) return 'One Hand ' + raw;
    if (tags.includes('two_hand_weapon') || tags.includes('twohand')) return 'Two Hand ' + raw;
  }
  return raw;
}

function restrictionFit(restrictions: string[], main?: string, off?: string): 'yes' | 'no' | 'unknown' {
  if (!restrictions.length) return 'yes';
  const exact = restrictions.map(value => value === 'Quarterstaff' ? 'Warstaff' : value);
  const checks = exact.map(value => {
    if (classes.has(value)) return main ? (main === value ? 'yes' : classes.has(main) ? 'no' : 'unknown') : 'unknown';
    if (value === 'Dual Swords' || value === 'Dual Daggers') {
      const expected = value === 'Dual Swords' ? 'One Hand Sword' : 'Dagger';
      return main && off && classes.has(main) && classes.has(off) ? (main === expected && off === expected ? 'yes' : 'no') : 'unknown';
    }
    if (value === 'Armoured Shield') {
      if (!off) return 'unknown';
      if (['TowerShield','Targe','CrestShield'].includes(off)) return 'yes';
      return classes.has(off) ? 'no' : 'unknown';
    }
    if (value === 'Any Shield') {
      if (!off) return 'unknown';
      if (['Shield','TowerShield','Targe','CrestShield','Buckler'].includes(off)) return 'yes';
      return classes.has(off) ? 'no' : 'unknown';
    }
    // Broad weapon classes and source-specific conditions need the exact selected grant.
    return 'unknown';
  });
  return checks.includes('yes') ? 'yes' : checks.every(check => check === 'no') ? 'no' : 'unknown';
}

function slotFit(profile: Profile, item: ItemRecord, slot: Poe2EquipmentSlot, byId: Map<string, ItemRecord>) {
  const hard: string[] = [];
  const review: string[] = [];
  const mainItem = slot === 'main-hand' ? item : equipped(profile, 'main-hand');
  const offItem = slot === 'off-hand' ? item : equipped(profile, 'off-hand');
  const main = weaponClass(mainItem, byId) ?? (mainItem ? undefined : 'Unarmed');
  const off = weaponClass(offItem, byId);
  const hand = slot === 'main-hand' || slot === 'off-hand';
  if (hand) {
    const existing = equipped(profile, slot);
    if (existing && itemStableId(existing) !== item.id) review.push('Weapon replacement changes this active-set hand. Recheck local damage, timing and requirements.');
    if (mainItem && !main || offItem && !off) review.push('The exact equipped weapon class is unavailable.');
    if (off === 'Quiver' && main && classes.has(main) && main !== 'Bow') hard.push('A quiver requires a bow in the active main hand.');
    if (main && twoHand.test(main) && offItem && !(main === 'Bow' && off === 'Quiver')) {
      hard.push('This two-handed setup conflicts with the active off-hand item.');
    }
    if (off && oneHand.test(off) && (!mainItem || main && classes.has(main) && !oneHand.test(main))) {
      hard.push('The off-hand weapon needs a compatible one-handed main hand.');
    } else if (off && oneHand.test(off) && main && oneHand.test(main)) review.push('Check dual-wield applicability for the chosen skill and both hands.');
  }
  const restrictions = [
    profile.skill.card?.weapons?.split(',').map(value => value.trim()).filter(Boolean) ?? [],
    profile.skill.weaponTypes ?? [], profile.definition?.weaponRestrictions ?? [],
  ];
  for (const restriction of restrictions) {
    const fit = restrictionFit(restriction, main, off);
    if (fit === 'no' && hand) hard.push('Chosen skill requires ' + restriction.join(' / ') + '; this slot would use ' + (main ?? 'unknown') + (off ? ' / ' + off : '') + '.');
    else if (fit !== 'yes') review.push('Verify the chosen skill weapon requirement: ' + restriction.join(' / ') + '.');
  }
  if (hand && profile.attack && !profile.skill.card?.weapons && !profile.definition?.weaponRestrictions?.length && !profile.skill.weaponTypes?.length)
    review.push('The exact attack weapon restriction is not reported.');
  return { hard, review };
}

function sourceMatch(line: string, relation: TheoryRelation) {
  const explanation = plain(relation.explanation);
  return explanation === line || explanation.includes(' · ' + line + ' · ') ||
    explanation.includes(' · ' + line + '.') || explanation.includes('“' + line + '”');
}

function applicable(line: string, profile: Profile): boolean | undefined {
  const component = line.match(/\b(Physical|Fire|Cold|Lightning|Chaos) (?:Damage|Resistance)\b/)?.[1] as DamageType | undefined;
  if (/penetrates/i.test(line)) return profile.hit && !!component && profile.components.has(component);
  if (/increased Elemental Damage$/i.test(line)) return profile.hit && [...profile.components].some(type => elements.has(type));
  if (/increased (Physical|Fire|Cold|Lightning|Chaos) Damage$/i.test(line)) return profile.hit && !!component && profile.components.has(component);
  if (/Minions deal .* increased Damage/i.test(line)) return profile.minion && profile.types.has('CreatesMinion');
  const level = line.match(/to Level of all (\w+) Skills$/);
  if (level) return profile.types.has(level[1]);
  if (/to Level of all Skills$/i.test(line)) return true;
  if (/increased Cast Speed$/i.test(line)) return profile.spell && profile.manual;
  if (/increased Attack Speed$/i.test(line)) return profile.attack && profile.hit;
  if (/increased Skill Speed$/i.test(line)) return profile.manual;
  if (/increased Projectile Speed$/i.test(line)) return profile.types.has('Projectile');
  if (/increased Skill Effect Duration$/i.test(line)) return profile.types.has('Duration');
  if (/increased Minion Duration$/i.test(line)) return profile.minion && profile.types.has('Duration');
  if (/increased Area of Effect for Attacks$/i.test(line)) return profile.attack && profile.types.has('Area');
  const area = line.match(/^(Spell|Slam|Banner|Warcry|Herald) Skills have .* increased Area of Effect$/);
  if (area) return profile.types.has(area[1]) && profile.types.has('Area');
  if (/increased Area of Effect$/i.test(line)) return profile.types.has('Area');
  const scoped = line.match(/increased (Spell|Attack|Projectile|Melee|Spell Area|Attack Area) Damage$/);
  if (scoped) return profile.hit && scoped[1].split(' ').every(value => profile.types.has(value));
  if (/increased Damage$/i.test(line)) return profile.hit && !profile.minion;
  const wield = line.match(/ with (Spear|Bow|Crossbow|Flail)s$/)?.[1] ?? (/ with Quarterstaves$/.test(line) ? 'Quarterstaff' : undefined);
  if (wield) return profile.attack && profile.types.has(wield);
  return undefined;
}

function downsides(lines: string[], profile: Profile) {
  const hard: string[] = [];
  const review: string[] = [];
  for (const line of lines) {
    const noDamage = line.match(/^(?:You )?(?:Deal no|Cannot deal) (?:(Physical|Fire|Cold|Lightning|Chaos|Elemental) )?Damage$/i);
    if (noDamage && !profile.minion) {
      const type = noDamage[1]?.toLowerCase();
      const covered = [...profile.components].filter(component => !type || type === component.toLowerCase() || type === 'elemental' && elements.has(component));
      if (!type || covered.length && covered.length === profile.components.size) hard.push('Anti-synergy: ' + line + ' (blocks the evidenced damage components).');
      else if (covered.length || !profile.components.size) review.push('Check damage restriction: ' + line);
      continue;
    }
    if ((/Cannot use Projectile Attacks/i.test(line) && profile.attack && profile.types.has('Projectile')) ||
      (/Cannot use Shield Skills/i.test(line) && profile.types.has('ShieldSkill')) ||
      (/Cannot use Warcries/i.test(line) && profile.types.has('Warcry'))) {
      hard.push('Chosen skill is prohibited: ' + line);
    } else if (/\b(?:less|reduced)\b.*(?:damage|speed|life|mana|energy shield|resistance|recovery|block|evasion|armour)|\b(?:cannot use|cannot gain|cannot recover|cannot block|cannot evade|lose .*life|lose .*mana|no elemental resistances|deal no|cannot deal|bypasses energy shield|instead of|damage taken.*on |increased damage taken|maximum .* is )\b/i.test(line) ||
      /^-.*(?:Resistance|Life|Mana|Energy Shield)/i.test(line)) {
      review.push('Tradeoff: ' + line);
    }
  }
  return { hard, review };
}

export function itemFit(profile: Profile, items: ItemRecord[], relations: TheoryRelation[]): ItemFit[] {
  const byId = new Map(items.map(item => [item.id, item]));
  const relationByItem = new Map<string, TheoryRelation[]>();
  for (const relation of relations) {
    const id = relation.kind === 'skill-item' && relation.sourceId === profile.skill.id ? relation.targetId :
      relation.kind === 'item-skill' && relation.targetId === profile.skill.id ? relation.sourceId : undefined;
    if (!id || !byId.has(id)) continue;
    relationByItem.set(id, [...(relationByItem.get(id) ?? []), relation]);
  }
  return [...relationByItem].map(([id, matches]): ItemFit => {
    const item = byId.get(id)!;
    const lines = [...(item.implicit ?? []), ...(item.explicit ?? [])].map(mod => plain(mod.text ?? '')).filter(Boolean);
    const citedLines = lines.filter(line => matches.some(relation => sourceMatch(line, relation)));
    const hard: string[] = [];
    const review: string[] = [];
    const applicableLines = citedLines.filter(line => applicable(line, profile) === true);
    if (citedLines.length && citedLines.every(line => applicable(line, profile) === false))
      hard.push('The exact source modifier scope conflicts with the selected skill part or evidenced damage type.');
    else if (!applicableLines.length)
      review.push('Exact relation exists, but its modifier scope is not established for this selected skill part.');
    else if (citedLines.some(line => applicable(line, profile) !== true))
      review.push('Some matched source modifiers need separate scope verification.');
    if (applicableLines.some(line => /to Level of all/i.test(line)) && (typeof profile.group.level !== 'number' || typeof profile.skill.maxLevel !== 'number' || profile.group.level >= profile.skill.maxLevel))
      review.push('Verify gem-level headroom for the exact source grant.');
    if (applicableLines.some(line => /penetrates/i.test(line))) review.push('Penetration benefit depends on the applicable enemy resistance.');
    if (!profile.definition || !profile.statSet) review.push('Exact selected skill definition or stat set is unresolved.');
    review.push(...profile.unknown, ...profile.blocked.map(reason => 'Current setup: ' + reason));
    if (profile.group.weaponSet !== undefined && profile.group.weaponSet !== activeSet(profile))
      review.push('Saved skill group differs from the active weapon set.');
    const slots = EQUIPMENT_SLOTS.map(slot => slot.key).filter(slot => strings(item.allowedSlots).includes(slot));
    if (!slots.length) hard.push('No supported equipment slot is reported for this item.');
    const evaluated = slots.map(slot => ({ slot, ...slotFit(profile, item, slot, byId) }));
    const supported = evaluated.filter(result => !result.hard.length);
    if (slots.length && !supported.length) hard.push(...evaluated.flatMap(result => result.hard));
    else review.push(...supported.flatMap(result => result.review));
    const requirements = item.requirements;
    const level = typeof profile.draft.level === 'number' ? profile.draft.level : undefined;
    if (typeof requirements?.level === 'number' && requirements.level > 0) {
      if (level !== undefined && level < requirements.level) hard.push('Requires character level ' + requirements.level + '; current level is ' + level + '.');
      else if (level === undefined) review.push('Requires character level ' + requirements.level + '; saved level unavailable.');
    } else if (!requirements || requirements.level === undefined) review.push('Source item-level requirement is unavailable.');
    for (const attribute of ['strength','dexterity','intelligence'] as const) {
      const required = requirements?.[attribute];
      if (typeof required !== 'number' || required <= 0) continue;
      const raw = isRecord(profile.draft.attributes) ? profile.draft.attributes[attribute] : undefined;
      review.push('Requires ' + required + ' ' + attribute + (typeof raw === 'number' ? '; saved input ' + raw : '') +
        '. Verify effective attributes after replacement.');
    }
    const penalties = downsides(lines, profile);
    hard.push(...penalties.hard);
    review.push(...penalties.review);
    const currentlyEquipped = slots.some(slot => itemStableId(equipped(profile, slot)) === id);
    const risks = [...new Set([...hard, ...review])];
    const explanation = applicableLines.length ? applicableLines.join(' · ') + ' · Exact source match for the selected profile.'
      : matches.map(relation => relation.explanation).join(' · ');
    return {
      id, name: item.name, slots: supported.map(result => result.slot), explanation,
      risks, status: hard.length ? 'blocked' : currentlyEquipped ? 'equipped' : review.length ? 'review' : 'candidate',
    };
  });
}
