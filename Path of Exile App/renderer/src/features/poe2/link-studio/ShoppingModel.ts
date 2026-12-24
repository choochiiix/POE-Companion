import { gemCard, gemParts } from '../gem-card.ts';
import type { PoE2SkillGroup, SkillGem } from '../skills-types.ts';
import { analyzeSupports } from '../theory-lab/support-analysis.ts';

export type ShoppingAssignment = {
  id: string; name: string; gem?: SkillGem; kind: 'skill' | 'support'; group: string; set: number;
  level?: number; quality?: number; active: boolean; status: string; multiplier?: number;
};
export type ShoppingGroup = {
  key: string; name: string; set: number; active: boolean; skill?: ShoppingAssignment;
  supports: ShoppingAssignment[]; cost: string; reservation: string; requirements: string; warnings: string[];
};
export type ShoppingLine = {
  key: string; assignment: ShoppingAssignment; quantity: number; activeQuantity: number; groups: string[];
};
export type ShoppingSheetData = { groups: ShoppingGroup[]; lines: ShoppingLine[]; conflicts: string[]; unresolved: string[] };

const numeric = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
const resources = (values?: Record<string, number>) => Object.entries(values ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => `${value} ${name}`).join(' · ') || 'Unspecified';

function selectedParts(gem: SkillGem, group: Record<string, unknown>) {
  const parts = gemParts(gem);
  const definition = typeof group.skillDefinitionId === 'string' ? gem.skillDefinitions.find(row => row.id === group.skillDefinitionId)
    : gem.skillDefinitions.find(row => row.primary) ?? gem.skillDefinitions[0];
  if (!definition) return [];
  const requested = typeof group.statSetId === 'string';
  const indexed = numeric(group.skillPart) !== undefined;
  const chosen = requested ? definition.statSets.find(row => row.id === group.statSetId)
    : indexed ? definition.statSets[Number(group.skillPart) - 1] : undefined;
  if ((requested || indexed) && (!chosen || requested && indexed && definition.statSets[Number(group.skillPart) - 1] !== chosen)) return [];
  return parts.filter(row => row.skill.id === definition.id && (!chosen || row.set.id === chosen.id));
}

function commonValue(values: string[]) {
  return values.length && values.every(value => value === values[0]) ? values[0] : 'Unspecified';
}
export function createShoppingSheet(saved: unknown, gems: SkillGem[], skillTypes: string[]): ShoppingSheetData {
  const byId = new Map(gems.map(gem => [gem.id, gem]));
  const lines = new Map<string, ShoppingLine>();
  const groups: ShoppingGroup[] = [];
  const conflicts: string[] = [];
  const unresolved: string[] = [];
  const allAddedTypes = [...new Set([...skillTypes, ...gems.flatMap(gem => gem.skillDefinitions.flatMap(row => row.supportRules?.addedTypes ?? []))])];
  const add = (assignment: ShoppingAssignment) => {
    const key = JSON.stringify([assignment.id, assignment.kind, assignment.level ?? null, assignment.quality ?? null]);
    const existing = lines.get(key);
    const group = `Set ${assignment.set} · ${assignment.group}`;
    if (existing) {
      existing.quantity += 1;
      existing.activeQuantity += Number(assignment.active);
      if (!existing.groups.includes(group)) existing.groups.push(group);
    } else lines.set(key, { key, assignment, quantity: 1, activeQuantity: Number(assignment.active), groups: [group] });
  };
  if (!Array.isArray(saved)) return { groups, lines: [], conflicts, unresolved };
  for (const [index, raw] of saved.entries()) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const group = raw as Record<string, unknown>;
    const skillId = typeof group.skillId === 'string' ? group.skillId : '';
    const gem = byId.get(skillId);
    const name = String(group.name ?? gem?.name ?? (skillId || 'Unknown skill'));
    const set = group.weaponSet === 2 || group.weaponSet === 3 ? group.weaponSet : 1;
    const active = group.enabled !== false;
    const key = `${String(group.groupId ?? name)}:${index}`;
    const level = numeric(group.level);
    const quality = numeric(group.quality);
    const warnings: string[] = [];
    const skill: ShoppingAssignment = { id: skillId || `unknown-${index}`, name: gem?.name ?? (skillId || 'Unknown skill'), gem, kind: 'skill', group: name, set, level, quality, active, status: !gem ? 'Missing source record' : !active ? 'Inactive group' : 'Saved' };
    add(skill);
    if (!gem || gem.kind !== 'active') warnings.push('The saved skill source record is missing or unavailable.');
    if (level === undefined) warnings.push('Skill level unspecified.');
    if (quality === undefined) warnings.push('Skill quality unspecified.');
    const parts = gem ? selectedParts(gem, group) : [];
    const levelRows = parts.map(part => ({ part, row: part.set.levels.find(row => row.level === level) }));
    const available = levelRows.length > 0 && levelRows.every(entry => entry.row);
    const cost = available ? commonValue(levelRows.map(entry => resources(entry.row?.costs))) : 'Unspecified';
    const reservation = available ? commonValue(levelRows.map(entry => resources(entry.row?.reservations))) : 'Unspecified';
    const requirements = available && gem ? commonValue(levelRows.map(({ part, row }) => {
      const card = gemCard(gem, row!.level, quality ?? 0, part);
      return card.facts.find(([label]) => label === 'Requires')?.[1] ?? (row!.requiredLevel === 0 ? 'Character level 0 in source' : 'Unspecified');
    })) : 'Unspecified';
    if (gem && !available) warnings.push('An exact source level and skill part are needed for costs and requirements.');
    else if (parts.length > 1) warnings.push('Values are shown only when all displayed source parts agree.');    const ids = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : [];
    if (ids.length > 5) warnings.push(`${ids.length - 5} additional imported support links exceed the standard rack.`);
    if (new Set(ids).size < ids.length) warnings.push('Repeated support references in this group need review.');
    const metadata = group.supportMetadata && typeof group.supportMetadata === 'object' && !Array.isArray(group.supportMetadata)
      ? group.supportMetadata as PoE2SkillGroup['supportMetadata'] : undefined;
    const linkedGems = [...new Set(ids)].flatMap(id => {
      const support = byId.get(id);
      return support?.kind === 'support' ? [{ ...support }] : [];
    });
    const context: Partial<PoE2SkillGroup> = {
      supportMetadata: metadata,
      skillDefinitionId: typeof group.skillDefinitionId === 'string' ? group.skillDefinitionId : undefined,
      statSetId: typeof group.statSetId === 'string' ? group.statSetId : undefined,
      skillPart: numeric(group.skillPart), enabled: active,
    };
    const analysis = gem?.kind === 'active' ? analyzeSupports({ ...gem }, linkedGems, allAddedTypes, ids, context) : [];
    const blocked = analysis.filter(row => row.linked && !row.disabled && row.state === 'ineligible');
    if (active && blocked.length) conflicts.push(`Set ${set} · ${name} — ${[...new Set(blocked.flatMap(row => row.reasons))].join(' ')}`);
    const supports = ids.map(id => {
      const support = byId.get(id);
      const settings = metadata?.[id];
      const supportActive = active && settings?.enabled !== false;
      const result = analysis.find(row => row.support.id === id);
      const multiplier = support?.skillDefinitions.find(row => row.supportRules)?.supportRules?.costMultiplier;
      let status = !support || support.kind !== 'support' ? 'Missing source record' : !supportActive ? 'Inactive link' : result?.state === 'ineligible' ? 'Link combination conflict' : result?.state === 'eligible' ? 'Source types compatible' : 'Compatibility unverified';
      if (settings?.verified === false && supportActive) status = 'Imported compatibility unverified';
      const assignment: ShoppingAssignment = { id, name: support?.name ?? id, gem: support, kind: 'support', group: name, set, level: numeric(settings?.level), quality: numeric(settings?.quality), active: supportActive, status, multiplier };
      add(assignment);
      const label = `Set ${set} · ${name} · ${assignment.name}`;
      if (supportActive && result?.state !== 'eligible' && result?.state !== 'ineligible') unresolved.push(`${label} — ${result?.reasons.join(' ') || status}`);
      return assignment;
    });
    groups.push({ key, name, set, active, skill, supports, cost, reservation, requirements, warnings });
  }
  return { groups, lines: [...lines.values()].sort((a,b) => a.assignment.kind.localeCompare(b.assignment.kind) || a.assignment.name.localeCompare(b.assignment.name) || (a.assignment.level ?? 0) - (b.assignment.level ?? 0)), conflicts: [...new Set(conflicts)], unresolved: [...new Set(unresolved)] };
}

export function shoppingChecklist(lines: ShoppingLine[], checked: Set<string>, groups: ShoppingGroup[]) {
  const itemLines = lines.map(({ key, assignment, quantity, activeQuantity }) => `${checked.has(key) ? '[x]' : '[ ]'} ${quantity} × ${assignment.name} (level ${assignment.level ?? '?'}, quality ${assignment.quality === undefined ? '?' : assignment.quality + '%'}) · ${activeQuantity} active assignment(s)`);
  const groupLines = groups.flatMap(group => [
    `Set ${group.set} · ${group.name}${group.active ? '' : ' · inactive'}`,
    `Source base cost ${group.cost} | reservation ${group.reservation} | requirements ${group.requirements}`,
    ...group.supports.map(support => `  ${support.name} · ${support.status}${support.multiplier === undefined ? '' : ` · source cost ${support.multiplier}%`}`),
  ]);
  return ['PoE2 gem shopping sheet', 'Quantities count saved assignments, including reused support identities across groups.', ...itemLines, '', 'Skill groups', ...groupLines].join('\n');
}
