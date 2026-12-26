import { handClass, restrictionFit } from '../../../../../calculation-engine/poe2/discovery/weapons.ts';
import { getEquippedItem, isRecord } from '../character-model.ts';
import { adaptPoe2Build, singleWeaponForProfile } from '../calculations-adapter.ts';
import { resolveSkillGroupDefinition, skillGroupWeaponSet } from '../selected-skill-group.ts';
import { weaponSetsFor } from '../weaponSets.ts';
import type { SkillDefinition, SkillStatLine } from '../skills-types.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { Build } from '../platform.ts';
import type { DamageType, Profile } from './types.ts';

const damageTypes = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'] as const;
const proxyTypes = ['Minion', 'CreatesMinion', 'Totem', 'Trap', 'Mine', 'Proxy', 'UsedByProxy'];
const damageType = (value: string) => damageTypes.find(type => type.toLowerCase() === value.toLowerCase());
const textOf = (line: SkillStatLine) => line.text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').trim().replace(/\s+/g, ' ');

function ranges(components: Set<DamageType>, source: unknown) {
  if (!isRecord(source)) return;
  for (const [key, range] of Object.entries(source)) {
    const type = damageType(key);
    if (type && isRecord(range) && typeof range.min === 'number' && typeof range.max === 'number' && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min >= 0 && range.max >= range.min && range.max > 0) components.add(type);
  }
}

function sourceComponents(lines: SkillStatLine[]) {
  const components = new Set<DamageType>();
  let hit = false;
  let dot = false;
  for (const row of lines) {
    const text = textOf(row);
    const hitLine = /^Deals ([\d.]+) to ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage$/i.exec(text);
    if (hitLine && Number(hitLine[1]) >= 0 && Number(hitLine[2]) >= Number(hitLine[1]) && Number(hitLine[2]) > 0) {
      components.add(damageType(hitLine[3])!); hit = true;
    }
    const dotLine = /^(?:[A-Za-z ]+ )?deals ([\d.]+) (Physical|Fire|Cold|Lightning|Chaos) Damage per second$/i.exec(text);
    if (dotLine && Number(dotLine[1]) > 0) { components.add(damageType(dotLine[2])!); dot = true; }
  }
  return { components, hit, dot };
}

/** Only the production adapter may establish a weapon-local damage contribution.
 * A saved item type or an elemental name alone never creates a component. */
function attackWeaponComponents(skill: SkillRecord, group: SkillGroupSave, draft: Build, definition: SkillDefinition, statSetId: string, set: 1 | 2 | 3) {
  const components = new Set<DamageType>();
  try {
    const input = adaptPoe2Build({ ...draft, weaponSet: set, poe2Skills: [{ ...group, skillId: skill.id, selected: true, enabled: true,
      weaponSet: set, skillDefinitionId: definition.id, statSetId, skillPart: definition.statSets.findIndex(row => row.id === statSetId) + 1, supports: [] }] },
      { skills: { gems: [skill], skillTypes: definition.types } });
    const adapted = input.skill;
    if (!adapted || adapted.kind !== 'attack' || adapted.skillDefinitionId !== definition.id || adapted.statSetId !== statSetId) return components;
    const main = getEquippedItem(draft, 'main-hand', set);
    const off = getEquippedItem(draft, 'off-hand', set);
    const hands: [string, Record<string, unknown>][] = [];
    if (main) hands.push(['main-hand', main]);
    if (off) hands.push(['off-hand', off]);
    if (singleWeaponForProfile(hands) !== true && !adapted.dualWield) return components;
    ranges(components, adapted.weaponDamage);
    if (adapted.dualWield) {
      ranges(components, adapted.dualWield.mainHand.weaponDamage);
      ranges(components, adapted.dualWield.offHand.weaponDamage);
    }
    if (components.has('Physical')) {
      const conversions = adapted.intrinsicPhysicalSplits ?? (adapted.intrinsicPhysicalConversion ? [adapted.intrinsicPhysicalConversion] : []);
      for (const conversion of conversions) if (conversion.percent > 0) {
        const type = damageType(conversion.destination);
        if (type) components.add(type);
      }
      if (conversions.reduce((sum, conversion) => sum + conversion.percent, 0) >= 100) components.delete('Physical');
    }
  } catch { /* No normalized contribution is established from incomplete saved gear. */ }
  return components;
}

export function activeProfile(skill: SkillRecord, group: SkillGroupSave, draft: Build, scope: 'character' | 'sandbox' = 'character'): Profile {
  const checkCharacter = scope === 'character';
  const blocked: string[] = [];
  const unknown: string[] = [];
  if (skill.kind !== 'active' || !skill.selectable) blocked.push('The selected gem is not a selectable active skill.');
  if (group.skillId && group.skillId !== skill.id) blocked.push('The staged group refers to a different skill.');
  if (group.enabled === false) blocked.push('The selected skill group is disabled.');
  const set: 1 | 2 | 3 = draft.weaponSet === 2 || draft.weaponSet === 3 ? draft.weaponSet : 1;
  if (checkCharacter && draft.weaponSet !== undefined && ![1,2,3].includes(Number(draft.weaponSet))) blocked.push('The active weapon set is invalid.');
  if (checkCharacter && !weaponSetsFor(draft).includes(set)) blocked.push('The active character has no source grant for this weapon set.');
  if (checkCharacter && skillGroupWeaponSet(group) !== set) blocked.push('This skill group belongs to a different weapon set.');
  const characterLevel = typeof draft.level === 'number' && Number.isInteger(draft.level) && draft.level >= 1 && draft.level <= 100 ? draft.level : undefined;
  if (checkCharacter && !characterLevel) unknown.push('The character level is missing or invalid.');
  if (checkCharacter && (typeof draft.className !== 'string' || !draft.className.trim())) unknown.push('The character class is unspecified.');
  const resolved = resolveSkillGroupDefinition({ ...group, skillId: skill.id }, { gems: [skill] });
  const definition = resolved.definition as unknown as SkillDefinition | undefined;
  if (!definition) (group.skillDefinitionId ? blocked : unknown).push('The selected source skill definition is missing or ambiguous.');
  const types = new Set(definition?.types ?? []);
  const attack = types.has('Attack');
  const spell = types.has('Spell');
  const minion = types.has('Minion') || types.has('CreatesMinion');
  const proxy = proxyTypes.some(type => types.has(type));
  // Explicit manual source evidence wins over capability tags such as Triggerable
  // or InbuiltTrigger; a separately selected nonmanual triggered grant stays false.
  const loading = types.has('CrossbowAmmoSkill');
  let manual = definition?.manuallyCasted === true && !proxy && !loading && !types.has('Persistent') && !types.has('OngoingSkill');
  if (loading) unknown.push('The selected grant loads ammunition; its projectile hit is a separate source definition.');
  if (definition && !definition.types.length) unknown.push('The source grant has no skill-type evidence.');
  if (definition && definition.manuallyCasted == null) unknown.push('Whether this selected grant is manually used is unspecified.');
  if (attack && spell) unknown.push('The selected grant contains both attack and spell types.');
  const sets = definition?.statSets ?? [];
  const part = group.skillPart;
  const setId = typeof group.statSetId === 'string' ? group.statSetId : undefined;
  const indexed = typeof part === 'number' && Number.isInteger(part) && part >= 1 ? sets[part - 1] : undefined;
  const named = setId ? sets.find(row => row.id === setId) : undefined;
  const invalidPart = part !== undefined && !indexed || !!setId && !named || !!named && !!indexed && named !== indexed;
  const statSet = invalidPart ? undefined : named ?? indexed ?? (sets.length === 1 ? sets[0] : undefined);
  if (definition && !statSet) (invalidPart ? blocked : unknown).push('The selected source skill part is unresolved; specify a matching stat set and part index.');
  if (definition?.id === 'boneshatter' && statSet?.id === 'BoneshatterShockwavePlayer' && /Heavy Stunning enemies creates a Shockwave/i.test(definition.description)) {
    manual = false;
    unknown.push('Boneshatter Shockwave requires a Heavy Stun on a primed enemy; it is a conditional secondary hit.');
  }
  const level = typeof group.level === 'number' && Number.isSafeInteger(group.level) && group.level >= 1 && group.level <= (skill.maxLevel ?? 100) ? group.level : undefined;
  if (level === undefined) (group.level === undefined ? unknown : blocked).push('The skill gem level is missing or outside the source range.');
  const quality = group.quality;
  if (quality === undefined && skill.qualityApplicable) unknown.push('The skill gem quality is unspecified.');
  else if (quality !== undefined && (!Number.isSafeInteger(quality) || quality < 0 || quality > skill.maxQuality)) blocked.push('The skill gem quality lies outside the source range.');
  const row = statSet && level !== undefined ? statSet.levels.find(row => row.level === level) : undefined;
  if (statSet && level !== undefined && !row) blocked.push('The selected gem level has no row in the source stat set.');
  if (checkCharacter && row && typeof row.requiredLevel === 'number' && characterLevel !== undefined && row.requiredLevel > characterLevel) blocked.push(`The selected gem requires character level ${row.requiredLevel}.`);
  const weapon = getEquippedItem(draft, 'main-hand', set);
  const savedSet = isRecord(draft.weaponSets) ? draft.weaponSets[String(set)] : undefined;
  const ambiguousWeapon = isRecord(savedSet) && !Object.hasOwn(savedSet, 'main-hand') && isRecord(draft.equipment) && isRecord(draft.equipment['main-hand']);
  const off = getEquippedItem(draft, 'off-hand', set);
  const itemClass = (item: typeof weapon) => typeof item?.itemClass === 'string'
    ? handClass(item.itemClass, [item.tags, item.sourceTags].flatMap(list => Array.isArray(list) ? list.filter((v):v is string=>typeof v==='string') : []))
    : undefined;
  const weaponClass = ambiguousWeapon ? undefined : itemClass(weapon) ?? (weapon ? undefined : 'Unarmed');
  const offClass = itemClass(off);
  if (checkCharacter && ambiguousWeapon) unknown.push('The active weapon set has ambiguous legacy main-hand ownership.');
  const restrictions = [skill.card?.weapons?.split(',') ?? [], skill.weaponTypes, definition?.weaponRestrictions ?? []].filter(values => values.length > 0);
  if (checkCharacter && definition && restrictions.length) {
    if (!weaponClass) unknown.push('The equipped main-hand weapon class is unavailable.');
    else for(const list of restrictions){
      const allowed = [...new Set(list.map(v=>v.trim()).filter(Boolean))];
      const fit = restrictionFit(allowed,weaponClass,offClass,true);
      if(fit==='no') blocked.push('The selected skill requires '+allowed.join(' or ')+'. The active set has '+weaponClass+(offClass?' and '+offClass:'')+'.');
      if(fit==='unknown') unknown.push('Confirm the weapon restriction for this grant · '+allowed.join(' or ')+'.');
    }
  }
  const selectedLines = statSet && row ? [...statSet.staticLines ?? [], ...row.statLines] : [];
  const sourced = sourceComponents(selectedLines);
  const components = sourced.components;
  if (definition && statSet && row && statSet === definition.statSets[0] && definition.calculation) {
    const calculation = definition.calculation;
    const sourceLevel = calculation.levels?.find(entry => entry.level === level);
    ranges(components, sourceLevel?.damage ?? (!calculation.levels?.length ? calculation.damage : undefined));
  }
  if (definition && statSet && row && attack && !proxy && !loading && weapon && weaponClass && !blocked.length && (!Array.isArray(weapon.unresolvedLines) || !weapon.unresolvedLines.length)) {
    const equipmentComponents = attackWeaponComponents(skill, group, draft, definition, statSet.id, set);
    equipmentComponents.forEach(type => components.add(type));
  }
  const hit = !loading && (sourced.hit || types.has('Hit') && (!types.has('DamageOverTime') && !sourced.dot || attack && components.size > 0));
  const dot = sourced.dot || types.has('DamageOverTime') && !types.has('Hit');
  if (checkCharacter && row && (hit || dot) && !components.size) unknown.push('No positive damage component is established for this exact source part and equipped weapon.');
  return { skill, group, draft, definition, statSet, types, components, attack, spell, hit, dot, minion, manual, blocked: [...new Set(blocked)], unknown: [...new Set(unknown)] };
}
