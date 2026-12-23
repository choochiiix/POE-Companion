import { gemCard } from '../gem-card.ts';
import { resolveSkillGroupDefinition } from '../selected-skill-group.ts';
import { supportSockets } from '../skills-model.ts';
import type { Build } from '../platform.ts';
import type { PoE2SkillGroup, SkillDefinition, SkillGem } from '../skills-types.ts';

type Raw = Record<string, unknown>;
const record = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);
const whole = (value: unknown, min: number): number | undefined => typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : undefined;

export type GuideGem = { id: string; gem?: SkillGem; name: string; level?: number; quality?: number; disabled: boolean; unresolved: boolean; multiplier?: number; effect?: string };
export type GuideSkillGroup = {
  id: string; name: string; set: number; selected: boolean; enabled: boolean; main: GuideGem;
  sockets: Array<GuideGem | undefined>; imported: GuideGem[]; linksKnown: boolean;
  part?: string; facts: [string,string][]; warnings: string[];
};

function selectedPart(gem: SkillGem, group: Raw) {
  const { definition: raw } = resolveSkillGroupDefinition(group, { gems: [gem] });
  const definition = raw as unknown as SkillDefinition | undefined;
  if (!definition) return undefined;
  const named = typeof group.statSetId === 'string' ? definition.statSets.find(set => set.id === group.statSetId) : undefined;
  const indexed = typeof group.skillPart === 'number' && Number.isInteger(group.skillPart) && group.skillPart > 0 ? definition.statSets[group.skillPart - 1] : undefined;
  if (group.statSetId !== undefined && !named || group.skillPart !== undefined && !indexed || named && indexed && named !== indexed) return undefined;
  const set = named ?? indexed ?? (definition.statSets.length === 1 ? definition.statSets[0] : undefined);
  return set ? { skill: definition, set, name: set.label?.split(' · ').at(-1) || definition.displayName || definition.id } : undefined;
}

function supportEntry(id: string, gem: SkillGem | undefined, settings: NonNullable<PoE2SkillGroup['supportMetadata']>[string] | undefined, groupEnabled: boolean): GuideGem {
  const level = whole(settings?.level, 1);
  const quality = whole(settings?.quality, 0);
  const definitions = gem?.skillDefinitions.filter(row => row.supportRules) ?? [];
  const definition = definitions.length === 1 ? definitions[0] : undefined;
  const set = definition && settings?.statSetId ? definition.statSets.find(row => row.id === settings.statSetId)
    : definition?.statSets.length === 1 ? definition.statSets[0] : undefined;
  const row = set?.levels.find(row => row.level === level);
  const effect = row && set ? [...row.statLines, ...set.staticLines ?? []].find(line => line.text)?.text : undefined;
  return { id, gem, name: gem?.name ?? id, level, quality, disabled: !groupEnabled || settings?.enabled === false,
    unresolved: !gem || gem.kind !== 'support' || !row || quality === undefined || quality > gem.maxQuality || settings?.verified === false,
    multiplier: definition?.supportRules?.costMultiplier, effect };
}

/** Resolve only saved group identities, exact source level rows and planner socket placement. */
export function guideGemGroups(build: Build, gems: SkillGem[]): GuideSkillGroup[] {
  const byId = new Map(gems.map(gem => [gem.id, gem]));
  if (!Array.isArray(build.poe2Skills)) return [];
  return build.poe2Skills.flatMap((raw, index) => {
    if (!record(raw)) return [];
    const skillId = typeof raw.skillId === 'string' ? raw.skillId : '';
    const gem = byId.get(skillId);
    const level = whole(raw.level, 1);
    const quality = whole(raw.quality, 0);
    const enabled = raw.enabled !== false;
    const part = gem && selectedPart(gem, raw);
    const sourceRow = part?.set.levels.find(row => row.level === level);
    const card = gem && part && sourceRow ? gemCard(gem, sourceRow.level, quality ?? 0, part) : undefined;
    const facts = (card?.facts ?? []).filter(([key]) => ['Cost','Reservation','Requires','Weapon'].includes(key));
    if (sourceRow?.requiredLevel === 0 && !facts.some(([key]) => key === 'Requires')) facts.unshift(['Requires', 'No level requirement in source']);
    const warnings: string[] = [];
    if (!gem || gem.kind !== 'active') warnings.push('The saved active skill source is unavailable.');
    else if (!sourceRow) warnings.push('Exact source part or level is unresolved.');
    if (quality === undefined) warnings.push('Saved quality unspecified.');
    const linksKnown = Array.isArray(raw.supports) && raw.supports.every(id => typeof id === 'string');
    const ids = Array.isArray(raw.supports) ? raw.supports.filter((id): id is string => typeof id === 'string') : [];
    const metadata = record(raw.supportMetadata) ? raw.supportMetadata as PoE2SkillGroup['supportMetadata'] : undefined;
    const explicit = ids.flatMap(id => { const socket = metadata?.[id]?.socket; return typeof socket === 'number' ? [socket] : []; });
    if (new Set(explicit).size !== explicit.length || explicit.some(slot => !Number.isInteger(slot) || slot < 1 || slot > 5)) warnings.push('Saved socket positions overlap or are invalid. Slots follow the planner display order.');
    if (!linksKnown) warnings.push('Saved support link membership is unspecified.');
    if (ids.length > 5) warnings.push('Additional imported links exceed the five standard sockets.');
    const entry = (id: string) => supportEntry(id, byId.get(id), metadata?.[id], enabled);
    return [{ id: `${String(raw.groupId ?? skillId)}:${index}`, name: String(raw.name ?? gem?.name ?? (skillId || 'Unknown skill')),
      set: raw.weaponSet === 2 || raw.weaponSet === 3 ? raw.weaponSet : 1, selected: raw.selected === true, enabled,
      main: { id: skillId, gem, name: gem?.name ?? (skillId || 'Unknown skill'), level, quality, disabled: !enabled, unresolved: !gem || gem.kind !== 'active' || !sourceRow || quality === undefined || quality > gem.maxQuality },
      sockets: supportSockets(ids, metadata).map(id => id ? entry(id) : undefined), imported: ids.slice(5).map(entry), linksKnown, part: part?.name, facts, warnings }];
  });
}
