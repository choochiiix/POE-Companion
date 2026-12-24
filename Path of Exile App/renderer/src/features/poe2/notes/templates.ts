import { EQUIPMENT_SLOTS, getEquippedItem, isRecord } from '../character-model.ts';
import { mechanics } from '../mechanics-model.ts';
import { resolveSelectedSkillGroup, skillGroupApplies, skillGroupWeaponSet } from '../selected-skill-group.ts';
import type { Build } from '../platform.ts';
import type { Sources } from '../canvas/types.ts';
import { addReference } from './indexing.ts';
import { maxTitle, type LinkChoice, type Note, type NoteLink } from './types.ts';

export type TemplateId = 'journal' | 'milestone' | 'experiment' | 'map' | 'boss' | 'craft';
export type TemplateEntry = { id: string; name: string; build: Build };
export type TemplateDraft = { title: string; body: string; links: NoteLink[]; buildId: string };
export const noteTemplates: readonly { id: TemplateId; name: string; description: string; tags: string[] }[] = [
  { id:'journal', name:'Build journal', description:'A captured loadout, decisions and next changes.', tags:['build-journal','progression'] },
  { id:'milestone', name:'Level milestone', description:'Plan the next level, gear, gems and passive goals.', tags:['leveling','milestone'] },
  { id:'experiment', name:'Before & after experiment', description:'Compare variants with clear hypotheses and evidence.', tags:['experiment','theorycrafting'] },
  { id:'map', name:'Map log', description:'Record the run, hazards, costs and outcome.', tags:['mapping','play-log'] },
  { id:'boss', name:'Boss rehearsal', description:'Track mechanics, phases and test adjustments.', tags:['boss','encounter'] },
  { id:'craft', name:'Crafting shopping brief', description:'Capture bases, upgrade goals, budget and stop conditions.', tags:['crafting','shopping-list'] },
];

const clean = (value: unknown) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').replace(/[\ud800-\udfff]/gu,'').replace(/\s+/g,' ').trim() : '';
const limit = (value: string, max = maxTitle) => value.length > max ? value.slice(0,max - 1).replace(/[\ud800-\udbff]$/,'') + '…' : value;
const md = (value: unknown, fallback = 'Unknown') => (clean(value) || fallback).replace(/[\\`*_#[\]~|]/g,'\\$&');
const activeSet = (build: Build) => build.weaponSet === 2 || build.weaponSet === 3 ? build.weaponSet : 1;
const levelOf = (build: Build) => typeof build.level === 'number' && Number.isInteger(build.level) && build.level >= 1 && build.level <= 100 ? String(build.level) : 'unknown';

function referenceContext(entry: TemplateEntry, data: Sources) {
  let sourceNote: Note = { id:'template-preview', title:'Template preview', body:'', links:[], created:0, updated:0, starred:false };
  const ref = (choice: LinkChoice) => {
    const title = limit(clean(choice.title) || choice.kind);
    const result = addReference({ ...sourceNote, body:'' }, { ...choice, title }, 0, 0).note;
    sourceNote = { ...result, body:'' };
    return result.body.trimEnd();
  };
  const gems = new Map((data.skills?.gems ?? []).map(gem => [gem.id,gem]));
  const uniques = new Map((data.catalog?.uniques ?? []).map(item => [item.id,item]));
  const bases = new Map((data.catalog?.bases ?? []).map(item => [item.id,item]));
  const rawNodes = data.tree?.nodes;
  const passives = Array.isArray(rawNodes) ? new Map(rawNodes.map(node => [node.id,node])) : new Map(Object.entries(rawNodes ?? {}).map(([id,node]) => [id,{ ...node,id }]));
  const buildLink = (source: TemplateEntry) => ref({ kind:'build', sourceId:source.id, title:source.name });
  const identity = (build: Build) => `${md(build.className)}${clean(build.ascendancy) && build.ascendancy !== 'None' ? ` · ${md(build.ascendancy)}` : ''} · Level ${levelOf(build)} · Weapon set ${activeSet(build)}`;
  const skillRows = (build: Build, maximum = 3) => {
    const groups = Array.isArray(build.poe2Skills) ? build.poe2Skills.filter(isRecord) : [];
    const primary = resolveSelectedSkillGroup(groups, activeSet(build));
    const selected = groups.filter(group => group.enabled !== false && skillGroupApplies(group,activeSet(build),data.skills)).sort((a,b) => Number(b === primary) - Number(a === primary) || Number(b.selected === true) - Number(a.selected === true));
    return selected.slice(0,maximum).map(group => {
      const skill = gems.get(String(group.skillId));
      const main = skill?.kind === 'active' ? ref({kind:'skill',sourceId:skill.id,title:skill.name}) : `${md(group.name ?? group.skillId)} (local gem reference unavailable)`;
      const metadata = isRecord(group.supportMetadata) ? group.supportMetadata : {};
      const supports = (Array.isArray(group.supports) ? group.supports : []).slice(0,8).map(id => {
        const gem = gems.get(String(id));
        const value = gem?.kind === 'support' ? ref({kind:'support',sourceId:gem.id,title:gem.name}) : `${md(id)} (reference unavailable)`;
        const info = isRecord(metadata[String(id)]) ? metadata[String(id)] as Record<string,unknown> : {};
        return `${value}${info.enabled === false ? ' (disabled)' : ''}`;
      });
      return `- ${group === primary ? '**Selected:** ' : ''}${main} · Gem Lv ${String(group.level ?? 'unknown')} · Set ${skillGroupWeaponSet(group)}${supports.length ? `\n  - Supports: ${supports.join(', ')}` : ''}`;
    });
  };
  const gearRows = (build: Build, maximum = 10) => EQUIPMENT_SLOTS.flatMap(slot => {
    const item = getEquippedItem(build,slot.key,activeSet(build));
    if (!item) return [];
    const unique = [item.itemId,item.id].flatMap(id=>typeof id === 'string' ? uniques.get(id) ?? [] : []).at(0);
    const base = [item.baseId,item.itemId,item.id].flatMap(id=>typeof id === 'string' ? bases.get(id) ?? [] : []).at(0);
    const record = unique ?? base;
    const link = record ? ref({kind:unique ? 'unique' : 'base',sourceId:record.id,title:record.name}) : `${md(item.name ?? item.baseType)} (local item reference unavailable)`;
    const capturedName = clean(item.name);
    return [`- ${slot.label}: ${link}${record && capturedName && capturedName !== record.name ? ` · equipped ${md(capturedName)}` : ''}${!unique && base && item.rarity === 'Unique' ? ' · unique unresolved, base only' : ''}`];
  }).slice(0,maximum);
  const passiveRows = (build:Build, maximum = 6) => {
    const tree = isRecord(build.tree) ? build.tree : {};
    const ids = Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds : [];
    const sets = isRecord(tree.nodeWeaponSets) ? tree.nodeWeaponSets : {};
    return ids.flatMap(id => {
      if (typeof id !== 'string' || Array.isArray(sets[id]) && (sets[id] as unknown[]).length && !(sets[id] as unknown[]).includes(activeSet(build))) return [];
      const node = passives.get(id);
      if (!node || !(node.type === 'notable' || node.type === 'keystone' || node.isNotable === true || node.isKeystone === true || node.ascendancy || node.ascendancyName)) return [];
      return [{ node, priority: node.type === 'keystone' || node.isKeystone === true ? 0 : 1 }];
    }).sort((a,b)=>a.priority-b.priority).slice(0,maximum).map(({ node }) => `- ${ref({kind:'passive',sourceId:node.id,title:node.name || 'Passive ' + node.id})}${node.type === 'keystone' || node.isKeystone === true ? ' · Keystone' : ''}`);
  };
  const mechanic = isRecord(entry.build.poe2MechanicDraft) ? mechanics.find(row => row.id === (entry.build.poe2MechanicDraft as Record<string,unknown>).id) : undefined;
  const mechanicLine = () => mechanic ? `- Mechanic draft: ${ref({kind:'mechanic',sourceId:mechanic.id,title:mechanic.name})} · review conditions` : '';
  return { ref, buildLink, identity, skillRows, gearRows, passiveRows, mechanicLine, links: () => sourceNote.links };
}

export function makeTemplate(id: TemplateId, entry: TemplateEntry, data: Sources, target?: TemplateEntry): TemplateDraft {
  const template = noteTemplates.find(row => row.id === id)!;
  const context = referenceContext(entry,data);
  const build = entry.build;
  const title = limit(`${template.name} · ${clean(entry.name) || 'Current build'}${id === 'milestone' && target ? ` → Lv ${levelOf(target.build)}` : ''}`);
  const lines: string[] = [`# ${template.name}`, '', template.tags.map(tag=>`#${tag}`).join(' '), '', `**Build:** ${context.buildLink(entry)}`, `**Captured:** ${context.identity(build)}`];
  if (target && (id === 'milestone' || id === 'experiment' || id === 'craft')) lines.push(`**Target:** ${context.buildLink(target)} · ${context.identity(target.build)}`);
  const section = (name:string, contents:string[]) => lines.push('',`## ${name}`,'',...contents.filter(Boolean));
  const skills = () => context.skillRows(build);
  const gear = () => context.gearRows(build);
  const passives = () => context.passiveRows(build);
  const withFallback = (rows:string[], fallback:string) => rows.length ? rows : [fallback];
  switch (id) {
    case 'journal':
      section('Current skills',withFallback(skills(),'No active gem groups captured.'));
      section('Equipment',withFallback(gear(),'No equipped items captured.'));
      section('Notable passives',[...withFallback(passives(),'No pinned notable or keystone references resolved.'),context.mechanicLine()]);
      section('Decisions',['- What changed since last session:','- What worked:','- What felt weak or unresolved:']);
      section('Next session',['- [x] Link current saved build.','- [ ] Verify requirements and reserved resources.','- [ ] Test the intended skill or setup.','- [ ] Record the next upgrade decision.']);
      break;
    case 'milestone':
      section('Milestone target',[`- Target level: ${target ? levelOf(target.build) : 'choose next milestone'}`,'- Campaign act / objective:','- What needs to be ready at this stage:']);
      section('Current skill setup',withFallback(skills(),'No active gem groups captured.'));
      section('Current gear',withFallback(gear(),'No equipment captured.'));
      if (target) { section('Target gems and gear',[...withFallback(context.skillRows(target.build),'No target gem groups captured.'),...withFallback(context.gearRows(target.build),'No target equipment captured.')]); }
      section('Passive plan',withFallback(passives(),'No pinned notable or keystone references resolved.'));
      section('Leveling checklist',['- [x] Capture starting build link.','- [ ] Check the level and attribute requirements.','- [ ] Record passive destinations and available points.','- [ ] Confirm campaign rewards and quest choices.','- [ ] Capture the new milestone once reached.']);
      break;
    case 'experiment':
      section('Hypothesis',['- Change being tested:','- Expected outcome:','- What would disprove it:']);
      section('Before · active setup',[...withFallback(skills(),'No active gem groups captured.'),...withFallback(context.gearRows(build,5),'No equipment captured.')]);
      section('After · target setup',target ? [...withFallback(context.skillRows(target.build),'No target gems captured.'),...withFallback(context.gearRows(target.build,5),'No target equipment captured.')] : ['Choose a variant or checkpoint to compare.']);
      section('Controlled comparison',['- Encounter / target configuration:','- Skill part and weapon set:','- Conditions and resources:','- Before result:','- After result:','- Unresolved effects:']);
      section('Evidence checklist',['- [x] Link the baseline snapshot.',...(target ? ['- [x] Link the chosen target snapshot.'] : ['- [ ] Capture a comparison variant.']),'- [ ] Hold relevant encounter inputs constant.','- [ ] Review comparison eligibility and diagnostics.','- [ ] Record observed outcome before deciding.']);
      break;
    case 'map':
      section('Run details',['- Map / tier:','- Modifiers and hazards:','- Start / finish / deaths:','- Outcome:']);
      section('Skills and equipment',[...withFallback(skills(),'No active gem groups captured.'),...context.gearRows(build,4)]);
      section('Loot and cost',['- Map preparation cost:','- Drops worth recording:','- Currency and materials recovered:','- Total return:']);
      section('After the run',['- [x] Link build used for this log.','- [ ] Record completion or exit reason.','- [ ] Capture actual loot and preparation cost.','- [ ] Note the limiting mechanic or next test.']);
      break;
    case 'boss':
      section('Encounter',['- Boss / difficulty:','- Attempt conditions:','- Phase or pattern to practice:']);
      section('Captured build',[...withFallback(skills(),'No active gem groups captured.'),...context.gearRows(build,4),context.mechanicLine()]);
      section('Rehearsal plan',['- Timing cue / telegraph:','- Defensive response:','- Damage window:','- Recovery or resource issue:']);
      section('Attempt checklist',['- [x] Link the captured build.','- [ ] Record actual phase outcomes.','- [ ] Confirm which conditions were active.','- [ ] Rehearse response to the observed pattern.','- [ ] Record one adjustment for the next attempt.']);
      break;
    case 'craft':
      section('Current equipment references',withFallback(gear(),'No equipped items captured. Link the item or desired base.'));
      if (target) section('Target equipment references',withFallback(context.gearRows(target.build),'No target equipment captured.'));
      section('Upgrade brief',['- Slot and base:','- Required item level:','- Desired modifiers:','- Acceptable substitutions:','- Budget and currency plan:','- Stop condition:']);
      section('Shopping checklist',['- [x] Link the build being upgraded.','- [ ] Confirm the desired base and requirements.','- [ ] Check available affix families and actual crafting rules.','- [ ] Record current market prices or quotes.','- [ ] Decide which material or item to obtain next.']);
      break;
  }
  return { title, body:lines.join('\n'), links:context.links(), buildId:entry.id };
}
