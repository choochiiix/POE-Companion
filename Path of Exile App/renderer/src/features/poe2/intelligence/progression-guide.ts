import { EQUIPMENT_SLOTS, getEquippedItem, isRecord, itemStableId } from '../character-model.ts';
import type { Poe2ItemRecord } from '../character-model.ts';
import type { Build } from '../platform.ts';
import type { SkillGem } from '../skills-types.ts';
import type { Poe2TreeData } from '../tree-types.ts';
import { campaignActs, campaignRewards, choiceState, readRewards, rewardEffect, rewardProgress, rewardStatus } from '../campaign/campaign-planner.ts';
import { gemRequirement, progressionPlan, type ProgressionMilestone } from './progression.ts';

export type GuideScope = 'all' | 'selected' | 'through' | 'remaining';
export type GuideIndex = { gems?: Map<string, SkillGem>; items?: Map<string, Poe2ItemRecord>; tree?: Poe2TreeData };
export type GuideRow = { title: string; detail: string; status?: 'done' | 'open' | 'warning' };
export type GuideSection = { title: string; note?: string; rows: GuideRow[] };
export type GuideStage = { number: number; title: string; targetLevel: number; capturedLevel: number | null; identity: string; completed: number; total: number; notes: string; sections: GuideSection[]; warnings: string[] };
export type LevelingGuide = { title: string; notes: string; scope: string; stages: GuideStage[]; completed: number; total: number; sourceNotes: string[]; nextAction: string | null };

type Stage = ReturnType<typeof progressionPlan>[number];

export function guideStages(plan: readonly Stage[], scope: GuideScope, selectedIndex: number) {
  if (scope === 'all') return [...plan];
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= plan.length) return [];
  if (scope === 'selected') return [plan[selectedIndex]!];
  return scope === 'through' ? plan.slice(0, selectedIndex + 1) : plan.slice(selectedIndex);
}

const fallback = (value: unknown, missing = 'Unknown') => typeof value === 'string' && value.trim() ? value : missing;
const describe = (value: unknown) => value === undefined ? 'not captured' : typeof value === 'string' ? value : JSON.stringify(value);

function itemName(item: Poe2ItemRecord | null, index: GuideIndex) {
  if (!item) return 'Empty';
  return fallback(item.name, fallback(index.items?.get(itemStableId(item))?.name, fallback(item.baseType, fallback(item.baseId, itemStableId(item) || 'Unknown item'))));
}

function itemMods(item: Poe2ItemRecord) {
  return [...(Array.isArray(item.implicit) ? item.implicit : []), ...(Array.isArray(item.explicit) ? item.explicit : [])].flatMap(value => {
    const text = typeof value === 'string' ? value : isRecord(value) ? value.text : undefined;
    return typeof text === 'string' && text.trim() ? [text] : [];
  });
}

function gemName(id: unknown, index: GuideIndex, name?: unknown) {
  return fallback(index.gems?.get(String(id))?.name, fallback(name, fallback(id, 'Unknown gem')));
}

function gemGroup(build: Build, rowIndex: number, index: GuideIndex) {
  const row = Array.isArray(build.poe2Skills) ? build.poe2Skills[rowIndex] : null;
  return isRecord(row) ? gemName(row.skillId, index, row.name) : 'Unknown skill group';
}

function passiveLabel(id: string, build: Build, index: GuideIndex) {
  const className = fallback(build.className, '');
  const name = index.tree?.classNodeOverrides?.[className]?.[id]?.name ?? index.tree?.nodes?.[id]?.name;
  return name ? `${name} [${id}]` : `Node ${id}`;
}

function requirementText(rows: Array<{ key: string; value: number }>) {
  return rows.length ? rows.map(row => `${row.key === 'level' ? 'Level' : row.key} ${row.value}`).join(' · ') : 'Requirements unavailable';
}

function stageSections(stage: Stage, previous: Stage | undefined, index: GuideIndex): GuideSection[] {
  const { milestone, capture, transition } = stage;
  const sections: GuideSection[] = [{
    title: 'Checklist', note: 'Completion follows your saved manual checklist.', rows: stage.tasks.map(task => ({
      title: task.title, detail: task.detail, status: milestone.done.includes(task.id) ? 'done' : 'open',
    })),
  }];
  if (transition && previous) {
    const gearRows = transition.equipment.changes.map(change => {
      const old = getEquippedItem(previous.milestone.build, change.slot, change.weaponSet ?? 1);
      const current = getEquippedItem(milestone.build, change.slot, change.weaponSet ?? 1);
      const slot = EQUIPMENT_SLOTS.find(value => value.key === change.slot)?.label ?? change.slot;
      return { title: `${slot}${change.weaponSet ? ` · Set ${change.weaponSet}` : ''} — ${change.kind}`, detail: `${itemName(old, index)} → ${itemName(current, index)}${change.changedFields.length ? `\nChanged fields: ${change.changedFields.join(', ')}` : ''}` };
    });
    const tree = transition.tree;
    const passiveRows: GuideRow[] = tree.comparable ? [
      { title: `Allocate ${tree.added.length}`, detail: tree.added.map(id => passiveLabel(id, milestone.build, index)).join(' · ') || 'None' },
      { title: `Remove ${tree.removed.length}`, detail: tree.removed.map(id => passiveLabel(id, previous.milestone.build, index)).join(' · ') || 'None' },
      ...tree.weaponSets.map(row => ({ title: `${passiveLabel(row.id, milestone.build, index)} · weapon sets`, detail: `${row.before.join(', ') || 'Shared'} → ${row.after.join(', ') || 'Shared'}` })),
      ...tree.choices.map(row => ({ title: `${passiveLabel(row.id, milestone.build, index)} · ${row.kind}`, detail: `${describe(row.before)} → ${describe(row.after)}` })),
    ] : [{ title: 'Passive comparison unavailable', detail: tree.reason, status: 'warning' }];
    const skills = transition.skills;
    const fieldValue = (field: string, value: unknown) => field === 'supports' && Array.isArray(value) ? value.map(id => gemName(id, index)).join(', ') || 'None'
      : field === 'skillId' ? gemName(value, index) : describe(value);
    const skillRows: GuideRow[] = skills.comparable ? [
      ...skills.changed.map(row => ({ title: `Set ${row.set} · ${gemGroup(previous.milestone.build, row.beforeIndex, index)} → ${gemGroup(milestone.build, row.afterIndex, index)}`, detail: row.changes.map(change => `${change.field}: ${fieldValue(change.field, change.before)} → ${fieldValue(change.field, change.after)}`).join('\n') })),
      ...skills.unmatchedBefore.map(row => ({ title: `Set ${row.set} · unmatched previous group`, detail: gemGroup(previous.milestone.build, row.index, index) })),
      ...skills.unmatchedAfter.map(row => ({ title: `Set ${row.set} · unmatched current group`, detail: gemGroup(milestone.build, row.index, index) })),
    ] : [{ title: 'Gem comparison unavailable', detail: skills.reason, status: 'warning' }];
    sections.push(
      { title: `Equipment changes from ${previous.milestone.name}`, note: transition.equipment.limitations.join(' '), rows: gearRows.length ? gearRows : [{ title: 'No captured changes', detail: 'Equipment matches the previous snapshot.' }] },
      { title: 'Passive changes', note: tree.comparable ? tree.limitations.join(' ') : undefined, rows: passiveRows },
      { title: 'Gem and support changes', note: skills.comparable ? skills.limitations.join(' ') : undefined, rows: skillRows.length ? skillRows : [{ title: 'No matched group changes', detail: 'Captured gem groups match the previous snapshot.' }] },
    );
  }
  sections.push({ title: 'Equipment snapshot', note: 'Requirements and modifier lines are captured values. Check eligibility and item rolls in game.', rows: capture.gear.map(({ label, item }) => {
    const requirement = stage.requirements.find(value => value.label === label);
    const mods = itemMods(item);
    return { title: `${label} · ${itemName(item, index)}`, detail: [requirementText(requirement?.values ?? []), ...mods].join('\n'), ...(requirement?.aboveTarget ? { status: 'warning' as const } : {}) };
  }) });
  sections.push({ title: 'Skill snapshot', note: 'Supports and level requirements are resolved from available local records. Missing requirements remain unknown.', rows: (capture.gems ?? []).map(row => {
    const required = gemRequirement(row, index.gems ?? new Map());
    const supports = Array.isArray(row.supports) ? row.supports.map(id => gemName(id, index)) : [];
    return { title: `Set ${String(row.weaponSet ?? 1)} · ${gemName(row.skillId, index, row.name)}`, detail: `Gem level ${String(row.level ?? 'unknown')} · Quality ${String(row.quality ?? 'unknown')}${row.enabled === false ? ' · Disabled' : ''}\n${required === null ? 'Level requirement unavailable' : `Requires level ${required}`}\nSupports: ${supports.join(', ') || 'None captured'}`, ...(required !== null && required > milestone.level ? { status: 'warning' as const } : {}) };
  }) });
  const tree = isRecord(milestone.build.tree) ? milestone.build.tree : {};
  const ids = Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds.filter((id): id is string => typeof id === 'string') : null;
  sections.push({ title: 'Passive snapshot', note: 'Node names use the current local tree. Snapshots do not verify tree source or version.', rows: ids?.length ? [{ title: `${ids.length} allocations`, detail: ids.map(id => passiveLabel(id, milestone.build, index)).join(' · ') }] : [{ title: ids ? 'No captured allocations' : 'Passive allocations unavailable', detail: '' }] });
  const rewards = readRewards(milestone.build);
  sections.push({ title: 'Campaign reward route', note: 'Act reward states come from this snapshot. They do not establish which act the character has reached.', rows: campaignActs.map(act => {
    const rows = campaignRewards.filter(reward => reward.act === act.id);
    const progress = rewardProgress(rewards, rows);
    const detail = rows.map(row => {
      const status = rewardStatus(rewards, row);
      if (row.kind === 'fixed') return `${row.title}: ${status === 'present' ? rewardEffect(row.id) : status}`;
      const choice = choiceState(rewards, row);
      const description = choice === 'attribute' ? rewardEffect(row.attribute) : choice === 'resistance' ? rewardEffect(row.resistance) : choice === 'absent' ? 'neither acquired' : choice === 'attribute-absent' ? 'attribute absent; resistance unknown' : choice === 'resistance-absent' ? 'resistance absent; attribute unknown' : 'unknown';
      return `${row.title}: ${description}`;
    });
    return { title: `${act.title} · ${progress.present}/${progress.total} acquired`, detail: detail.join('\n') };
  }) });
  return sections;
}

export function createLevelingGuide(input: { name: string; notes: string; milestones: readonly ProgressionMilestone[]; scope: GuideScope; selectedIndex: number; index?: GuideIndex }): LevelingGuide {
  const index = input.index ?? {};
  const plan = progressionPlan(input.milestones);
  const selected = guideStages(plan, input.scope, input.selectedIndex);
  const stages = selected.map(stage => {
    const number = plan.indexOf(stage) + 1;
    const previous = plan[number - 2];
    const { milestone, capture, transition } = stage;
    const warnings = [
      ...(capture.level !== milestone.level ? [capture.level === null ? 'Captured level unavailable.' : `Captured level ${capture.level} differs from target ${milestone.level}.`] : []),
      ...((transition?.levelPlan.targetDelta ?? 0) < 0 ? ['Target level is lower than the preceding saved milestone.'] : []),
      ...(stage.requirements.some(row => row.aboveTarget) ? ['Some recorded items require a level above the target.'] : []),
      ...(capture.gems?.some(row => (gemRequirement(row, index.gems ?? new Map()) ?? 0) > milestone.level) ? ['Some sourced gem requirements exceed the target level.'] : []),
    ];
    return { number, title: milestone.name, targetLevel: milestone.level, capturedLevel: capture.level,
      identity: [fallback(milestone.build.className), typeof milestone.build.ascendancy === 'string' && milestone.build.ascendancy ? milestone.build.ascendancy : null].filter(Boolean).join(' · '),
      completed: stage.completed, total: stage.tasks.length, notes: milestone.notes, sections: stageSections(stage, previous, index), warnings };
  });
  const next = selected.flatMap(stage => stage.tasks.filter(task => !stage.milestone.done.includes(task.id)).map(task => `${stage.milestone.name} · Level ${stage.milestone.level} · ${task.title}`))[0] ?? null;
  return { title: input.name, notes: input.notes, scope: input.scope === 'all' ? 'Entire roadmap' : input.scope === 'selected' ? 'Selected milestone' : input.scope === 'through' ? 'Start through selected milestone' : 'Selected milestone to final milestone', stages,
    completed: stages.reduce((sum, stage) => sum + stage.completed, 0), total: stages.reduce((sum, stage) => sum + stage.total, 0), nextAction: next,
    sourceNotes: ['Saved milestone order is preserved. Target levels are plans and captured levels are snapshot values. This guide does not establish legality, automatic progression or damage estimates.',
      `Local name resolution: skills ${index.gems ? 'available' : 'unavailable'}, items ${index.items ? 'available' : 'unavailable'}, passive tree ${index.tree ? 'available' : 'unavailable'}. Unknown names retain captured names or IDs.`] };
}

export function escapeGuideHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const html = escapeGuideHtml;
const markdown = (value: string) => html(value).replace(/[\\`*_[\]#~|]/g, '\\$&').replace(/\r?\n/g, '  \n');

export function levelingGuideMarkdown(guide: LevelingGuide) {
  const lines = [`# ${markdown(guide.title)} — Leveling guide`, '', `**Scope:** ${guide.scope}`, `**Progress:** ${guide.completed}/${guide.total} checklist steps completed`, ...(guide.nextAction ? [`**Next:** ${markdown(guide.nextAction)}`] : []), ''];
  if (guide.notes.trim()) lines.push('## Build notes', '', markdown(guide.notes), '');
  lines.push('## Roadmap', '', ...guide.stages.map(stage => `- Level ${stage.targetLevel} · ${markdown(stage.title)} (${stage.completed}/${stage.total} complete)`), '');
  for (const stage of guide.stages) {
    lines.push(`## Level ${stage.targetLevel} · ${markdown(stage.title)}`, '', `Milestone ${stage.number} · ${markdown(stage.identity)} · Captured level ${stage.capturedLevel ?? 'unknown'} · ${stage.completed}/${stage.total} steps completed`, '');
    for (const warning of stage.warnings) lines.push(`- **Review:** ${markdown(warning)}`);
    if (stage.notes.trim()) lines.push('', markdown(stage.notes), '');
    for (const section of stage.sections) {
      lines.push('', `### ${markdown(section.title)}`, '', ...(section.note ? [markdown(section.note), ''] : []));
      if (!section.rows.length) lines.push('No captured entries.');
      for (const row of section.rows) lines.push(`- ${row.status === 'done' ? '[x] ' : row.status === 'open' ? '[ ] ' : row.status === 'warning' ? '**Review:** ' : ''}**${markdown(row.title)}**${row.detail ? ` — ${markdown(row.detail).replace(/\n/g, '\n  ')}` : ''}`);
    }
    lines.push('');
  }
  lines.push('## Source notes', '', ...guide.sourceNotes.map(note => `- ${markdown(note)}`));
  return lines.join('\n');
}

const htmlRows = (section: GuideSection) => section.rows.length ? `<dl>${section.rows.map(row => `<div><dt>${row.status ? `<span class="status ${row.status}">${row.status === 'done' ? 'Complete' : row.status === 'open' ? 'To do' : 'Review'}</span> ` : ''}${html(row.title)}</dt>${row.detail ? `<dd>${html(row.detail)}</dd>` : ''}</div>`).join('')}</dl>` : '<p>No captured entries.</p>';

export function levelingGuideHtml(guide: LevelingGuide) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${html(guide.title)} — Leveling guide</title>
<style>
:root{color-scheme:light;--ink:#152b2b;--sub:#465b5b;--line:#cbd8d4;--accent:#176c58;--soft:#edf6f2;--review:#8a5300;font:16px/1.5 system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;background:#eef3f1;color:var(--ink);overflow-wrap:anywhere}main{max-width:1060px;margin:auto;padding:36px clamp(15px,4vw,48px);background:#fff;min-height:100vh}h1,h2,h3,p{margin:0}h1{font-size:clamp(1.8rem,5vw,2.8rem);line-height:1.1;letter-spacing:-.035em}h2{font-size:1.6rem;line-height:1.2;letter-spacing:-.025em}h3{font-size:1.03rem;margin-bottom:8px}header.top{padding:0 0 24px;border-bottom:3px solid var(--accent)}.eyebrow{color:var(--accent);font-weight:750;text-transform:uppercase;letter-spacing:.08em;font-size:.75rem;margin-bottom:8px}.meta,.note{color:var(--sub);font-size:.9rem}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:20px 0}.summary>div{background:var(--soft);border-radius:6px;padding:13px 15px}.summary strong{font-size:1.25rem;display:block}.summary small{color:var(--sub)}a{color:#0d6450;text-decoration:underline;text-underline-offset:3px}.toc{margin:24px 0;padding:16px;border:1px solid var(--line);border-radius:6px}.toc ol{margin:7px 0 0;padding-left:22px}.toc li{padding:3px}.stage{margin:34px 0;padding-top:24px;border-top:2px solid var(--accent)}.stage header{display:grid;gap:5px;break-after:avoid}.stage-meta{padding:8px 12px;background:var(--soft);border-left:3px solid var(--accent);font-size:.9rem}.stage-notes{white-space:pre-wrap;margin:12px 0;padding:12px;border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:5px}.warnings{color:var(--review);padding:8px 10px;border:1px solid #d6bb8b;border-radius:5px;margin:10px 0}.section{margin:18px 0;break-inside:auto}.section h3{break-after:avoid}.note{margin:4px 0 8px}dl{margin:0;border:1px solid var(--line);border-radius:5px;overflow:hidden}dl>div{padding:8px 11px;border-bottom:1px solid var(--line);display:grid;grid-template-columns:minmax(140px,1fr) minmax(0,2fr);gap:8px;break-inside:avoid}dl>div:last-child{border-bottom:0}dt{font-weight:650}dd{margin:0;color:var(--sub);white-space:pre-wrap}.status{display:inline-block;font-size:.72rem;font-weight:750;border:1px solid var(--line);border-radius:4px;padding:1px 5px;margin-right:3px;white-space:nowrap}.status.done{color:var(--accent)}.status.open{color:var(--sub)}.status.warning{color:var(--review)}footer{color:var(--sub);font-size:.86rem;border-top:1px solid var(--line);padding:18px 0}footer p{margin:5px 0}@media(max-width:560px){dl>div{grid-template-columns:1fr;gap:3px}main{padding:18px 14px}.stage{margin:22px 0}}@media print{@page{margin:14mm}body,main{background:#fff;margin:0;padding:0;max-width:none;font-size:10pt}.summary>div,.stage-meta{background:none;border:1px solid var(--line)}.stage{break-before:page;margin:0;padding-top:8px}.toc{break-inside:avoid}h1{font-size:24pt}h2{font-size:18pt}h3{font-size:12pt}.section{margin:10px 0}a{color:inherit;text-decoration:none}}</style></head><body><main>
<header class="top"><p class="eyebrow">Path of Exile 2 · Leveling guide</p><h1>${html(guide.title)}</h1><p class="meta">${html(guide.scope)} · Saved milestone snapshots</p><div class="summary"><div><strong>${guide.stages.length}</strong><small>Milestones in scope</small></div><div><strong>${guide.completed}/${guide.total}</strong><small>Checklist steps completed</small></div>${guide.nextAction ? `<div><small>Next Action</small><strong>${html(guide.nextAction)}</strong></div>` : ''}</div>${guide.notes.trim() ? `<section><h2>Build notes</h2><p class="stage-notes">${html(guide.notes)}</p></section>` : ''}</header>
<nav class="toc" aria-label="Roadmap"><h2>Roadmap</h2><ol>${guide.stages.map(stage => `<li><a href="#stage-${stage.number}">Level ${stage.targetLevel} · ${html(stage.title)}</a> <span class="meta">(${stage.completed}/${stage.total} complete)</span></li>`).join('')}</ol></nav>
${guide.stages.map(stage => `<article class="stage" id="stage-${stage.number}"><header><p class="eyebrow">Milestone ${stage.number}</p><h2>Level ${stage.targetLevel} · ${html(stage.title)}</h2><p class="stage-meta">${html(stage.identity)} · Captured level ${stage.capturedLevel ?? 'unknown'} · ${stage.completed}/${stage.total} checklist steps</p></header>${stage.warnings.length ? `<div class="warnings"><strong>Review before attempting</strong><ul>${stage.warnings.map(warning => `<li>${html(warning)}</li>`).join('')}</ul></div>` : ''}${stage.notes.trim() ? `<p class="stage-notes">${html(stage.notes)}</p>` : ''}${stage.sections.map(section => `<section class="section"><h3>${html(section.title)}</h3>${section.note ? `<p class="note">${html(section.note)}</p>` : ''}${htmlRows(section)}</section>`).join('')}</article>`).join('')}
<footer><h2>Source notes</h2>${guide.sourceNotes.map(note => `<p>${html(note)}</p>`).join('')}</footer></main></body></html>`;
}
