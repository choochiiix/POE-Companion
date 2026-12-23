import type { Build } from '../platform.ts';
import type { SkillRecord } from '../theory-data.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { SkillDefinition, SkillLevelData, SkillStatLine, SkillStatSet } from '../skills-types.ts';

export type Part = { id: string; definition: SkillDefinition; set: SkillStatSet; index: number };
export type CurvePoint = { level: number; values: readonly (number | null)[]; text?: string };
export type Curve = { id: string; label: string; group: string; channels: readonly string[]; points: readonly CurvePoint[] };

export function curveParts(skill: SkillRecord): Part[] {
  return skill.skillDefinitions.filter(definition => !definition.supportRules).flatMap(definition =>
    definition.statSets.map((set, index) => ({ id: JSON.stringify([definition.id, set.id]), definition, set, index })));
}
/** Resolve only an unambiguous saved part. A multi-part grant needs user selection. */
export function currentCurvePart(skill: SkillRecord, group: SkillGroupSave) {
  const definitions = skill.skillDefinitions.filter(definition => !definition.supportRules && definition.statSets.length);
  const primary = definitions.filter(definition => definition.primary);
  const definition = typeof group.skillDefinitionId === 'string' ? definitions.find(row => row.id === group.skillDefinitionId) :
    primary.length === 1 ? primary[0] : definitions.length === 1 ? definitions[0] : undefined;
  if (!definition) return undefined;
  const byId = typeof group.statSetId === 'string' ? definition.statSets.find(row => row.id === group.statSetId) : undefined;
  const byIndex = typeof group.skillPart === 'number' && Number.isInteger(group.skillPart) ? definition.statSets[group.skillPart - 1] : undefined;
  if ((group.statSetId !== undefined && !byId) || (group.skillPart !== undefined && !byIndex) ||
      byId && byIndex && byId !== byIndex) return undefined;
  const set = byId ?? byIndex ?? (definition.statSets.length === 1 ? definition.statSets[0] : undefined);
  return set ? curveParts(skill).find(part => part.definition === definition && part.set === set) : undefined;
}
const finite = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
function recordLine(line: SkillStatLine) {
  const ids = line.sourceIds ?? Object.keys(line.valuesById ?? {});
  const values = Array.isArray(line.values) && line.values.length ? line.values.map(finite) :
    ids.map(id => finite(line.valuesById?.[id]));
  if (!ids.length || !values.length || values.every(value => value === null)) return undefined;
  const channels = values.map((_, index) => ids.length === values.length ? ids[index] : 'Recorded value ' + (index + 1));
  return { key: JSON.stringify([ids, channels]), channels, values, text: line.text };
}

export function sourceCurves(set: SkillStatSet): Curve[] {
  const levels = [...set.levels].sort((a, b) => a.level - b.level);
  const curves: Curve[] = [];
  function single(id: string, label: string, group: string, get: (row: SkillLevelData) => number | undefined) {
    const points = levels.map(row => ({ level: row.level, values: [finite(get(row))] }));
    if (points.some(point => point.values[0] !== null)) curves.push({ id, label, group, channels: [label], points });
  }
  single('required-level', 'Required character level', 'Requirements', row => row.requiredLevel);
  const costs = [...new Set(levels.flatMap(row => Object.keys(row.costs ?? {})))];
  for (const key of costs) single('cost:' + key, key + ' cost', 'Costs', row => row.costs?.[key]);
  const reservations = [...new Set(levels.flatMap(row => Object.keys(row.reservations ?? {})))];
  for (const key of reservations) single('reservation:' + key, key + ' reservation', 'Costs', row => row.reservations?.[key]);
  single('damage-multiplier', 'Attack damage multiplier (%)', 'Source stats', row => row.damageMultiplier);
  single('speed-modifier', 'Attack speed modifier (%)', 'Source stats', row => row.attackSpeedModifier);
  single('additional-attack-time', 'Additional attack time (s)', 'Source stats', row => row.additionalAttackTime);
  const lines = new Map<string, { label: string; channels: string[]; rows: Map<number, ReturnType<typeof recordLine>> }>();
  for (const row of levels) {
    for (const line of row.statLines ?? []) {
      const source = recordLine(line);
      if (!source) continue;
      const existing = lines.get(source.key) ?? {
        label: line.text || source.channels.join(' · '), channels: source.channels, rows: new Map(),
      };
      // Duplicate source identities on a row are ambiguous. Omit the
      // affected row instead of arbitrarily choosing a translated line.
      existing.rows.set(row.level, existing.rows.has(row.level) ? undefined : source);
      lines.set(source.key, existing);
    }
  }
  for (const [key, line] of lines) curves.push({
    id: 'source:' + key,
    label: line.label,
    group: 'Source stats',
    channels: line.channels,
    points: levels.map(row => ({ level: row.level, values: line.rows.get(row.level)?.values ?? line.channels.map(() => null), text: line.rows.get(row.level)?.text })),
  });
  return curves;
}

export function stageLevel(draft: Build, group: SkillGroupSave, part: Part, level: number, maxLevel: number): Build | undefined {
  if (!Number.isInteger(level) || level < 1 || level > maxLevel || !part.set.levels.some(row => row.level === level)) return;
  const groups = Array.isArray(draft.poe2Skills) ? draft.poe2Skills : [];
  const matching = groups.filter(row => row === group || group.groupId && row && typeof row === 'object' &&
    (row as SkillGroupSave).groupId === group.groupId);
  if (matching.length !== 1) return;
  return { poe2Skills: groups.map(row => row === matching[0] ? {
    ...(row as SkillGroupSave), level, skillDefinitionId: part.definition.id, statSetId: part.set.id, skillPart: part.index + 1,
  } : row) };
}
