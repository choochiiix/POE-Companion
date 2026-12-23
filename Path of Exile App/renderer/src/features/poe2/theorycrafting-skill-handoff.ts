import { supportSockets } from './skills-model.ts';
import type { PoE2SkillGroup, SkillGem } from './skills-types.ts';

export type SkillGroupSave = {
  groupId?: string;
  name?: string;
  skillId?: string;
  level?: number;
  quality?: number;
  supports?: string[];
  supportMetadata?: PoE2SkillGroup['supportMetadata'];
  selected?: boolean;
  weaponSet?: 1 | 2 | 3;
  [key: string]: unknown;
};

/** Select an existing group without dropping its captured mechanic or socket context. */
export function theorycraftingSkillHandoff(
  groups: readonly SkillGroupSave[],
  skill: Pick<SkillGem, 'id' | 'name'>,
  weaponSet: 1 | 2 | 3,
  supportId?: string,
): SkillGroupSave[] | undefined {
  let index = groups.findIndex(group =>
    (group.weaponSet ?? 1) === weaponSet && group.skillId === skill.id && group.selected);
  if (index < 0) index = groups.findIndex(group =>
    (group.weaponSet ?? 1) === weaponSet && group.skillId === skill.id);
  if (index < 0 && groups.length >= 100) return undefined;
  const existing = groups[index];
  const supports = [...(existing?.supports ?? [])];
  const group: SkillGroupSave = {
    ...existing,
    groupId: existing?.groupId || crypto.randomUUID(),
    name: existing?.name || skill.name,
    skillId: skill.id,
    level: existing?.level ?? 1,
    quality: existing?.quality ?? 0,
    supports,
    selected: true,
    weaponSet,
  };
  if (supportId && !supports.includes(supportId)) {
    // Do not truncate imported extra links. Only add when a normal socket is free.
    if (supports.length >= 5) return undefined;
    const socket = supportSockets(supports, existing?.supportMetadata).indexOf('');
    if (socket < 0) return undefined;
    // Preserve current linked settings, but never revive stale settings for the new link.
    const metadata = existing?.supportMetadata;
    group.supportMetadata = {
      ...Object.fromEntries(supports.flatMap(id =>
        metadata && Object.hasOwn(metadata, id) && metadata[id] ? [[id, metadata[id]]] : [])),
      [supportId]: { socket: socket + 1 },
    };
    supports.push(supportId);
  }
  const next = groups.map(row =>
    (row.weaponSet ?? 1) === weaponSet ? { ...row, selected: false } : row);
  if (index >= 0) next[index] = group;
  else next.push(group);
  return next;
}
