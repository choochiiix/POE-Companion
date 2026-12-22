import { sourceHeader, levelLayout } from './layout.ts';
import { componentColumns } from './columns.generated.ts';
import type { ComponentSource, Section } from './rule.ts';

type Row = Record<string, unknown>;
const row = (v: unknown): Row | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : undefined;
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && Array.from(v).every((s) => typeof s === 'string' && s.length > 0);
const fields = {
  static: 'staticLines',
  level: 'statLines',
  quality: 'qualityLines',
  'alternate-quality': 'alternateQualityLines',
} as const;
const unique = (rows: unknown, key: string, value: unknown) => {
  const found = Array.isArray(rows) && rows.filter((r) => row(r)?.[key] === value);
  return found && found.length === 1 ? row(found[0]) : undefined;
};

export interface ComponentSelection {
  readonly gemId: string;
  readonly definitionId: string;
  readonly setId: string;
  readonly level: number;
  readonly quality: number;
  readonly additional: boolean;
}

export interface NormalizedComponent {
  readonly grant: string;
  readonly sources: readonly ComponentSource[];
}

/**
 * The level numbers in the catalog may be sparse. A coefficient can live on
 * the set, on the level or in the positional export. Require agreement with
 * every explicit value in the loaded catalog. Avoid using a rendered range
 * or a neighbouring level as a stand-in for a missing coefficient.
 */
export function normalizeComponent(
  gem: unknown,
  selection: ComponentSelection,
): NormalizedComponent | undefined {
  if (!selection || typeof selection !== 'object') return;
  const g = row(gem);
  const { gemId, definitionId, setId, level, quality, additional } = selection;
  if (
    !g ||
    g.id !== gemId ||
    g.selectable !== true ||
    !strings(g.grantIds) ||
    !Number.isSafeInteger(level) ||
    level < 1 ||
    !Number.isSafeInteger(quality) ||
    quality < 0 ||
    quality >= 1000 ||
    typeof additional !== 'boolean'
  )
    return;
  const gemType = g.gemType;
  if (gemType !== 'active' && gemType !== 'spirit' && gemType !== 'support') return;
  const definition = unique(g.skillDefinitions, 'id', definitionId);
  const set = unique(definition?.statSets, 'id', setId);
  const selected = unique(set?.levels, 'level', level);
  if (!definition || !set || !selected || !strings(definition.types)) return;
  const grants = g.grantIds.filter((id) => Object.hasOwn(componentColumns, id + '/' + setId));
  if (grants.length !== 1) return;
  const grant = grants[0]!;
  const [owner, levels, columns, normal, alternate, layouts, headers] =
    componentColumns[grant + '/' + setId]!;
  const position = levels.indexOf(level);
  if (definitionId !== owner || position < 0) return;
  try {
    if (
      !headers.includes(sourceHeader(g, definition, set)) ||
      levelLayout(selected) !== (typeof layouts === 'string' ? layouts : layouts[position])
    )
      return;
  } catch {
    // An unserializable value cannot be an unmodified JSON catalog row.
    return;
  }
  const base: Record<string, number> = Object.create(null);
  for (const [id, column] of Object.entries(columns)) {
    const value = typeof column === 'number' ? column : column[position];
    if (value != null) base[id] = value;
  }
  const sources: ComponentSource[] = [];
  for (const section of Object.keys(fields) as Section[]) {
    const lines = (section === 'level' ? selected : set)[fields[section]];
    const coefficients =
      section === 'quality' ? normal : section === 'alternate-quality' ? alternate : undefined;
    if (!Array.isArray(lines) || (coefficients && lines.length !== coefficients.length)) return;
    const seen = new Set<string>();
    for (const [index, input] of lines.entries()) {
      const line = row(input);
      const ids = line?.sourceIds;
      if (
        !line ||
        typeof line.text !== 'string' ||
        !strings(ids) ||
        !ids.length ||
        new Set(ids).size !== ids.length ||
        seen.has(ids.join('\n'))
      )
        return;
      seen.add(ids.join('\n'));
      const pinned = coefficients ? coefficients[index] : base;
      if (!pinned || (coefficients && Object.keys(pinned).join('\n') !== ids.join('\n'))) return;
      const supplied = row(line.valuesById);
      if (line.valuesById !== undefined && !supplied) return;
      if (
        supplied &&
        Object.keys(supplied).some((id) => !ids.includes(id) && id !== ids.join('\n'))
      )
        return;
      const raw = ids.map((id) => pinned[id]!);
      if (
        raw.some(
          (n, i) =>
            !Number.isSafeInteger(n) ||
            ((coefficients || supplied?.[ids[i]!] !== undefined) && supplied?.[ids[i]!] !== n),
        )
      )
        return;
      if (ids.length > 1 && supplied?.[ids.join('\n')] !== undefined) {
        // The legacy compound alias is the first matching column in export order,
        // not necessarily the first ID in translation order (notably dual wield).
        const first = Object.keys(supplied).find((id) => ids.includes(id));
        if (!first || supplied[ids.join('\n')] !== supplied[first]) return;
      }
      if (section === 'alternate-quality' && !additional) continue;
      if (coefficients && raw.some((n) => !Number.isSafeInteger(n * quality))) return;
      const values = coefficients ? raw.map((n) => Math.trunc((n * quality) / 1000) || 0) : raw;
      sources.push({
        gemId,
        gemType,
        definitionId,
        setId,
        level,
        quality,
        section,
        index,
        types: definition.types,
        ids,
        text: line.text,
        raw,
        values,
        base,
      });
    }
  }
  return { grant, sources };
}
