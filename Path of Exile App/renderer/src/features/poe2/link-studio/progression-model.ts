import type { SkillLevelData, SkillStatSet } from '../skills-types.ts';

export type ProgressTrack = { id: string; name: string; detail?: string; values: Map<number, number> };

export function progressionTracks(set: SkillStatSet): ProgressTrack[] {
  const tracks = new Map<string, ProgressTrack>();
  function add(level: number, id: string, name: string, value: unknown, detail?: string) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    let track = tracks.get(id);
    if (!track) {
      track = { id, name, detail, values: new Map() };
      tracks.set(id, track);
    }
    track.values.set(level, value);
  }
  const humanize = (id: string) => id.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  const fields = [
    ['requiredLevel', 'Required character level'], ['damageMultiplier', 'Attack damage multiplier (%)'],
    ['attackSpeedModifier', 'Attack speed modifier (%)'], ['additionalAttackTime', 'Additional attack time (seconds)'],
  ] as const;
  for (const row of set.levels) {
    for (const line of row.statLines) {
      const values = { ...line.valuesById };
      if (line.sourceIds && line.values && line.sourceIds.length === line.values.length) {
        line.sourceIds.forEach((id, index) => { values[id] ??= line.values![index]; });
      }
      for (const [id, value] of Object.entries(values)) {
        add(row.level, `stat:${id}`, humanize(id), row.valuesById[id] ?? value, line.text);
      }
    }
    for (const [id, value] of Object.entries(row.costs)) add(row.level, `cost:${id}`, `${id} cost`, value);
    for (const [id, value] of Object.entries(row.reservations ?? {})) add(row.level, `reservation:${id}`, `${id} reservation`, value);
    for (const [field, name] of fields) add(row.level, `field:${field}`, name, row[field]);
  }
  return [...tracks.values()];
}

export function levelChanges(track: ProgressTrack, levels: SkillLevelData[]) {
  const sorted = [...new Set(levels.map(row => row.level))].sort((a, b) => a - b);
  const changes: { before: number; after: number; from: number; to: number; gap: boolean }[] = [];
  let previous: { level: number; value: number } | undefined;
  for (const level of sorted) {
    const value = track.values.get(level);
    if (value === undefined) continue;
    if (previous && value !== previous.value) {
      changes.push({ before: previous.level, after: level, from: previous.value, to: value, gap: level !== previous.level + 1 });
    }
    previous = { level, value };
  }
  return changes;
}

export function observedSegments(track: ProgressTrack, min: number, max: number) {
  const segments: { level: number; value: number }[][] = [];
  let current: { level: number; value: number }[] = [];
  for (let level = min; level <= max; level += 1) {
    const value = track.values.get(level);
    if (value === undefined) {
      if (current.length) segments.push(current);
      current = [];
    } else current.push({ level, value });
  }
  if (current.length) segments.push(current);
  return segments;
}
