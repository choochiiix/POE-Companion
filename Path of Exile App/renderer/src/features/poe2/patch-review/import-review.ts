import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import { inspectBuildEnvelope, poe2Patch, poe2SnapshotVersion, validateBuild } from '../platform.ts';
import type { Poe2CalculationData } from '../calculations-adapter.ts';
import { intersectPatchChanges } from './model.ts';

/** Explicit transition for an external native file. It never changes a node ID or infers a replacement. */
export function reviewSnapshot(raw: string, data: Poe2CalculationData) {
  const envelope = inspectBuildEnvelope(raw);
  const build = envelope.build;
  if (envelope.patch === poe2Patch && envelope.snapshotVersion === poe2SnapshotVersion)
    throw Error('This file already uses the installed snapshot.');
  const missing = new Set<string>();
  const tree = isRecord(data.tree) && isRecord(data.tree.nodes) ? data.tree.nodes : undefined;
  const skills = isRecord(data.skills) && Array.isArray(data.skills.gems) ? data.skills.gems : undefined;
  const bases = isRecord(data.items) && Array.isArray(data.items.bases) ? data.items.bases : undefined;
  const characters = isRecord(data.characters) && Array.isArray(data.characters.classes) ? data.characters.classes : undefined;
  if (!tree || !skills || !bases || !characters) throw Error('Load the pinned data before reviewing a copy.');
  if (build.className && !characters.some(c => c.name === build.className)) missing.add('Class ' + String(build.className));
  if (isRecord(build.tree)) {
    const saved = isRecord(build.tree.savedStates) ? Object.values(build.tree.savedStates) : [];
    for (const allocation of [build.tree, ...saved]) {
      if (!isRecord(allocation) || !Array.isArray(allocation.allocatedNodeIds)) continue;
      for (const id of allocation.allocatedNodeIds) if (!Object.hasOwn(tree, id)) missing.add('Passive ' + id);
    }
  }
  if (Array.isArray(build.poe2Skills)) for (const row of build.poe2Skills) {
    for (const id of [row.skillId, ...(row.supports ?? [])])
      if (!skills.some(skill => skill.id === id)) missing.add('Gem ' + id);
  }
  for (const slot of EQUIPMENT_SLOTS) for (const set of slot.weapon ? [1, 2, 3] as const : [1] as const) {
    const item = getEquippedItem(build, slot.key, set);
    if (item && !bases.some(b => b.id === item.baseId)) missing.add(slot.label + ' · ' + (item.baseId ?? 'unknown base'));
  }
  const impacts = intersectPatchChanges(build);
  const unresolved = impacts.filter(impact => impact.unresolved);
  const copy = missing.size || unresolved.length ? undefined : validateBuild(structuredClone(build));
  return { envelope, missing: [...missing], impacts, unresolved, copy };
}
