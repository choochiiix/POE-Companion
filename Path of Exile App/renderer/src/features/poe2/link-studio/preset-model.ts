import { checkLink } from '../advisor/links.ts';
import { activeProfile } from '../advisor/profile.ts';
import { resolveGroupSupports, type GroupSupportLink } from '../phase33-group-support-resolution.ts';
import { socketRestriction } from '../../../../../calculation-engine/poe2/components/restrictions.ts';
import { supportSockets } from '../skills-model.ts';
import type { SkillGem, PoE2SkillGroup } from '../skills-types.ts';
import type { SkillGroupSave } from '../theorycrafting-skill-handoff.ts';
import type { Build } from '../platform.ts';
import type { Links } from './model.ts';

export type LinkPreset = Links & { id: string; name: string; originSkillId: string; originName: string };
export type PresetCheck = { state: 'eligible' | 'ineligible' | 'unverified'; reasons: string[] };
const key = 'poe-companion.poe2.link-presets.v1';
export const maxPresets = 60;
let memory: LinkPreset[] | undefined;
const record = (value: unknown): value is Record<string,unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && !!value.trim() && value.length <= limit;
const safeId = (value: unknown): value is string => text(value,256) && !['__proto__','constructor','prototype'].includes(value);
const integer = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
const metadataKeys = ['socket','level','quality','enabled','verified','statSetId'];

export function validatePreset(value: unknown): LinkPreset | undefined {
  if (!record(value) || !text(value.id,80) || !text(value.name,80) || !text(value.originSkillId,256) || !text(value.originName,200) ||
    !Array.isArray(value.supports) || value.supports.length > 12 || !value.supports.every(safeId) || new Set(value.supports).size !== value.supports.length) return undefined;
  const supports = value.supports as string[];
  const metadata = value.supportMetadata;
  if (metadata !== undefined && (!record(metadata) || Object.keys(metadata).some(id => !supports.includes(id)))) return undefined;
  const supportMetadata: NonNullable<Links['supportMetadata']> = {};
  for (const [id, raw] of Object.entries(metadata ?? {})) {
    if (!record(raw) || Object.keys(raw).some(key => !metadataKeys.includes(key)) ||
      (raw.socket !== undefined && !integer(raw.socket,1,5)) || (raw.level !== undefined && !integer(raw.level,1,100)) ||
      (raw.quality !== undefined && !integer(raw.quality,0,100)) || (raw.enabled !== undefined && typeof raw.enabled !== 'boolean') ||
      (raw.verified !== undefined && typeof raw.verified !== 'boolean') || (raw.statSetId !== undefined && !text(raw.statSetId,256))) return undefined;
    supportMetadata[id] = { ...(typeof raw.socket === 'number' ? {socket:raw.socket}:{}), ...(typeof raw.level === 'number'?{level:raw.level}:{}),
      ...(typeof raw.quality === 'number'?{quality:raw.quality}:{}), ...(typeof raw.enabled === 'boolean'?{enabled:raw.enabled}:{}),
      ...(typeof raw.verified === 'boolean'?{verified:raw.verified}:{}), ...(typeof raw.statSetId === 'string'?{statSetId:raw.statSetId}:{}) };
  }
  return { id: value.id, name: value.name.trim(), originSkillId: value.originSkillId, originName: value.originName, supports: [...supports], supportMetadata };
}

export function readPresets(): LinkPreset[] {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 1_000_000) return (memory=[]);
    const parsed: unknown = JSON.parse(raw);
    if (!record(parsed) || parsed.version !== 1 || !Array.isArray(parsed.presets) || parsed.presets.length > maxPresets) return (memory=[]);
    const ids = new Set<string>();
    return (memory=parsed.presets.flatMap(row => {
      const preset = validatePreset(row);
      if (!preset || ids.has(preset.id)) return [];
      ids.add(preset.id); return [preset];
    }));
  } catch { return (memory=[]); }
}

export function writePresets(rows: LinkPreset[]): { presets: LinkPreset[]; warning: string } {
  const valid = rows.map(validatePreset);
  if (valid.some(row=>!row) || rows.length > maxPresets || new Set(rows.map(row=>row.id)).size !== rows.length) return { presets: readPresets(), warning:'The preset data is invalid and was not saved.' };
  memory = valid as LinkPreset[];
  try { localStorage.setItem(key,JSON.stringify({version:1,presets:memory})); return { presets:memory,warning:'' }; }
  catch { return { presets:memory,warning:'Storage unavailable. Socket presets are retained for this session.' }; }
}

export function precisePresetCheck(links: Links, skill: SkillGem, group: Record<string,unknown> | undefined, build: Build, gems: SkillGem[], knownTypes: string[]): PresetCheck {
  const blocked: string[] = [], unknown: string[] = [];
  const finish = (): PresetCheck => ({state:blocked.length?'ineligible':unknown.length?'unverified':'eligible',reasons:[...new Set([...blocked,...unknown]) ]});
  if (!group || group.skillId !== skill.id) unknown.push('Save or select the target skill group before applying a preset.');
  if (!skill.selectable || skill.kind !== 'active' || group?.enabled === false) blocked.push('The target skill group is unavailable or disabled.');
  if (links.supports.length > 5) blocked.push('Imported links exceed the five standard sockets.');
  if (new Set(links.supports).size !== links.supports.length) blocked.push('Duplicate support identities are unresolved.');
  const metadata = links.supportMetadata ?? {};
  const explicit = links.supports.flatMap(id=>{const socket=metadata[id]?.socket;return typeof socket==='number'?[socket]:[];});
  if (new Set(explicit).size !== explicit.length || explicit.some(slot=>!integer(slot,1,5))) blocked.push('Saved explicit socket positions overlap or are invalid.');
  const catalog = gems.map(gem=>({...gem}));
  const byId = new Map(catalog.map(gem=>[gem.id,gem]));
  const active = group ? activeProfile({...skill},group as SkillGroupSave,build) : undefined;
  if (active?.blocked.length) blocked.push(...active.blocked);
  if (!active?.definition || !active.statSet) unknown.push('The target granted skill and exact source part are unresolved.');
  else if (!integer(group?.level,1,100) || !active.statSet.levels.some(row=>row.level===group?.level) || !integer(group?.quality,0,skill.maxQuality)) unknown.push('The target gem level or quality is not an exact saved source input.');
  if (active?.definition && active.statSet) {
    const restriction=socketRestriction({...active.definition,statSets:[active.statSet]});
    if (restriction==='ineligible' && links.supports.length) blocked.push('The target source part has no support sockets.');
    if (restriction==='unverified') unknown.push('Target source socket rules remain unverified.');
  }
  const enabled: GroupSupportLink[] = [];
  for (const id of links.supports) {
    const gem=byId.get(id), meta=metadata[id];
    if (!gem || gem.kind!=='support' || !gem.selectable) {unknown.push(`Support source unavailable: ${gem?.name??id}.`);continue;}
    if (meta?.enabled===false) continue;
    if (meta?.verified===false) {unknown.push(`${gem.name}: saved compatibility is unverified.`);continue;}
    const definitions=gem.skillDefinitions.filter(row=>row.supportRules);
    const grant=definitions.length===1?definitions[0]:undefined;
    const part=meta?.statSetId?grant?.statSets.find(row=>row.id===meta.statSetId):grant?.statSets.length===1?grant.statSets[0]:undefined;
    if (!part || meta?.level===undefined || meta?.quality===undefined) {unknown.push(`${gem.name}: exact level, quality or source part is missing.`);continue;}
    if (!part.levels.some(row=>row.level===meta.level) || !integer(meta.quality,0,gem.maxQuality)) {blocked.push(`${gem.name}: saved level or quality is unavailable in its source part.`);continue;}
    enabled.push({instanceId:id,gem,level:meta.level,quality:meta.quality});
  }
  if (blocked.length || unknown.length || !active?.definition || !active.statSet || !group) return finish();
  try {
    const result=resolveGroupSupports(skill,active.definition.id,enabled,[...knownTypes,'FixedSpeedProjectile']);
    if (result.state==='ineligible' || result.supersededInstanceIds.length) blocked.push('The enabled links conflict or supersede another support in this exact source grant.');
    else if (result.state!=='eligible' || result.activeInstanceIds.length!==enabled.length) unknown.push('The canonical combined type rules cannot verify all enabled links.');
    for (const link of enabled) {
      const otherIds=links.supports.filter(id=>id!==link.instanceId);
      const otherMeta=Object.fromEntries(Object.entries(metadata).filter(([id])=>id!==link.instanceId));
      const partial={...active,group:{...group,supports:otherIds,supportMetadata:otherMeta} as SkillGroupSave};
      const proposed=checkLink(partial,{...link.gem},catalog,knownTypes);
      if (proposed.state==='ineligible') blocked.push(...proposed.reasons);
      else if (proposed.state==='unverified') unknown.push(...proposed.reasons);
    }
  } catch {unknown.push('The exact linked-source check could not be completed.');}
  const result=finish();
  return result.state==='eligible'?{...result,reasons:['The target source grant, socket restrictions and enabled support combination are verified.']}:result;
}

export function sourcePresetCanReplace(current: Links, gems: SkillGem[]) {
  if (current.supports.length > 5 || new Set(current.supports).size!==current.supports.length) return false;
  const explicit=current.supports.flatMap(id=>{const socket=current.supportMetadata?.[id]?.socket;return typeof socket==='number'?[socket]:[];});
  if (new Set(explicit).size!==explicit.length || explicit.some(slot=>!integer(slot,1,5))) return false;
  return current.supports.every(id=>{const meta=current.supportMetadata?.[id];return gems.some(gem=>gem.id===id&&gem.kind==='support') && meta?.verified!==false && (meta?.enabled===false || meta?.level!==undefined && meta.quality!==undefined);}) && supportSockets(current.supports,current.supportMetadata).filter(Boolean).length===current.supports.length;
}
