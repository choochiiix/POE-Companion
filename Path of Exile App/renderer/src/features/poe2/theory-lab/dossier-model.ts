import { qualityText } from '../gem-card.ts';
import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';
import type { SkillLevelData, SkillStatSet } from '../skills-types.ts';
import { sourceCurves } from './power-curve-model.ts';

export type DossierProperty = { id: string; label: string; group: string; points: { level: number; value: number | null }[] };
const numeric = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;

export function dossierProperties(set: SkillStatSet): DossierProperty[] {
  // Share normal metadata series with Power Curve, but inspect original unformatted
  // valuesById rather than inferring IDs from translated multi-stat lines.
  const structured = sourceCurves(set).filter(curve => !curve.id.startsWith('source:')).map(curve => ({
    id: curve.id, label: curve.label, group: curve.group, points: curve.points.map(point => ({ level: point.level, value: point.values[0] ?? null })),
  }));
  const levels = [...set.levels].sort((a,b) => a.level-b.level);
  const ids = [...new Set(levels.flatMap(row => Object.keys(row.valuesById ?? {})))].sort();
  return [...structured, ...ids.map(id => ({
    id: 'raw:' + id, label: id, group: 'Native source stat IDs',
    points: levels.map(row => ({ level: row.level, value: numeric(row.valuesById?.[id]) })),
  }))].filter(row => row.points.some(point => point.value !== null));
}

export function levelBreakpoints(property: DossierProperty) {
  return property.points.map((point,index) => {
    const previous = property.points[index-1];
    const adjacent = previous?.level === point.level - 1;
    const prior = adjacent ? previous.value : null;
    const delta = point.value !== null && prior !== null ? point.value - prior : null;
    return { ...point, prior, delta, change: point.value === null ? 'Missing' :
      !adjacent || prior === null ? 'First recorded' : delta === 0 ? 'Same' : 'Changed' };
  });
}

export function qualityBreakpoints(set: SkillStatSet, level: SkillLevelData, maximum: number) {
  if (!Number.isSafeInteger(maximum) || maximum < 0 || maximum > 100) return [];
  return (set.qualityLines ?? []).map((line,index) => {
    const template = line.text;
    // A rendered line without a verified source token is static reference text;
    // do not manufacture a quality-dependent interpretation.
    const points = Array.from({length:maximum+1},(_,quality)=>({
      quality, text:qualityText(line,quality,undefined,level.valuesById),
    }));
    const usable = points.every(row => !!row.text);
    const changes = usable ? points.filter((row,i)=>i === 0 || row.text!==points[i-1]!.text) : [];
    return { index, template, ids: line.sourceIds ?? Object.keys(line.valuesById ?? {}), rates: line.valuesById ?? {},
      points, changes, usable };
  });
}

export function equipmentLevelSources(build: Build, weaponSet: 1|2|3) {
  return EQUIPMENT_SLOTS.flatMap(slot => {
    const item = getEquippedItem(build,slot.key,weaponSet);
    if (!item) return [];
    const split = ['implicit','explicit','implicitMods','explicitMods'].some(key=>item[key]!==undefined);
    const fields = split ? [item.implicit ?? item.implicitMods, item.explicit ?? item.explicitMods]
      : [item.modifiers ?? item.modLines ?? item.lines];
    const rows = fields.flatMap(field => Array.isArray(field) ? field : []).flatMap(line => {
      const text = typeof line==='string' ? line : isRecord(line) && typeof line.text==='string' ? line.text : '';
      const raw = isRecord(line) && Array.isArray(line.stats) ? line.stats.filter(isRecord)
        .map(stat=>typeof stat.id==='string' ? stat.id : '') : [];
      const matches = /(?:level of .*(?:skills|gems)|(?:skills|gems).*levels?)/i.test(text) || raw.some(id=>/gem_level|skill.*level/i.test(id));
      return matches ? [{ text: text || 'Untranslated source modifier', ids: raw }] : [];
    });
    const grants = isRecord(item.grantedSkills) ? item.grantedSkills : undefined;
    return rows.length || grants ? [{ slot:slot.label, name:item.name ?? item.baseId ?? item.itemId ?? 'Unknown item', rows, grants }] : [];
  });
}
