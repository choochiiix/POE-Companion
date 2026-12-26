import { filterSnippet } from '../discovery/search.ts';

export const colors = [
  { id: 1, name: 'Blue', rgb: '110 180 255', css: '#6eb4ff' },
  { id: 2, name: 'Mint', rgb: '95 235 175', css: '#5febaf' },
  { id: 3, name: 'Gold', rgb: '255 190 85', css: '#ffbe55' },
] as const;

export type Border = (typeof colors)[number]['id'];
export type LootRule = { id: string; label: string; bases: string[]; minLevel: number; border: Border; enabled: boolean };
export type LootSet = { id: string; name: string; rules: LootRule[] };
export type LootCatalogBase = { name: string; itemClass: string; icon: string | null; dropLevel: number | null };
export type LootBase = LootCatalogBase & { records: number };

export const maxRules = 100;
export const maxBases = 500;
export const maxSets = 30;

export function supportedBase(name: string) {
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
    colors.some(color => color.id === rule.border) && typeof rule.enabled === 'boolean';
}

export function validateRules(value: unknown): LootRule[] {
  if (!Array.isArray(value) || value.length > maxRules || !value.every(validRule) || !unique(value.map(rule => rule.id))) {
    throw new Error('Invalid loot rules or rule limit reached.');
  }
  return value.map(rule => ({ ...rule, bases: [...rule.bases] }));
}

/** A preview-only base/item-level cue. It deliberately carries no affix claims. */
export function temporaryGoalRule(baseName: string, itemLevel: number, goalLabel: string): LootRule {
  if (!supportedBase(baseName) || !Number.isInteger(itemLevel) || itemLevel < 1 || itemLevel > 100 ||
      !validLabel(goalLabel)) throw new Error('Choose a supported base, item level and goal label.');
  return { id: 'temporary-' + crypto.randomUUID(), label: goalLabel.trim(), bases: [baseName], minLevel: itemLevel, border: 2, enabled: true };
}

let stagedGoal: LootRule | undefined;
const goalListeners = new Set<() => void>();
export function stageTemporaryGoal(rule: LootRule) {
  stagedGoal = { ...rule, bases: [...rule.bases] };
  goalListeners.forEach(listener => listener());
}
export function subscribeTemporaryGoals(receive: (rule: LootRule) => void) {
  function consume() {
    const rule = takeTemporaryGoal();
    if (rule) receive(rule);
  }
  goalListeners.add(consume);
  consume();
  return () => { goalListeners.delete(consume); };
}
export function takeTemporaryGoal() {
  const rule = stagedGoal;
  stagedGoal = undefined;
  return rule;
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

export function collapseBases(records: LootCatalogBase[]): LootBase[] {
  const bases = new Map<string, LootBase>();
  for (const record of records) {
    if (!supportedBase(record.name)) continue;
    const previous = bases.get(record.name);
    if (previous) {
      previous.records++;
      if (!previous.icon && record.icon) previous.icon = record.icon;
    } else bases.set(record.name, { ...record, records: 1 });
  }
  return [...bases.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function moveRule(rules: LootRule[], from: string, to: string): LootRule[] {
  const fromIndex = rules.findIndex(rule => rule.id === from);
  const toIndex = rules.findIndex(rule => rule.id === to);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return rules;
  const result = [...rules];
  const [rule] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, rule);
  return result;
}

export function compileRules(rules: LootRule[], available: Set<string>): string {
  const validated = validateRules(rules);
  const enabled = validated.filter(rule => rule.enabled);
  for (const rule of enabled) {
    if (rule.bases.some(name => !available.has(name))) throw new Error('A rule references a base missing from the current local catalog.');
  }
  return enabled.flatMap(rule => rule.bases.map(name =>
    filterSnippet([{ name, level: rule.minLevel, priority: rule.border }])
  )).join('\n\n');
}

export function simulate(rules: LootRule[], bases: LootBase[], itemLevel: number) {
  const all = new Map(bases.map(base => [base.name, base]));
  const winnerByBase = new Map<string, string>();
  const counts = new Map<string, { candidates: number; winners: number }>();
  for (const rule of rules) {
    const candidates = rule.enabled && itemLevel >= rule.minLevel
      ? rule.bases.filter(name => all.has(name)) : [];
    let winners = 0;
    for (const name of candidates) {
      if (winnerByBase.has(name)) continue;
      winnerByBase.set(name, rule.id);
      winners++;
    }
    counts.set(rule.id, { candidates: candidates.length, winners });
  }
  return { winnerByBase, counts };
}

export function exportFilename(name: string) {
  return (name.trim().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ +/g, '-') || 'Loot-filter') + '.filter';
}
