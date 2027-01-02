import { socketRestriction } from '../../../../calculation-engine/poe2/components/restrictions.ts';
import type { PoE2SkillGroup, SkillGem, SkillSupportRules } from './skills-types';

export function hasHexblastScenario(gem: SkillGem): boolean {
  return gem.skillDefinitions.some(definition => definition.id === 'hexblast');
}

/** Infusions consumed by these source definitions. Unknown skills have no
 * reviewed infusion control. */
export function skillInfusionOptions(gem: SkillGem): Array<'none' | 'fire' | 'cold' | 'lightning'> {
  if (gem.skillDefinitions.some(definition => definition.id === 'projectile_arc')) return ['none', 'lightning'];
  if (gem.skillDefinitions.some(definition => definition.id === 'fireball')) return ['none', 'fire'];
  if (gem.skillDefinitions.some(definition => definition.id === 'comet')) return ['none', 'fire'];
  if (gem.skillDefinitions.some(definition => ['ice_nova', 'frost_darts', 'spark'].includes(definition.id))) return ['none', 'cold'];
  return [];
}

export function hasFrostboltOriginOption(gem: SkillGem): boolean {
  return gem.skillDefinitions.some(definition => definition.id === 'ice_nova');
}

export function hasFrostboltTargetOptions(gem: SkillGem): boolean {
  return gem.skillDefinitions.some(definition => definition.id === 'frost_bolt');
}

export function hasFrenzyChargeOption(gem: SkillGem): boolean {
  const definitions: Record<string, string> = {
    'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow': 'player_ranged_spear',
    'Metadata/Items/Gems/SkillGemLightningSpear': 'lightning_spear',
    'Metadata/Items/Gems/SkillGemGlacialLance': 'glacial_lance',
  };
  return Object.hasOwn(definitions, gem.id) &&
    gem.skillDefinitions.some(definition => definition.id === definitions[gem.id]);
}

export function hasFlickerStrikeChargeOption(gem: SkillGem): boolean {
  return gem.skillDefinitions.some(definition => definition.id === 'flicker_strike' || definition.id === 'falling_thunder');
}

export function hasSalvoSealOption(gem: SkillGem): boolean {
  return gem.id === 'Metadata/Items/Gem/SkillGemFreezingSalvo' &&
    gem.skillDefinitions.some(definition => definition.id === 'freezing_salvo');
}

export function projectileHitLimit(gem: SkillGem): number | undefined {
  const rules: Record<string, readonly [string, number]> = {
    'Metadata/Items/Gem/SkillGemFrostDarts': ['frost_darts', 3],
    'Metadata/Items/Gems/SkillGemFreezingShards': ['freezing_shards', 5],
    'Metadata/Items/Gems/SkillGemEtherealKnives': ['ethereal_knives', 10],
    'Metadata/Items/Gems/SkillGemWhirlingBlades': ['whirling_blades', 20],
  };
  if (!Object.hasOwn(rules, gem.id)) return undefined;
  const [definitionId, limit] = rules[gem.id]!;
  return gem.skillDefinitions.some(definition => definition.id === definitionId) ? limit : undefined;
}

export function hasProjectileHitsOption(gem: SkillGem): boolean {
  return projectileHitLimit(gem) !== undefined;
}

export function hasStealthProjectileOption(gem: SkillGem): boolean {
  return gem.id === 'Metadata/Items/Gems/SkillGemEtherealKnives' &&
    gem.skillDefinitions.some(definition => definition.id === 'ethereal_knives');
}

export function hasDarknessProjectileOption(gem: SkillGem): boolean {
  return gem.id === 'Metadata/Items/Gems/SkillGemWhirlingBlades' &&
    gem.skillDefinitions.some(definition => definition.id === 'whirling_blades');
}

export function hasMinionCountOption(gem: SkillGem): boolean {
  return gem.id === 'Metadata/Items/Gems/SkillGemSkeletalWarriorWeaponSkill';
}

export type CompatibilityState = 'eligible' | 'ineligible' | 'unverified' | 'recommended';

export interface SupportCompatibility {
  state: CompatibilityState;
  message: string;
  evidence: string[];
}

/** Duplicate a group's settings for a same-set comparison and select the copy. */
export function duplicateSkillGroup(
  groups: Array<Record<string, unknown>>,
  source: Record<string, unknown>,
): Array<Record<string, unknown>> {
  if (groups.length >= 100 || typeof source.groupId !== 'string') return groups;
  const weaponSet = Number(source.weaponSet ?? 1);
  let suffix = 2;
  let groupId = `${source.groupId}-copy`;
  while (groups.some(row => row.groupId === groupId)) groupId = `${source.groupId}-copy-${suffix++}`;
  const baseName = String(source.name ?? source.skillId ?? 'Skill');
  let name = `${baseName} copy`;
  while (groups.some(row => row.name === name)) name = `${baseName} copy ${suffix++}`;
  const copy = {
    ...source,
    groupId,
    name,
    supports: Array.isArray(source.supports) ? [...source.supports] : [],
    ...(source.supportMetadata && typeof source.supportMetadata === 'object'
      ? { supportMetadata: structuredClone(source.supportMetadata) } : {}),
    ...(Array.isArray(source.socketedSkillIds) ? { socketedSkillIds: [...source.socketedSkillIds] } : {}),
    selected: true,
    weaponSet,
  };
  return [...groups.map(row => Number(row.weaponSet ?? 1) === weaponSet ? { ...row, selected: false } : row), copy];
}

function boundedInteger(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.trunc(value)))
    : fallback;
}

export function socketedSkillKind(gemId: string): 'curse' | 'banner' | undefined {
  if (gemId === 'Metadata/Items/Gems/SkillGemBlasphemy') return 'curse';
  if (gemId === 'Metadata/Items/Gems/SkillGemEnduringLegacyReservation') return 'banner';
  return undefined;
}

export function isSocketableSpiritSkill(gem: SkillGem, kind: 'curse' | 'banner'): boolean {
  return gem.selectable && gem.kind === 'active' && gem.skillDefinitions.some(definition =>
    definition.primary && definition.types.includes(kind === 'curse' ? 'AppliesCurse' : 'Banner'));
}

/** Keep only the stable, source-backed fields consumed by the shared PoE2 build. */
function gemCorruption(row: Record<string, unknown>) {
  return {
    ...(typeof row.corrupted === 'boolean' ? { corrupted: row.corrupted } : {}),
    ...(Number.isInteger(row.corruptLevel) && Math.abs(Number(row.corruptLevel)) <= 99
      ? { corruptLevel: Number(row.corruptLevel) } : {}),
  };
}

export function readSkillGroups(value: unknown, gems: SkillGem[]): PoE2SkillGroup[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map(gems.map(gem => [gem.id, gem]));
  const ids = new Set<string>();
  const rows: PoE2SkillGroup[] = [];
  const selected = new Set<number>();

  for (const candidate of value.slice(0, 100)) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
    const row = candidate as Record<string, unknown>;
    const skillId = typeof row.skillId === 'string' ? row.skillId.slice(0, 256) : '';
    const skill = byId.get(skillId);
    if (!skill || !skill.selectable || skill.kind !== 'active') continue;
    const baseId = typeof row.groupId === 'string' && row.groupId.trim()
      ? row.groupId.trim().slice(0, 100)
      : skillId;
    let groupId = baseId;
    let suffix = 1;
    while (ids.has(groupId)) groupId = `${baseId}-${suffix++}`;
    ids.add(groupId);

    const maxLevel = Math.max(1, skill.maxLevel ?? 40);
    const level = boundedInteger(row.level, 1, 1, maxLevel);
    const quality = boundedInteger(row.quality, 0, 0, skill.maxQuality);
    const supports = Array.isArray(row.supports)
      ? [...new Set(row.supports.filter((id): id is string =>
          typeof id === 'string' && byId.get(id)?.kind === 'support'))].slice(0, 12)
      : [];
    const socketKind = socketedSkillKind(skillId);
    const socketedSkillIds = socketKind && Array.isArray(row.socketedSkillIds) &&
      row.socketedSkillIds.length <= 100 &&
      row.socketedSkillIds.every((id): id is string => typeof id === 'string' &&
        !!byId.get(id) && isSocketableSpiritSkill(byId.get(id)!, socketKind)) &&
      new Set(row.socketedSkillIds).size === row.socketedSkillIds.length
      ? [...row.socketedSkillIds] as string[] : undefined;
    const weaponSet = row.weaponSet === 2 || row.weaponSet === 3 ? row.weaponSet : 1;
    const skillInfusion = skillInfusionOptions(skill).find(option => option === row.skillInfusion);
    const hitLimit = projectileHitLimit(skill);
    const metadata = row.supportMetadata && typeof row.supportMetadata === 'object' && !Array.isArray(row.supportMetadata)
      ? row.supportMetadata as Record<string, unknown> : {};
    const supportMetadata: NonNullable<PoE2SkillGroup['supportMetadata']> = {};
    for (const id of supports) {
      const entry = metadata[id];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const value = entry as Record<string, unknown>;
      supportMetadata[id] = {
        ...gemCorruption(value),
        ...(Number.isInteger(value.socket) && Number(value.socket) >= 1 && Number(value.socket) <= 5 ? { socket: Number(value.socket) } : {}),
        ...(Number.isInteger(value.level) && Number(value.level) >= 1 && Number(value.level) <= 100 ? { level: Number(value.level) } : {}),
        ...(Number.isInteger(value.quality) && Number(value.quality) >= 0 && Number(value.quality) <= 100 ? { quality: Number(value.quality) } : {}),
        ...(typeof value.enabled === 'boolean' ? { enabled: value.enabled } : {}),
        ...(typeof value.verified === 'boolean' ? { verified: value.verified } : {}),
        ...(typeof value.statSetId === 'string' && value.statSetId.length > 0 && value.statSetId.length <= 256
          ? { statSetId: value.statSetId } : {}),
      };
    }
    const isSelected = row.selected === true && !selected.has(weaponSet);
    if (isSelected) selected.add(weaponSet);

    rows.push({
      ...(skill.skillDefinitions.some(definition => definition.id === 'bone_cage') && typeof row.boneCageSingleSpike === 'boolean'
        ? { boneCageSingleSpike: row.boneCageSingleSpike } : {}),
      ...(hasHexblastScenario(skill) && typeof row.hexblastIsolatedTarget === 'boolean'
        ? { hexblastIsolatedTarget: row.hexblastIsolatedTarget } : {}),
      ...(hasHexblastScenario(skill) && typeof row.hexblastCurseReapplied === 'boolean'
        ? { hexblastCurseReapplied: row.hexblastCurseReapplied } : {}),
      ...(hasHexblastScenario(skill) && typeof row.hexblastCurseExpiredFraction === 'number' &&
        Number.isFinite(row.hexblastCurseExpiredFraction) && row.hexblastCurseExpiredFraction >= 0 &&
        row.hexblastCurseExpiredFraction < 1 ? { hexblastCurseExpiredFraction: row.hexblastCurseExpiredFraction } : {}),
      groupId,
      name: typeof row.name === 'string' && row.name.trim()
        ? row.name.trim().slice(0, 80)
        : skill.name,
      skillId,
      level,
      quality,
      supports,
      ...(socketedSkillIds ? { socketedSkillIds } : {}),
      ...(hasMinionCountOption(skill) && Number.isSafeInteger(row.activeMinionCount) && Number(row.activeMinionCount) >= 0
        ? { activeMinionCount: Number(row.activeMinionCount) } : {}),
      ...(skillInfusion ? { skillInfusion } : {}),
      ...(hasFrostboltTargetOptions(skill) && typeof row.firstEnemyHit === 'boolean'
        ? { firstEnemyHit: row.firstEnemyHit } : {}),
      ...(hasFrostboltTargetOptions(skill) && typeof row.terrainExplosionHitsTarget === 'boolean'
        ? { terrainExplosionHitsTarget: row.terrainExplosionHitsTarget } : {}),
      ...(hasFrenzyChargeOption(skill) && Number.isSafeInteger(row.frenzyCharges) && Number(row.frenzyCharges) >= 0
        ? { frenzyCharges: Number(row.frenzyCharges) } : {}),
      ...(hasFlickerStrikeChargeOption(skill) && Number.isSafeInteger(row.powerCharges) && Number(row.powerCharges) >= 0
        ? { powerCharges: Number(row.powerCharges) } : {}),
      ...(hasSalvoSealOption(skill) && Number.isSafeInteger(row.seals) && Number(row.seals) >= 0 && Number(row.seals) <= 10
        ? { seals: Number(row.seals) } : {}),
      ...(hitLimit !== undefined && Number.isSafeInteger(row.projectileHits) &&
        Number(row.projectileHits) >= 1 && Number(row.projectileHits) <= hitLimit
        ? { projectileHits: Number(row.projectileHits) } : {}),
      ...(hasStealthProjectileOption(skill) && typeof row.fromStealth === 'boolean'
        ? { fromStealth: row.fromStealth } : {}),
      ...(hasDarknessProjectileOption(skill) && Number.isSafeInteger(row.darknessSpent) && Number(row.darknessSpent) >= 0
        ? { darknessSpent: Number(row.darknessSpent) } : {}),
      ...(hasFrostboltOriginOption(skill) && typeof row.nearFrostbolt === 'boolean'
        ? { nearFrostbolt: row.nearFrostbolt } : {}),
      ...gemCorruption(row),
      ...(Array.isArray(row.sourceWeaponSets) && row.sourceWeaponSets.includes(3)
        ? { sourceWeaponSets: [1,2,3].filter(set => (row.sourceWeaponSets as unknown[]).includes(set)) } : {}),
      selected: isSelected,
      weaponSet,
      // The calculation adapter treats non-default parts as unresolved. Dropping
      // this field during navigation would silently calculate the first part.
      ...(typeof row.skillPart === 'number' ? { skillPart: row.skillPart } : {}),
      ...(typeof row.skillDefinitionId === 'string' && row.skillDefinitionId.length > 0 && row.skillDefinitionId.length <= 256
        ? { skillDefinitionId: row.skillDefinitionId } : {}),
      ...(typeof row.statSetId === 'string' && row.statSetId.length > 0 && row.statSetId.length <= 256
        ? { statSetId: row.statSetId } : {}),
      ...(typeof row.enabled === 'boolean' ? { enabled: row.enabled } : {}),
      ...(Object.keys(supportMetadata).length ? { supportMetadata } : {}),
    });
  }

  for (const row of rows) {
    const weaponSet = row.weaponSet;
    if (!selected.has(weaponSet)) {
      row.selected = true;
      selected.add(weaponSet);
    }
  }
  return rows;
}

function evaluateExpression(
  expression: string[] | null,
  activeTypes: Set<string>,
  knownTypes: Set<string>,
): { value: boolean | null; unknown: string[] } {
  if (!expression?.length) return { value: expression ? true : null, unknown: [] };
  const stack: Array<boolean | null> = [];
  const unknown = new Set<string>();
  for (const token of expression) {
    if (token === 'NOT') {
      if (stack.length < 1) return { value: null, unknown: ['Malformed NOT expression'] };
      const value = stack.pop();
      stack.push(value === null ? null : !value);
    } else if (token === 'AND' || token === 'OR') {
      if (stack.length < 2) return { value: null, unknown: ['Malformed support type expression'] };
      const right = stack.pop()!, left = stack.pop()!;
      if (token === 'AND') stack.push(left === false || right === false ? false : left === true && right === true ? true : null);
      else stack.push(left === true || right === true ? true : left === false && right === false ? false : null);
    } else if (knownTypes.has(token)) stack.push(activeTypes.has(token));
    else {
      unknown.add(token);
      stack.push(null);
    }
  }
  // PoB2 CalcTools.doesTypeExpressionMatch matches any remaining stack
  // entry. Source lists without operators therefore represent alternatives.
  const value = stack.some(entry => entry === true) ? true
    : stack.some(entry => entry === null) ? null : false;
  return { value, unknown: [...unknown] };
}

function ruleResult(rules: SkillSupportRules, activeTypes: string[], knownTypes: Set<string>): SupportCompatibility {
  const active = new Set(activeTypes);
  const allowed = evaluateExpression(rules.allowedTypes, active, knownTypes);
  const excluded = evaluateExpression(rules.excludedTypes, active, knownTypes);
  if (excluded.value === true) {
    return { state: 'ineligible', message: 'The source rule excludes this skill type.', evidence: rules.excludedTypes ?? [] };
  }
  if (allowed.value === false) {
    return { state: 'ineligible', message: 'The skill does not meet this support gem’s required types.', evidence: rules.allowedTypes ?? [] };
  }
  if (allowed.value === null && rules.allowedTypes !== null) {
    return {
      state: 'unverified',
      message: 'The source requirement contains a type or condition this planner cannot resolve.',
      evidence: [...allowed.unknown],
    };
  }
  if (excluded.value === null && rules.excludedTypes !== null) {
    return {
      state: 'unverified',
      message: 'The source exclusion contains a type or condition this planner cannot resolve.',
      evidence: [...excluded.unknown],
    };
  }
  if (rules.addedTypes?.length) {
    return {
      state: 'unverified',
      message: 'This support changes skill types; interactions with the other selected supports need review.',
      evidence: rules.addedTypes,
    };
  }
  return {
    state: 'eligible',
    message: 'The imported source type rules allow this pairing.',
    evidence: [...(rules.allowedTypes ?? []), ...(rules.excludedTypes ?? [])],
  };
}

/**
 * Evaluate RePoE's imported postfix support rules against granted skill types.
 * Type gates are exact; dynamic `SupportedBy…` conditions remain unverified.
 */
export function supportCompatibility(
  activeGem: SkillGem | undefined,
  supportGem: SkillGem,
  knownTypes: string[],
  definitionId?: string,
): SupportCompatibility {
  if (!activeGem || activeGem.kind !== 'active' || supportGem.kind !== 'support') {
    return { state: 'unverified', message: 'Choose an active gem and a support gem.', evidence: [] };
  }
  const supportSkill = supportGem.skillDefinitions.find(skill => skill.supportRules);
  if (!supportSkill?.supportRules) {
    return {
      state: 'unverified',
      message: 'The snapshot has no support eligibility rule for this gem.',
      evidence: supportGem.grantIds,
    };
  }
  if (!activeGem.skillDefinitions.length) {
    return { state: 'unverified', message: 'Granted skill types are missing from the snapshot.', evidence: activeGem.grantIds };
  }

  const typeSet = new Set(knownTypes);
  const definitions = definitionId !== undefined
    ? activeGem.skillDefinitions.filter(skill => skill.id === definitionId)
    : activeGem.skillDefinitions.filter(skill => skill.primary || (Array.isArray(skill.types) && skill.types.length));
  if (!definitions.length || definitions.some(skill => !Array.isArray(skill.types) || !skill.types.length)) {
    return { state: 'unverified', message: 'Granted skill types are missing from the snapshot.', evidence: activeGem.grantIds };
  }
  const results = definitions.map(skill => {
    const blocked = socketRestriction(skill);
    if (blocked) return {
      state: blocked,
      message: blocked === 'ineligible' ? 'This skill has no sockets.' : 'Cannot verify available sockets.',
      evidence: [skill.id, 'display_no_sockets'],
    };
    return ruleResult(supportSkill.supportRules!, skill.types, typeSet);
  });
  const ineligible = results.find(result => result.state === 'ineligible');
  if (ineligible && results.every(result => result.state === 'ineligible')) return ineligible;
  if (results.some(result => result.state !== 'eligible')) {
    return {
      state: 'unverified',
      message: definitions.length > 1
        ? 'The gem grants multiple skills and the source rules do not allow every grant to be confirmed.'
        : results[0]?.message ?? 'The support pairing could not be confirmed.',
      evidence: [...new Set(results.flatMap(result => result.evidence))],
    };
  }
  if (ineligible) {
    return {
      state: 'unverified',
      message: 'The source rule allows some granted skills but excludes others.',
      evidence: [...new Set(results.flatMap(result => result.evidence))],
    };
  }
  return {
    state: 'eligible',
    message: 'The imported source type rules allow this pairing.',
    evidence: [...new Set(results.flatMap(result => result.evidence))],
  };
}

export function supportAssessment(
  activeGem: SkillGem | undefined,
  supportGem: SkillGem,
  knownTypes: string[],
): SupportCompatibility {
  const result = supportCompatibility(activeGem, supportGem, knownTypes);
  if (result.state === 'eligible' && activeGem?.recommendedSupportIds.includes(supportGem.id)) {
    return {
      state: 'recommended',
      message: 'Source type rules allow this pairing; RePoE also lists this support as recommended.',
      evidence: result.evidence,
    };
  }
  return result;
}

/** Older builds have ordered links only. Reserve explicitly placed sockets first. */
export function supportSockets(ids: string[], metadata: PoE2SkillGroup['supportMetadata']) {
  const slots = Array<string>(5).fill('');
  const pending: string[] = [];
  for (const id of ids.slice(0, 5)) {
    const slot = metadata?.[id]?.socket;
    if (slot && Number.isInteger(slot) && slot >= 1 && slot <= 5 && !slots[slot - 1]) slots[slot - 1] = id;
    else pending.push(id);
  }
  return slots.map(id => id || pending.shift() || '');
}
