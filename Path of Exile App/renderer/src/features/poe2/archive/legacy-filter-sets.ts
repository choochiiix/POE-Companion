// Preserve validation of existing workspace backups after retiring the editor.
type LootRule = { id: string; label: string; bases: string[]; minLevel: number; border: 1 | 2 | 3; enabled: boolean };
type LootSet = { id: string; name: string; rules: LootRule[] };

const maxRules = 100;
const maxBases = 500;
const maxSets = 30;

function supportedBase(name: string) {
  return name.length > 0 && name.length <= 240 && /^[\p{L}0-9 '+-]+$/u.test(name);
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 128;
}

function validLabel(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 96;
}

function unique<T>(values: T[]) {
  return new Set(values).size === values.length;
}

function validRule(rule: unknown): rule is LootRule {
  return object(rule) && validId(rule.id) && validLabel(rule.label) &&
    Array.isArray(rule.bases) && rule.bases.length <= maxBases &&
    rule.bases.every(base => typeof base === 'string' && supportedBase(base)) && unique(rule.bases) &&
    typeof rule.minLevel === 'number' && Number.isInteger(rule.minLevel) && rule.minLevel >= 1 && rule.minLevel <= 100 &&
    (rule.border === 1 || rule.border === 2 || rule.border === 3) && typeof rule.enabled === 'boolean';
}

function validateRules(value: unknown): LootRule[] {
  if (!Array.isArray(value) || value.length > maxRules || !value.every(validRule) || !unique(value.map(rule => rule.id))) {
    throw new Error('Invalid loot rules or rule limit reached.');
  }
  return value.map(rule => ({ ...rule, bases: [...rule.bases] }));
}

export function parseSets(raw: string | null): LootSet[] {
  const value: unknown = JSON.parse(raw ?? '[]');
  if (!Array.isArray(value) || value.length > maxSets ||
    !value.every(set => object(set) && validId(set.id) && validLabel(set.name)) ||
    !unique(value.map(set => set.id)) || !unique(value.map(set => set.name.trim().toLocaleLowerCase()))) {
    throw new Error('Invalid saved loot filter sets.');
  }
  return value.map(set => ({ id: set.id, name: set.name.trim(), rules: validateRules(set.rules) }));
}
