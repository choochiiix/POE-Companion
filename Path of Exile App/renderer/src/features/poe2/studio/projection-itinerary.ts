import type { Poe2ItemRequirementInput } from '../../../../../calculation-engine/poe2/model.ts';
import type { projectionRequirements } from './projection-model.ts';
import { escapeGuideHtml } from '../intelligence/progression-guide.ts';

type RequirementRow = ReturnType<typeof projectionRequirements>['rows'][number];
export type ItineraryEntry = { key: string; title: string; details: string; sourceGap: boolean; blocker: boolean; reviewed: boolean; level: number | null };
export type ItineraryGroup = { id: string; title: string; level: number | null; entries: ItineraryEntry[] };

export function itineraryKey(row: RequirementRow) {
  return JSON.stringify([row.input.sourceId, row.input.itemId, row.requiredLevel, row.input.requiredAttributes, row.input.allowedSlots, row.input.requirementsKnown]);
}

export function buildItinerary(requirements: ReturnType<typeof projectionRequirements>, level: number, blockersOnly: boolean, reviewed: readonly string[], name: (input: Poe2ItemRequirementInput) => string) {
  const entries = requirements.rows.map(row => {
    const key = itineraryKey(row);
    const attributes = Object.entries(row.input.requiredAttributes ?? {}).filter(([, amount]) => typeof amount === 'number' && amount > 0).map(([attribute, amount]) => `${amount} ${attribute}`);
    const deficits = Object.entries(row.result?.deficits ?? {}).filter(([, amount]) => typeof amount === 'number' && amount > 0).map(([attribute, amount]) => `${attribute} ${amount}`);
    const sourceGap = !row.input.requirementsKnown || row.requiredLevel === null || row.result?.status === 'unknown' || !row.result;
    const blocker = row.levelState === 'future' || row.result?.status !== 'met' || sourceGap;
    const details = [row.requiredLevel === null ? 'Level requirement unavailable' : `Requires level ${row.requiredLevel}`, attributes.length ? `Attributes: ${attributes.join(', ')}` : '', `Canonical status: ${row.result?.status ?? 'unknown'}`, deficits.length ? `Current deficits: ${deficits.join(', ')}` : '', ...(row.result?.reasons ?? [])].filter(Boolean).join(' · ');
    return { key, title: name(row.input), details, sourceGap, blocker, reviewed: reviewed.includes(key), level: row.requiredLevel } satisfies ItineraryEntry;
  }).filter(row => !blockersOnly || row.blocker);
  const levels = [...new Set(entries.flatMap(row => row.level !== null && row.level > level ? [row.level] : []))].sort((a,b) => a-b);
  const groups: ItineraryGroup[] = [
    { id: 'now', title: `Review at level ${level}`, level: null, entries: entries.filter(row => row.level !== null && row.level <= level) },
    ...levels.map(threshold => ({ id: `level-${threshold}`, title: `Level ${threshold} · equipment / gem threshold`, level: threshold, entries: entries.filter(row => row.level === threshold) })),
    { id: 'unknown', title: 'Unresolved level requirements', level: null, entries: entries.filter(row => row.level === null) },
  ].filter(group => group.entries.length);
  return { groups, entries, nextLevel: levels.find(threshold => threshold >= 1 && threshold <= 100) ?? null,
    completed: entries.filter(row => row.reviewed).length, gaps: entries.filter(row => row.sourceGap).length, blockers: entries.filter(row => row.blocker).length };
}

export type ItineraryDocument = { activeName: string; targetName: string; gear: boolean; skills: boolean; level: number; weaponSet: number; blockersOnly: boolean; groups: ItineraryGroup[] };
const title = (doc: ItineraryDocument) => `${doc.activeName} · Level ${doc.level} itinerary`;
const source = (doc: ItineraryDocument) => `${doc.targetName}${doc.gear || doc.skills ? ` (${[doc.gear ? 'equipment' : '', doc.skills ? 'gems and links' : ''].filter(Boolean).join(' + ')})` : ' (current equipment and gems)'}`;
const note = 'Review means checked manually, not that eligibility is established. Future markers are recorded character-level thresholds. Attributes, Spirit, passive budgets, sockets and weapon compatibility require canonical checks at each stage. Unknown requirements remain unknown. No rewards or gear are granted by following this checklist.';
const markdownText = (value: string) => escapeGuideHtml(value).replace(/[\\`*_[\]#~|!()+\-]/g, '\\$&').replace(/\r?\n/g, ' ');

export function itineraryMarkdown(doc: ItineraryDocument) {
  return [`# ${markdownText(title(doc))}`, '', `**Loadout source:** ${markdownText(source(doc))}`, `**Active weapon set:** ${doc.weaponSet} · ${doc.blockersOnly ? 'Blockers only' : 'All requirements'}`, '', ...doc.groups.flatMap(group => [`## ${markdownText(group.title)}`, '', ...group.entries.map(row => `- [${row.reviewed ? 'x' : ' '}] **${markdownText(row.title)}**${row.sourceGap ? ' [Source gap]' : ''} — ${markdownText(row.details)}`), '']), markdownText(note)].join('\n');
}

export function itineraryHtml(doc: ItineraryDocument) {
  const h = escapeGuideHtml;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${h(title(doc))}</title><style>body{margin:0;background:#eef2f1;color:#172e2c;font:14px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}main{max-width:800px;margin:auto;background:white;padding:30px}h1{font-size:28px;line-height:1.12;margin:0 0 8px}h2{font-size:17px;color:#235e50;border-bottom:1px solid #b9d1c6;padding-bottom:4px;margin:20px 0 5px;break-after:avoid}.meta,p{color:#415651;margin:4px 0}ul{list-style:none;padding:0;margin:0}li{display:grid;grid-template-columns:20px 1fr;gap:6px;padding:7px 0;border-bottom:1px solid #e2e9e5;break-inside:avoid}li b{display:block}li small{color:#415651}label{font-weight:700}.gap{color:#8e5a00;font-size:12px;font-weight:700}footer{margin-top:16px;padding-top:10px;border-top:2px solid #235e50;color:#415651;font-size:12px}@media print{@page{margin:14mm}body,main{background:white;margin:0;padding:0;max-width:none}h1{font-size:22pt}}</style></head><body><main><header><h1>${h(title(doc))}</h1><p class="meta">Loadout source: ${h(source(doc))} · Active weapon set ${doc.weaponSet} · ${doc.blockersOnly ? 'Blockers only' : 'All requirements'}</p></header>${doc.groups.map(group => `<section><h2>${h(group.title)}</h2><ul>${group.entries.map(row => `<li><span aria-label="${row.reviewed ? 'Reviewed' : 'Not reviewed'}">${row.reviewed ? '☑' : '☐'}</span><div><b>${h(row.title)}${row.sourceGap ? ' <span class="gap">Source gap</span>' : ''}</b><small>${h(row.details)}</small></div></li>`).join('')}</ul></section>`).join('')}<footer>${h(note)}</footer></main></body></html>`;
}
