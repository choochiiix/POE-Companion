import { resolveGroupSupports, type GroupSupportLink } from '../phase33-group-support-resolution.ts';
import { supportSockets } from '../skills-model.ts';
import type { SkillDefinition, SkillStatSet, PoE2SkillGroup } from '../skills-types.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { LinkCheck, Profile } from './types';

type Metadata = NonNullable<PoE2SkillGroup['supportMetadata']>;
type SupportContext = {
  gem: SkillRecord;
  grant: SkillDefinition;
  statSet: SkillStatSet;
  level: number;
  quality: number;
};

const catalogs = new WeakMap<SkillRecord[], Map<string, SkillRecord>>();

function indexCatalog(supports: SkillRecord[]) {
  let index = catalogs.get(supports);
  if (!index) {
    index = new Map(supports.map(support => [support.id, support]));
    catalogs.set(supports, index);
  }
  return index;
}

function rejected(state: 'ineligible' | 'unverified', ...reasons: string[]): LinkCheck {
  return { state, reasons: [...new Set(reasons.filter(Boolean))] };
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function supportContext(gem: SkillRecord, level: unknown, quality: unknown, statSetId?: unknown): SupportContext | undefined {
  if (gem.kind !== 'support' || !Number.isSafeInteger(level) || Number(level) < 1
    || !Number.isSafeInteger(quality) || Number(quality) < 0
    || !Number.isSafeInteger(gem.maxQuality) || Number(quality) > gem.maxQuality) return;
  const grants = gem.skillDefinitions.filter(definition => !!definition.supportRules);
  if (grants.length !== 1) return;
  const grant = grants[0]!;
  const statSet = typeof statSetId === 'string'
    ? grant.statSets.find(set => set.id === statSetId)
    : statSetId === undefined && grant.statSets.length === 1 ? grant.statSets[0] : undefined;
  if (!statSet?.id || !grant.id || statSet.levels.filter(row => row.level === level).length !== 1) return;
  return { gem, grant, statSet, level: Number(level), quality: Number(quality) };
}

/** Existing enabled supports must have the same exact source context in
 * the eligibility resolver, the contribution model and the explanation. */
export function resolvedLink(gem:SkillRecord|undefined, saved:Metadata[string]|undefined) {
  if(!gem||!saved||saved.enabled===false||saved.verified===false)return;
  return supportContext(gem,saved.level,saved.quality,saved.statSetId);
}

/** A Roman tier label alone proves nothing. Require matching item and grant
 * stem identities, each normalized only by that tier's exact source suffix. */
function tierFamily(context: SupportContext): string | undefined {
  const match = /^(.*?) (I|II|III|IV|V)$/.exec(context.gem.name);
  const item = /^Metadata\/Items\/Gems?\/SupportGem(.+)$/.exec(context.gem.id);
  if (!match || !item) return;
  const suffix = { I: 'One', II: 'Two', III: 'Three', IV: 'Four', V: 'Five' }[match[2] as 'I' | 'II' | 'III' | 'IV' | 'V'];
  const itemStem = item[1]!.endsWith(suffix) ? item[1]!.slice(0, -suffix.length) : item[1]!;
  const grantStem = context.grant.id.replace(new RegExp(suffix + '(Player|Minion)?$'), '$1');
  if (match[2] !== 'I' && (itemStem === item[1] || grantStem === context.grant.id)) return;
  return JSON.stringify([match[1], itemStem, grantStem]);
}

function incompatible(first: SkillRecord, second: SkillRecord) {
  const mentions = (gem: SkillRecord, id: string) =>
    Array.isArray(gem.incompatibleSupportIds) && gem.incompatibleSupportIds.includes(id);
  return mentions(first, second.id) || mentions(second, first.id);
}

function collision(first: SupportContext, second: SupportContext): string | undefined {
  if (incompatible(first.gem, second.gem)) return first.gem.name + ' and ' + second.gem.name + ' have a source-declared incompatibility.';
  if (first.grant.id === second.grant.id) return first.gem.name + ' and ' + second.gem.name + ' grant the same effect; one would supersede the other.';
  const family = tierFamily(first);
  if (family && family === tierFamily(second)) {
    return first.gem.name + ' and ' + second.gem.name + ' are tiers of the same source support family. Replace the existing tier explicitly.';
  }
}

function contextMarkers(context: SupportContext): string[] {
  return (context.grant.supportRules?.addedTypes ?? []).filter(type => type.startsWith('SupportedBy'));
}

/** Propose one exact link or explicit occupied-socket replacement without changing the draft. */
export function checkLink(
  profile: Profile, support: SkillRecord, supports: SkillRecord[], knownTypes: string[], replaceId?: string,
): LinkCheck {
  if (profile.blocked.length) return rejected('ineligible', ...profile.blocked);
  if (profile.group.enabled === false) return rejected('ineligible', 'The selected skill group is disabled.');
  if (!profile.definition || !profile.statSet || !profile.definition.statSets.some(set => set.id === profile.statSet?.id)) {
    return rejected('unverified', 'The exact active grant and stat set are unresolved.', ...profile.unknown);
  }
  if (profile.group.skillId && profile.group.skillId !== profile.skill.id) return rejected('ineligible', 'The selected group does not reference this skill.');
  if (profile.group.skillDefinitionId !== undefined && profile.group.skillDefinitionId !== profile.definition.id
    || profile.group.statSetId !== undefined && profile.group.statSetId !== profile.statSet.id
    || profile.group.skillPart !== undefined && (typeof profile.group.skillPart !== 'number'
      || !Number.isInteger(profile.group.skillPart)
      || profile.definition.statSets[profile.group.skillPart - 1]?.id !== profile.statSet.id)) {
    return rejected('unverified', 'The saved grant and part differ from the exact selected source context.');
  }
  if (!profile.skill.skillDefinitions.some(grant => grant.id === profile.definition?.id)) return rejected('unverified', 'The selected source grant is unavailable.');
  if (!support.selectable || support.kind !== 'support') return rejected('ineligible', 'This source record is not a selectable support gem.');

  const group = profile.group;
  const ids = group.supports ?? [];
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) {
    return rejected('unverified', 'Existing support identities are incomplete or duplicated.');
  }
  if (ids.length > 5) return rejected('unverified', 'This saved group has more than five standard sockets; its extra link placement is unresolved.');
  if (ids.includes(support.id)) return rejected('ineligible', support.name + ' is already linked.');

  const metadata = group.supportMetadata ?? {};
  if (!record(metadata)) return rejected('unverified', 'Saved support metadata is unavailable.');
  const occupied = new Set<number>();
  for (const id of ids) {
    const raw = metadata[id];
    if (raw !== undefined && !record(raw)) return rejected('unverified', 'Malformed support metadata for ' + id + '.');
    const socket = raw?.socket;
    if (socket === undefined) continue;
    if (!Number.isSafeInteger(socket) || socket < 1 || socket > 5 || occupied.has(socket)) {
      return rejected('unverified', 'Current support sockets contain unresolved or overlapping explicit positions.');
    }
    occupied.add(socket);
  }
  const sockets = supportSockets(ids, metadata);
  const targetSlot = replaceId === undefined ? sockets.indexOf('') : sockets.indexOf(replaceId);
  if (replaceId !== undefined && (!ids.includes(replaceId) || targetSlot < 0)) return rejected('ineligible', 'The requested replacement is not an exact occupied socket.');
  if (targetSlot < 0) return rejected('ineligible', 'All five sockets are occupied. Choose an existing link to replace.');
  const nextIds = replaceId === undefined ? [...ids, support.id] : ids.map(id => id === replaceId ? support.id : id);
  const index = indexCatalog(supports);
  const exact = index.get(support.id);
  if (!exact) return rejected('unverified', 'The proposed support has no exact catalog record.');
  if (!exact.selectable || exact.kind !== 'support') return rejected('ineligible', 'The exact catalog record is not selectable.');
  const proposed = supportContext(exact, 1, 0);
  if (!proposed) return rejected('unverified', 'The proposed support has no unique grant, stat set, level-one row and quality scope.');

  const enabled: SupportContext[] = [];
  const links: GroupSupportLink[] = [];
  for (const id of nextIds) {
    if (id === support.id) {
      enabled.push(proposed);
      links.push({ instanceId: id, gem: proposed.gem, level: 1, quality: 0 });
      continue;
    }
    const saved = metadata[id];
    if (saved?.enabled === false) continue;
    const gem = index.get(id);
    const current = resolvedLink(gem, saved);
    if (!current) return rejected('unverified', 'Exact enabled link metadata is unresolved for ' + (gem?.name ?? id) + '.');
    enabled.push(current);
    links.push({ instanceId: id, gem: current.gem, level: current.level, quality: current.quality });
  }
  for (let left = 0; left < enabled.length; left++) for (let right = left + 1; right < enabled.length; right++) {
    const first = enabled[left]!, second = enabled[right]!;
    const conflict = collision(first, second);
    if (conflict) return rejected('ineligible', conflict);
    const markers = contextMarkers(first).filter(marker => contextMarkers(second).includes(marker));
    if (markers.length) return rejected('unverified', first.gem.name + ' and ' + second.gem.name
      + ' share source support marker ' + markers.join(', ') + '; combined applicability is unresolved.');
  }
  const resolution = resolveGroupSupports(profile.skill, profile.definition.id, links, [...knownTypes, 'FixedSpeedProjectile']);
  if (resolution.supersededInstanceIds.length) return rejected('ineligible', 'One or more linked effects would be superseded.');
  if (resolution.state !== 'eligible') return rejected(resolution.state,
    resolution.state === 'ineligible' ? 'Source eligibility rejects this exact grant and link.' :
      'The canonical group resolver cannot establish the combined source type, addition and exclusion rules.');
  if (resolution.activeInstanceIds.length !== links.length || !resolution.activeInstanceIds.includes(support.id)) {
    return rejected('unverified', 'The proposed link is not an independently active resolved effect.');
  }
  // Eligibility describes this exact socket group. The advisor separately flags uncertain use conditions.

  const nextMetadata: Metadata = { ...metadata };
  if (replaceId !== undefined) delete nextMetadata[replaceId];
  nextMetadata[support.id] = { socket: targetSlot + 1, level: 1, quality: 0, statSetId: proposed.statSet.id };
  const next: SkillGroupSave = { ...group, supports: nextIds, supportMetadata: nextMetadata };
  return {
    state: 'eligible',
    reasons: ['The canonical group resolver accepts all enabled links for the exact selected grant.',
      replaceId === undefined ? 'Uses free socket ' + (targetSlot + 1) + '.' : 'Replaces the exact occupied socket ' + (targetSlot + 1) + '.',
      'The proposed support uses its exact level-one source row and zero quality.'],
    next,
  };
}
