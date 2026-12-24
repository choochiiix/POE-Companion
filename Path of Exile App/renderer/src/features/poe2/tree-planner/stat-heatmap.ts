import type { IndexedTreeNode } from '../tree-model.ts';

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

export type HeatLine = { text: string; conditional: boolean; variant?: string };
export type HeatHit = { id: string; lines: HeatLine[] };
export type HeatCluster = { x: number; y: number; radius: number; count: number };
export interface StatHeatmap {
  hits: Map<string, HeatHit>;
  clusters: HeatCluster[];
}

const sourceText = (text: string) => text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, id, label) => label || id)
  .replace(/<underline>\{([^}]+)\}/g, '$1');

export function matchTreeStats(nodes: IndexedTreeNode[], family: string, search: string): StatHeatmap {
  const hits = new Map<string, HeatHit>();
  const clusters: HeatCluster[] = [];
  const pattern = statFamilies.find(([id]) => id === family)?.[2];
  const query = search.trim().toLocaleLowerCase();
  if (!pattern && !query) return { hits, clusters };
  const groups = new Map<string, IndexedTreeNode[]>();
  for (const node of nodes) {
    if (node.type === 'masteryMarker' || node.type === 'classStart' || node.type === 'ascendancyStart') continue;
    const lines: HeatLine[] = [];
    const ingest = (stat: string, variant?: string) => {
      const text = sourceText(stat);
      if ((pattern && !pattern.test(text)) || (query && !text.toLocaleLowerCase().includes(query))) return;
      lines.push({ text, variant, conditional: !!variant || !!node.unlockConstraint ||
        /\b(?:if|while|when|whenever|recently|against|per|for each|after|during|unless)\b/i.test(text) });
    };
    node.stats.forEach(stat => ingest(stat));
    for (const effect of node.variantEffects ?? []) {
      effect.stats.forEach(stat => ingest(stat, effect.skillName ?? 'Variant effect ' + effect.effectId));
    }
    if (!lines.length) continue;
    hits.set(node.id, { id: node.id, lines });
    const groupId = (node.ascendancyId ?? '') + '|' + node.group;
    const group = groups.get(groupId) ?? [];
    group.push(node);
    groups.set(groupId, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const x = group.reduce((sum, node) => sum + node.x, 0) / group.length;
    const y = group.reduce((sum, node) => sum + node.y, 0) / group.length;
    const radius = Math.max(160, ...group.map(node => Math.hypot(node.x - x, node.y - y) + 140));
    clusters.push({ x, y, radius, count: group.length });
  }
  return { hits, clusters };
}
