import { supportSockets } from '../skills-model.ts';
import type { PoE2SkillGroup } from '../skills-types.ts';

export type Links = Pick<PoE2SkillGroup, 'supports' | 'supportMetadata'>;
export type LinkDraft = Links & { id: number; name: string };

export function readLinks(group?: Record<string, unknown>): Links {
  return {
    supports: Array.isArray(group?.supports) ? [...group.supports] as string[] : [],
    supportMetadata: group?.supportMetadata && typeof group.supportMetadata === 'object'
      ? structuredClone(group.supportMetadata) as Links['supportMetadata'] : {},
  };
}

export function editLink(links: Links, slot: number, id: string): Links {
  if (links.supports.length > 5) return links;
  const slots = supportSockets(links.supports, links.supportMetadata);
  if (slot < 0 || slot >= slots.length || (id && links.supports.includes(id) && slots[slot] !== id)) return links;
  slots[slot] = id;
  const supports = [...slots.filter(Boolean), ...links.supports.slice(5)];
  const supportMetadata: NonNullable<Links['supportMetadata']> = {};
  for (const support of supports) {
    const position = slots.indexOf(support);
    const existing = links.supportMetadata?.[support];
    if (position >= 0) supportMetadata[support] = { ...existing, socket: position + 1 };
    else if (existing) supportMetadata[support] = { ...existing };
  }
  return { supports, supportMetadata };
}

export function linkChanges(current: Links, candidate: Links) {
  return {
    added: candidate.supports.filter(id => !current.supports.includes(id)),
    removed: current.supports.filter(id => !candidate.supports.includes(id)),
    retained: candidate.supports.filter(id => current.supports.includes(id)),
  };
}

export function buildWithLinks({ groups, group, draft, skillId, level, quality, weaponSet, copy }: {
  groups: Record<string, unknown>[]; group?: Record<string, unknown>; draft: LinkDraft;
  skillId: string; level: number; quality: number; weaponSet: number; copy: boolean;
}): Record<string, unknown>[] {
  const name = draft.name.trim() || 'Link variant';
  const source = group && groups.find(row => row.groupId === group.groupId && row.skillId === skillId && Number(row.weaponSet) === weaponSet);
  const links = readLinks(draft);
  if (source && !copy) {
    return groups.map(row => row === source ? { ...row, ...links, selected: true }
      : Number(row.weaponSet) === weaponSet ? { ...row, selected: false } : row);
  }
  if (groups.length >= 100) return groups;
  const baseId = `skill-${skillId}-links`.slice(0, 92);
  let groupId = baseId;
  let suffix = 2;
  while (groups.some(row => row.groupId === groupId)) groupId = `${baseId}-${suffix++}`;
  const next = {
    ...source, groupId, name: name.slice(0, 80), skillId, level: source?.level ?? level,
    quality: source?.quality ?? quality, ...links, weaponSet, selected: true,
  };
  return [...groups.map(row => Number(row.weaponSet) === weaponSet ? { ...row, selected: false } : row), next];
}

/** Build a read-only view of the chosen A or B column. Never select a
 * different copy of the same skill to resolve an ambiguous group. */
export function adviceBaseline(groups:Record<string,unknown>[], target:Record<string,unknown>|undefined,
  skillId:string, set:number, links:Links, level:number, quality:number) {
  if (set!==1&&set!==2&&set!==3) return;
  const sameSkill = (row:Record<string,unknown>)=>row.skillId===skillId&&(row.weaponSet??1)===set;
  const matches = groups.filter(sameSkill);
  if (target && (!sameSkill(target)||!groups.includes(target)||target.enabled===false||
      matches.some(row=>row!==target&&row.groupId===target.groupId))) return;
  if (!target && (matches.length||groups.length>=100)) return;
  const chosen = { ...(target??{}), skillId, weaponSet:set, selected:true,
    level:typeof target?.level==='number'?target.level:level,
    quality:typeof target?.quality==='number'?target.quality:quality, ...readLinks(links) };
  const draft = groups.map(row=>row===target?chosen:(row.weaponSet??1)===set?{...row,selected:false}:row);
  if(!target)draft.push(chosen);
  return {draft, chosen};
}
