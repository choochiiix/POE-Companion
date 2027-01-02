import { matchParts, normalize } from '../discovery/search.ts';
import { matchesScoutLines } from '../item-scout/model.ts';
import type { ItemModLine, ItemRecord } from '../items-types.ts';

export type CatalogContext = {
  equipped: ReadonlySet<string>;
  scoutTerms?: string[];
  shortlisted: ReadonlySet<string>;
};

export const orders = ['Catalog order', 'Name A–Z', 'Level ↑', 'Level ↓', 'Drop level ↑'] as const;
export type CatalogOrder = typeof orders[number];

type Test = (item: ItemRecord, mods: ItemModLine[], context: CatalogContext) => boolean;
type Clause = { test: Test; perVariant: boolean; positiveTerm?: string };
const contains = (source: string, value: string) => source.toLowerCase().includes(value);
const fields = new Map([
  ['str', 'strength'], ['dex', 'dexterity'], ['int', 'intelligence'], ['level', 'level'],
] as const);

function comparison(token: string): Test | undefined {
  const match = /^(level|drop|str|int|dex)(<=|>=|=|<|>)(\d+)$/.exec(token);
  if (!match) return;
  const [, key, operator, amount] = match;
  const target = Number(amount);
  return item => {
    const stat = fields.get(key as 'str' | 'dex' | 'int' | 'level');
    const number = stat ? item.requirements[stat] : item.dropLevel;
    if (number == null || !Number.isFinite(number)) return false;
    switch (operator) {
      case '<': return number < target;
      case '>': return number > target;
      case '<=': return number <= target;
      case '>=': return number >= target;
      default: return number === target;
    }
  };
}

function testFor(token: string): Test {
  const number = comparison(token);
  if (number) return number;
  if (/^(level|drop|str|dex|int)[=<>]/.test(token)) {
    throw Error('Use a whole number after the comparison, such as level<=30.');
  }
  const colon = token.indexOf(':');
  if (colon < 1) {
    return item => contains(item.search || [item.name, item.itemClass, item.baseType, item.category,
      ...item.tags, ...item.modifiers.map(m => m.text)].join(' '), token);
  }
  const field = token.slice(0, colon);
  const value = token.slice(colon + 1);
  if (!value) throw Error('Enter a value after ' + field + ' or choose an example below.');
  switch (field) {
    case 'name': return item => contains(item.name, value);
    case 'base': return item => contains(item.baseType, value);
    case 'class': return item => [item.itemClass, item.category].some(s => s.toLowerCase() === value);
    case 'tag': return item => item.tags.some(tag => tag.toLowerCase() === value);
    case 'slot': return item => item.allowedSlots.some(slot =>
      slot === value || (value === 'ring' && slot.startsWith('ring-')));
    case 'rarity': return item => item.rarity.toLowerCase() === value;
    case 'mod': return (_, mods) => mods.some(line => contains(line.text, value));
    case 'stat': return (_, mods) => mods.some(line => line.stats.some(stat => contains(stat.id, value)));
    case 'is':
      if (value === 'equipped') return (item, _, context) => context.equipped.has(item.id);
      if (value === 'shortlist') return (item, _, context) => context.shortlisted.has(item.id);
      throw Error('Choose is:equipped or is:shortlist.');
    case 'has':
      if (value === 'art') return item => !!item.icon;
      if (value === 'variants') return item => item.variants.length > 1;
      if (value === 'pool') return item => !!item.modPoolLinks?.length;
      throw Error('Choose has:art, has:variants or has:pool.');
    default: throw Error('Unknown field “' + field + '”. Open Query for examples.');
  }
}

function tokenize(search: string): string[][] {
  const groups: string[][] = [[]];
  let inside = false;
  let word = '';
  function flush() {
    if (word) groups[groups.length - 1].push(word);
    word = '';
  }
  for (const char of search.toLowerCase()) {
    if (char === '"') inside = !inside;
    else if (!inside && char === '|') {
      flush();
      groups.push([]);
    } else if (!inside && /\s/.test(char)) flush();
    else word += char;
  }
  flush();
  if (inside) throw Error('Close the double quote to finish this phrase.');
  if (groups.some(group => !group.length)) throw Error('Enter a search on each side of |.');
  if (groups.flat().length > 48) throw Error('Use up to 48 search terms.');
  return groups;
}

type QueryPlan = { error: string; advanced: boolean; groups: Clause[][]; words?: string[] };
export function parseQuery(input: string): QueryPlan {
  const search = input.trim();
  if (!search || !/(?:[":|]|(?:^|\s)-\S|(?:level|drop|str|int|dex)[<>=])/i.test(search)) {
    return { error: '', advanced: false, groups: [], words: search.toLowerCase().split(/\s+/).filter(word => word.length >= 3) };
  }
  try {
    const groups = tokenize(search).map(group => group.map(raw => {
      const negative = raw.length > 1 && raw[0] === '-';
      const token = negative ? raw.slice(1) : raw;
      const test = testFor(token);
      return { test: negative ? (item, mods, context) => !test(item, mods, context) : test,
        perVariant: /^(mod|stat):/.test(token),
        positiveTerm: !negative && /^(mod|stat):/.test(token) ? token.slice(token.indexOf(':') + 1) : undefined,
      } satisfies Clause;
    }));
    return { groups, advanced: true, error: '' };
  } catch (error) {
    return { groups: [], advanced: true, error: String((error as Error).message) };
  }
}

// Keep the matching variant IDs. A fire line on a legacy variant and a cold line on the
// current one do not constitute evidence that both can exist on the same item.
export function searchCatalog(rows: ItemRecord[], plan: QueryPlan, context: CatalogContext, order: CatalogOrder) {
  const variants = new Map<string, string[]>();
  const groups = plan.advanced ? plan.groups : [[]];
  const terms = context.scoutTerms ?? [];
  const results = !plan.advanced && !terms.length ? [...rows] : rows.filter(item => {
    const possible = groups.filter(group => group.every(c => c.perVariant || c.test(item, [], context)));
    if (!possible.length) return false;
    if (!terms.length && possible.some(group => group.every(c => !c.perVariant))) return true;
    const accepts = (mods: ItemModLine[]) => matchesScoutLines(mods, terms) && possible.some(group =>
      group.every(c => !c.perVariant || c.test(item, mods, context)));
    if (!item.variants.length) return accepts(item.modifiers);
    const matched = item.variants.filter(v => accepts([...v.implicit, ...v.explicit])).map(v => v.id);
    if (matched.length && matched.length !== item.variants.length) variants.set(item.id, matched);
    return matched.length > 0;
  });
  if (order === 'Name A–Z') results.sort((a, b) => a.name.localeCompare(b.name));
  if (order === 'Level ↑' || order === 'Level ↓') {
    const direction = order === 'Level ↑' ? 1 : -1;
    results.sort((a, b) => direction * (a.requirements.level - b.requirements.level));
  }
  if (order === 'Drop level ↑') {
    results.sort((a,b) => (a.dropLevel ?? Infinity) - (b.dropLevel ?? Infinity));
  }
  // Cards and the inspector must describe the same version. Only test the visible cards.
  const hasModifier = groups.some(group => group.some(clause => clause.positiveTerm));
  function preview(item: ItemRecord, variantId: string) {
    if (!hasModifier && !terms.length && !plan.words?.length) return;
    const variant = item.variants.find(row => row.id === variantId);
    if (item.variants.length && !variant) return;
    const lines = variant ? [...variant.implicit, ...variant.explicit] : item.modifiers;
    if (hasModifier) {
      for (const group of groups) {
        const clause = group.find(row => row.positiveTerm);
        if (!clause?.positiveTerm || !group.every(row => row.test(item, lines, context))) continue;
        const line = lines.find(row => clause.test(item, [row], context));
        if (line?.text) return matchParts(line.text, [normalize(clause.positiveTerm)]);
      }
    }
    const identity = [item.name, item.baseType, item.itemClass, item.category].join(' ').toLowerCase();
    const words = [...terms, ...(plan.words ?? []).filter(word => !identity.includes(word))];
    if (!words.length) return;
    let best: ItemModLine | undefined;
    let score = 0;
    for (const line of lines) {
      const text = line.text.toLowerCase();
      const hits = words.filter(word => text.includes(word)).length;
      if (hits > score) { best = line; score = hits; }
    }
    return best && matchParts(best.text, words.map(normalize));
  }
  return { results, variants, preview };
}
