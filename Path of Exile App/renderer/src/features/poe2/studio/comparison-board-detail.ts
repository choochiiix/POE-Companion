import { isRecord } from '../character-model.ts';
import type { evaluateBuild } from '../evaluation.ts';

const record = (value: unknown): Record<string, unknown> => isRecord(value) ? value : {};
const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : isRecord(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const fingerprint = (value: unknown) => JSON.stringify(canonical(value));
export const describeValue = (value: unknown): string => value === undefined || value === null ? 'Unavailable' :
  typeof value === 'string' ? value : JSON.stringify(value) ?? 'Unavailable';

export type FieldChange = { label: string; before: unknown; after: unknown };
function fieldChanges(before: Record<string, unknown>, after: Record<string, unknown>, fields: readonly string[], onlyChanged: boolean): FieldChange[] {
  return fields.map(label => ({ label, before: before[label], after: after[label] }))
    .filter(change => (!onlyChanged || fingerprint(change.before) !== fingerprint(change.after)) &&
      (change.before !== undefined || change.after !== undefined));
}

type Affix = { field: string; text: string; source: unknown };
function affixes(value: unknown): Affix[] {
  const item = record(value);
  return ['implicit', 'explicit', 'implicitMods', 'explicitMods'].flatMap(field => {
    const lines = item[field];
    return Array.isArray(lines) ? lines.map(source => ({
      field, text: typeof source === 'string' ? source : typeof record(source).text === 'string' ? String(record(source).text) : describeValue(source),
      source,
    })) : [];
  });
}

export function exactAffixes(before: unknown, after: unknown, changesOnly: boolean) {
  const first = affixes(before), remaining = affixes(after);
  const result = first.map(affix => {
    const pair = remaining.findIndex(candidate => candidate.field === affix.field && fingerprint(candidate.source) === fingerprint(affix.source));
    if (pair < 0) return { status: 'Removed', affix };
    remaining.splice(pair, 1);
    return { status: 'Unchanged', affix };
  });
  result.push(...remaining.map(affix => ({ status: 'Added', affix })));
  return changesOnly ? result.filter(row => row.status !== 'Unchanged') : result;
}

type Evaluation = ReturnType<typeof evaluateBuild>;
export function exactRequirements(before: unknown, after: unknown, beforeEval: Evaluation | undefined,
  afterEval: Evaluation | undefined, slot: string, changesOnly: boolean) {
  const a = record(before), b = record(after);
  const saved = fieldChanges(record(a.requirements), record(b.requirements), ['level', 'strength', 'dexterity', 'intelligence'], changesOnly);
  function resolved(evaluation: Evaluation | undefined) {
    const input = evaluation?.input.equipment?.find(entry => entry.slot === slot);
    const result = evaluation?.result.requirements.find(entry => input && entry.sourceId === input.sourceId);
    return input ? { ...input.requiredAttributes, level: input.requiredLevel, status: result?.status, deficits: result?.deficits } : {};
  }
  return {
    saved,
    modeled: fieldChanges(resolved(beforeEval), resolved(afterEval), ['level', 'strength', 'dexterity', 'intelligence', 'status', 'deficits'], changesOnly),
  };
}

export function exactGemChanges(before: unknown, after: unknown, changesOnly: boolean) {
  const a = record(before), b = record(after);
  const fields = fieldChanges(a, b, ['skillId', 'skillDefinitionId', 'statSetId', 'skillPart', 'level', 'quality', 'weaponSet', 'enabled', 'selected'], changesOnly);
  function supports(group: Record<string, unknown>) {
    const order = Array.isArray(group.supports) ? group.supports.filter((id): id is string => typeof id === 'string') : [];
    const metadata = record(group.supportMetadata);
    return new Map(order.map((id, i) => [id, { ...record(metadata[id]), linkOrder: i + 1 }]));
  }
  const supportsA = supports(a), supportsB = supports(b);
  const links = [...new Set([...supportsA.keys(), ...supportsB.keys()])].map(id => {
    const left = supportsA.get(id), right = supportsB.get(id);
    return {
      id, status: !left ? 'Added' : !right ? 'Removed' : fingerprint(left) === fingerprint(right) ? 'Unchanged' : 'Changed',
      fields: fieldChanges(left ?? {}, right ?? {}, ['socket', 'linkOrder', 'level', 'quality', 'enabled', 'verified', 'statSetId'], changesOnly),
    };
  }).filter(link => !changesOnly || link.status !== 'Unchanged');
  return { fields, links };
}
