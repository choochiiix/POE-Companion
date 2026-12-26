import { poe2VersionManifest } from './manifest.generated.ts';

export type PatchChange = (typeof poe2VersionManifest.changes)[number];
export type PatchImpact = {
  change: PatchChange;
  paths: string[];
  unresolved: boolean;
};

function strings(value: unknown, path: string, output: Map<string, string[]>, depth = 0): void {
  if (depth > 48 || value === null || value === undefined) return;
  if (typeof value === 'string') {
    const candidate = value.trim();
    const field = path.replace(/\[\d+\]$/u, '').split('.').at(-1);
    const idField = /^(?:allocated(?:NodeIds)?|nodeIds?|pinnedIds|source(?:Ids?)?|route|destinations|passiveIds?)$/iu.test(field ?? '');
    if ((idField && /^\d{3,8}$/.test(candidate)) ||
        (!/^(?:note|notes|title|name|description|text)$/iu.test(field ?? '') && /^(?:passive|node):\d{3,8}$/i.test(candidate))) {
      const id = candidate.includes(':') ? candidate.split(':').at(-1)! : candidate;
      const paths = output.get(id) ?? [];
      paths.push(path || '$');
      output.set(id, paths);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => strings(entry, `${path}[${index}]`, output, depth + 1));
    return;
  }
  if (typeof value === 'object') {
    for (const [key, entry] of Object.entries(value))
      strings(entry, path ? `${path}.${key}` : key, output, depth + 1);
  }
}

/** Intersects one saved record with reviewed patch source IDs. Only exact numeric node IDs match. */
export function intersectPatchChanges(value: unknown, changes: readonly PatchChange[] = poe2VersionManifest.changes): PatchImpact[] {
  const found = new Map<string, string[]>();
  strings(value, '', found);
  return changes.flatMap((change) => {
    const paths = change.sourceIds.flatMap((id) => found.get(id) ?? []);
    if (!paths.length) return [];
    return [{ change, paths: [...new Set(paths)].sort(), unresolved: change.unresolvedIds.length > 0 }];
  });
}

export type PatchImpactRecord = { id: string; name: string; kind: 'build' | 'route' | 'item plan' | 'protected interaction'; impacts: PatchImpact[] };

export function reviewRecords(records: Array<{ id: string; name: string; kind: PatchImpactRecord['kind']; value: unknown }>): PatchImpactRecord[] {
  return records.flatMap(({ id, name, kind, value }) => {
    const impacts = intersectPatchChanges(value);
    return impacts.length ? [{ id, name, kind, impacts }] : [];
  });
}

export type CopyPreview = {
  sourcePatch: string;
  targetPatch: string;
  sourceSnapshotVersion: string;
  targetSnapshotVersion?: string;
  changedRules: number;
  disposition: 'preview-only' | 'copy-ready';
  note: string;
  copy?: Record<string, unknown>;
  impacts: PatchImpact[];
};

/** Builds a read-only copy preview only for an installed, pinned target snapshot. */
export function patchCopyPreview(build: Record<string, unknown>, targetPatch: string): CopyPreview {
  const available = targetPatch === poe2VersionManifest.active.patch;
  const impacts = intersectPatchChanges(build, poe2VersionManifest.changes.filter((change) => change.toPatch === targetPatch));
  return {
    sourcePatch: poe2VersionManifest.active.patch,
    targetPatch,
    sourceSnapshotVersion: poe2VersionManifest.active.snapshotVersion,
    changedRules: poe2VersionManifest.changes.filter((change) => change.toPatch === targetPatch).length,
    disposition: available ? 'copy-ready' : 'preview-only',
    note: available
      ? 'A separate copy can use the active pinned snapshot. Review affected nodes before creating it.'
      : 'No approved pinned target snapshot is installed. The original remains available for inspection and export.',
    ...(available ? { copy: structuredClone(build) } : {}),
    impacts,
  };
}
