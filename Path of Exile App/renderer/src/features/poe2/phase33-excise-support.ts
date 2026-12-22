import type { Poe2Modifier } from '../../../../calculation-engine/poe2/model.ts';
import { supportCompatibility } from './skills-model.ts';
import type { SkillGem } from './skills-types.ts';

type Line = { text?: unknown; sourceIds?: unknown; valuesById?: unknown };

/** Excise adds a cooldown to an otherwise compatible hit skill. Resolve only
 * a single enabled support link; the caller must separately account for the
 * cooldown in rate/DPS calculations.
 */
export function resolveExciseLink(
  active: SkillGem, support: SkillGem, definitionId: string, knownTypes: string[],
): { effectiveTypes: string[]; cooldownMs: number } | undefined {
  const grant = active.skillDefinitions.find(definition => definition.id === definitionId);
  const definitions = support.skillDefinitions.filter(definition => definition.supportRules);
  const definition = definitions[0];
  const rules = definition?.supportRules;
  if (!grant || definitions.length !== 1 || !definition || !rules ||
      definition.id !== 'SupportExcisePlayer' ||
      JSON.stringify(rules.addedTypes) !== JSON.stringify(['SupportedByExcise', 'Cooldown']) ||
      grant.types.includes('Cooldown') || grant.types.includes('SupportedByExcise')) return undefined;
  const normalized = { ...support, skillDefinitions: support.skillDefinitions.map(row =>
    row === definition ? { ...row, supportRules: { ...rules, addedTypes: null } } : row) };
  const compatibility = supportCompatibility(active, normalized,
    [...new Set([...knownTypes, 'SupportedByExcise', 'Cooldown'])], definitionId);
  const lines = definition.statSets[0]?.staticLines ?? [];
  const cooldown = lines.map(line => resolveExciseLine(line, 'excise')).find(effect => effect?.kind === 'cooldown');
  const critical = lines.some(line => resolveExciseLine(line, 'excise')?.kind === 'modifier');
  if (compatibility.state !== 'eligible' || !cooldown || cooldown.kind !== 'cooldown' || !critical) return undefined;
  return { effectiveTypes: [...new Set([...grant.types, 'SupportedByExcise', 'Cooldown'])], cooldownMs: cooldown.value };
}

export function resolveExciseLine(line: Line, id: string):
  | { kind: 'modifier'; modifiers: Poe2Modifier[] }
  | { kind: 'cooldown'; value: number }
  | undefined {
  if (!Array.isArray(line.sourceIds) || line.sourceIds.length !== 1 ||
      typeof line.sourceIds[0] !== 'string' || typeof line.text !== 'string' ||
      !line.valuesById || typeof line.valuesById !== 'object') return undefined;
  const source = line.sourceIds[0];
  const value = (line.valuesById as Record<string, unknown>)[source];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) return undefined;
  if (source === 'support_crit_cooldown_crit_chance_+%_final' &&
      line.text === `Supported Skills have ${value}% more chance to Critically Hit`) {
    return { kind: 'modifier', modifiers: [{ id, stat: 'critChance', kind: 'MORE', value }] };
  }
  if (source === 'support_hourglass_display_cooldown_time_ms' &&
      line.text === `Supported Skills have a Cooldown of ${value / 1000} seconds`) {
    return { kind: 'cooldown', value };
  }
  return undefined;
}
