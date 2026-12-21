import type { Poe2CalculationInput } from '../../../../calculation-engine/poe2/model.ts';
import type { Poe2UpfrontManaCostInput } from '../../../../calculation-engine/poe2/upfront-mana-cost.ts';
import { resolveGroupSupports, type GroupSupportLink } from './phase33-group-support-resolution.ts';
import { verifyExternalManaCostEffects } from './external-mana-cost.ts';
import { resolveSelectedUpfrontManaCost, type ManaCostSupportSelection } from './selected-mana-cost.ts';
import type { SkillGem } from './skills-types.ts';
import { normalizeSupportCombatContext, type Phase33EvaluationContext } from './support-combat-context.ts';

type Row = Record<string, unknown>;
const row = (v: unknown): Row | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Row : undefined;
const rows = (v: unknown): Row[] => Array.isArray(v) ? v.map(row).filter((r): r is Row => !!r) : [];
const byId = (values: Row[], id: unknown): Row | undefined => {
  const matches = values.filter(v => v.id === id);
  return typeof id === 'string' && matches.length === 1 ? matches[0] : undefined;
};

/** Assemble only the selected, source-resolved flat upfront Mana cost. */
export function buildSelectedManaCost(
  build: unknown, data: unknown, input: Poe2CalculationInput, context?: Phase33EvaluationContext,
): Poe2UpfrontManaCostInput | undefined {
  const b = row(build), catalog = row(data), profile = input.skill?.mechanicProfile;
  if (!b || !catalog || !input.skill || !profile ||
      !verifyExternalManaCostEffects(build, input, catalog.items)) return undefined;
  const unresolvedLevel = input.sources.some(source => source.kind === 'skill' &&
    source.id === 'skill:' + input.skill!.id &&
    source.unsupported?.some(effect => /skill level|gem level|quality effects/i.test(effect)));
  if (unresolvedLevel) return undefined;
  const groups = rows(b.poe2Skills).filter(g => g.selected === true &&
    (g.weaponSet === undefined || g.weaponSet === (input.weaponSet ?? 1)));
  if (groups.length !== 1 || groups[0]!.enabled === false) return undefined;
  const group = groups[0]!;
  if (group.skillId !== input.skill.id) return undefined;
  const skillData = row(catalog.skills);
  const gems = rows(skillData?.gems);
  const gem = byId(gems, group.skillId);
  if (!gem || gem.kind !== 'active') return undefined;
  const definition = byId(rows(gem.skillDefinitions), profile.definitionId);
  if (!definition || (group.skillDefinitionId !== undefined && group.skillDefinitionId !== definition.id))
    return undefined;
  const statSet = byId(rows(definition.statSets), profile.statSetId);
  if (!statSet || (group.statSetId !== undefined && group.statSetId !== statSet.id)) return undefined;
  if (!Array.isArray(group.supports) || group.supports.some(id => typeof id !== 'string') ||
      new Set(group.supports).size !== group.supports.length) return undefined;
  const metadata = row(group.supportMetadata);
  const supports: ManaCostSupportSelection[] = [];
  const links: GroupSupportLink[] = [];
  const selections = new Map<string, ManaCostSupportSelection>();
  const activeTypes = Array.isArray(definition.types) ? definition.types : [];
  for (const id of group.supports as string[]) {
    const meta = row(metadata?.[id]);
    if (!meta) return undefined;
    if (meta.enabled === false) continue;
    if (meta.verified === false || !Number.isSafeInteger(meta.level) || Number(meta.level) < 1 ||
        !Number.isSafeInteger(meta.quality) || Number(meta.quality) < 0) return undefined;
    const support = byId(gems, id);
    if (!support || support.kind !== 'support') return undefined;
    const defs = rows(support.skillDefinitions).filter(d => !!row(d.supportRules));
    if (defs.length !== 1) return undefined;
    const definition = defs[0]!;
    const sets = rows(definition.statSets);
    const set = meta.statSetId !== undefined ? byId(sets, meta.statSetId) : sets.length === 1 ? sets[0] : undefined;
    const rules = row(definition.supportRules);
    if (!set || typeof rules?.costMultiplier !== 'number' ||
        Number(meta.quality) > Number(support.maxQuality) ||
        !Array.isArray(set.levels) || set.levels.filter(level => row(level)?.level === meta.level).length !== 1)
      return undefined;
    const additions = rules.addedTypes;
    if (Array.isArray(additions) && additions.some(type => typeof type !== 'string' ||
        (!activeTypes.includes(type) && !type.startsWith('SupportedBy')))) return undefined;
    selections.set(id, { statSet: set as unknown as ManaCostSupportSelection['statSet'],
      level: Number(meta.level), costMultiplier: rules.costMultiplier });
    links.push({ instanceId: id, gem: support as unknown as SkillGem,
      level: Number(meta.level), quality: Number(meta.quality) });
  }
  const knownTypes = Array.isArray(skillData?.skillTypes)
    ? skillData.skillTypes.filter((t): t is string => typeof t === 'string') : [];
  const resolution = resolveGroupSupports(gem as unknown as SkillGem, profile.definitionId, links, knownTypes);
  if (resolution.state !== 'eligible') return undefined;
  for (const link of links) {
    const incompatible = byId(gems, link.instanceId)?.incompatibleSupportIds;
    if (Array.isArray(incompatible) && incompatible.some(other => links.some(link => link.instanceId === other))) return undefined;
  }
  for (const id of resolution.activeInstanceIds) {
    const selection = selections.get(id);
    if (!selection) return undefined;
    supports.push(selection);
  }
  const combat = normalizeSupportCombatContext(context?.supportCombat);
  return resolveSelectedUpfrontManaCost({
    definition: definition as unknown as Parameters<typeof resolveSelectedUpfrontManaCost>[0]['definition'],
    statSet: statSet as unknown as ManaCostSupportSelection['statSet'], level: profile.level,
  }, supports, { externalCostEffectsVerified: true,
    ...(combat.empowered !== undefined ? { usedWhileEmpowered: combat.empowered } : {}),
    ...(combat.usedManaFlaskInPast8Seconds !== undefined ? { usedManaFlaskInPast8Seconds: combat.usedManaFlaskInPast8Seconds } : {}) });
}

