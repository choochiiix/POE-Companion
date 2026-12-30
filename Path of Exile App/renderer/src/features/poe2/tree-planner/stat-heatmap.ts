import { heatAt, type HeatPoint } from './heat-field.ts';
import { magnitudeScale, statAmount, type StatAmount } from './stat-strength.ts';
import type { Poe2TreeNode } from '../tree-types.ts';

export const statFamilies = [
  ['life', 'Life', /\blife\b/i],
  ['resistances', 'Resistances', /\bresistances?\b/i],
  ['energy-shield', 'Energy Shield', /\benergy shield\b/i],
  ['mana', 'Mana', /\bmana\b/i],
  ['spirit', 'Spirit', /\bspirit\b/i],
  ['critical', 'Critical strikes', /\bcritical\b/i],
  ['defences', 'Armour / Evasion', /\b(?:armour|evasion|defences)\b/i],
  ['block', 'Block', /\bblock(?:ed|ing)?\b/i],
  ['speed', 'Speed', /\bspeed\b/i],
  ['damage', 'Damage', /\bdamage\b/i],
  ['ailments', 'Ailments', /\b(?:ailments?|ignite|poison|bleed(?:ing)?|shock(?:ed)?|freeze|frozen|chill(?:ed)?)\b/i],
  ['minions', 'Minions', /\bminions?\b/i],
  ['attributes', 'Attributes', /\b(?:attributes?|strength|dexterity|intelligence)\b/i],
  ['projectiles', 'Projectiles', /\bprojectiles?\b/i],
  ['area', 'Area of effect', /\barea of effect\b/i],
] as const;

export type HeatLine = { text: string; conditional: boolean; variant?: string; effectId?: number };
export interface HeatHit extends HeatPoint {
  id: string;
  lines: HeatLine[];
  heat: number;
  nearby: number;
}
export interface StatHeatmap {
  hits: Map<string, HeatHit>;
  hotspots: HeatHit[];
  radius: number;
}

export type HeatSource = Pick<Poe2TreeNode,
  'id' | 'type' | 'x' | 'y' | 'stats' | 'variantEffects' | 'unlockConstraint'>;

const sourceText = (text: string) => text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, id, label) => label || id)
  .replace(/<underline>\{([^}]+)\}/g, '$1').replace(/\s+/g, ' ').trim();

export function matchTreeStats(
  nodes: readonly HeatSource[], family: string, search: string,
  variants: Readonly<Record<string, number>> = {},
): StatHeatmap {
  const hits = new Map<string, HeatHit>();
  const hotspots: HeatHit[] = [];
  const pattern = statFamilies.find(([id]) => id === family)?.[2];
  const query = search.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  if (!pattern && !query) return { hits, hotspots, radius: 0 };

  // Sample comparable values before the text filter. Narrowing to one exact
  // line must not promote a minor modifier to the top of its scale.
  const samples = new Map<string, number[]>();
  const amounts = new Map<string, StatAmount | undefined>();
  for (const node of nodes) {
    if (node.type === 'masteryMarker' || node.type === 'classStart' || node.type === 'ascendancyStart') continue;
    const lines: HeatLine[] = [];
    const ingest = (stat: string, variant?: string, effectId?: number) => {
      const text = sourceText(stat);
      if (pattern && !pattern.test(text)) return;
      if (!amounts.has(text)) amounts.set(text, statAmount(text, pattern));
      const amount = amounts.get(text);
      if (amount && !amount.penalty) {
        const sample = samples.get(amount.key) ?? [];
        sample.push(amount.value);
        samples.set(amount.key, sample);
      }
      if (query && !text.toLocaleLowerCase().includes(query)) return;
      lines.push({ text, variant, effectId, conditional: !!variant || !!node.unlockConstraint ||
        /\b(?:if|while|when|whenever|recently|against|per|for each|after|during|unless)\b/i.test(text) });
    };
    node.stats.forEach(stat => ingest(stat));
    for (const effect of node.variantEffects ?? []) {
      const selected = variants[node.id];
      if (selected != null && effect.effectId !== selected) continue;
      effect.stats.forEach(stat => ingest(stat, effect.skillName ?? 'Variant effect ' + effect.effectId, effect.effectId));
    }
    if (!lines.length) continue;
    hits.set(node.id, { id: node.id, lines, x: node.x, y: node.y, strength: 0, heat: 0, nearby: 0 });
  }

  const strength = magnitudeScale(samples);
  const points = [...hits.values()];
  for (const point of points) {
    // One source per passive, including choices and lines with multiple conditions.
    point.strength = Math.max(...point.lines.map(line => strength(amounts.get(line.text))));
  }
  // Widespread families such as Damage need a narrower footprint to keep
  // individual pockets distinguishable. This is independent of the camera.
  const radius = 1320 / Math.max(1, (points.length / 260) ** .3);
  for (const point of points) {
    const { heat, count } = heatAt(point.x, point.y, points, radius);
    point.heat = heat;
    point.nearby = count - 1;
  }
  // Pick the hottest actual node per neighbourhood so every result is inspectable.
  points.sort((a, b) => b.heat - a.heat || b.strength - a.strength || a.id.localeCompare(b.id));
  for (const point of points) {
    if (!hotspots.some(other => (point.x - other.x) ** 2 + (point.y - other.y) ** 2 <= radius ** 2 / 4)) {
      hotspots.push(point);
    }
  }
  return { hits, hotspots, radius };
}
