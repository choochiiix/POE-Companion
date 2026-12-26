import type { SkillGem } from './skills-types';
import { evictJsonIfSame, fetchJson } from '@/adapters/api';

export type SourceInfo = {
  table?: string;
  dataset?: string;
  recordId?: string;
  path?: string;
  url?: string;
  revision?: string | number;
  license?: string;
};

export type SkillRecord = SkillGem & {
  supportEligibility?: { status?: string; evidence?: string; conditions?: string[] };
  source?: SourceInfo;
  [key: string]: unknown;
};

export type ItemMod = {
  id?: string;
  name?: string;
  text?: string;
  family?: string;
  tags?: string[];
  stats?: Record<string, unknown>;
};

export type ItemRecord = {
  id: string;
  name: string;
  baseType?: string;
  baseId?: string;
  itemClass?: string;
  category?: string;
  rarity?: string;
  variant?: string;
  family?: string;
  tags?: string[];
  level?: number | null;
  requirements?: Record<string, number | null>;
  explicit?: ItemMod[];
  implicit?: ItemMod[];
  flavorText?: string;
  icon?: string | null;
  source?: SourceInfo;
  [key: string]: unknown;
};

export type TreeNode = {
  id: string;
  name?: string;
  icon?: string;
  isNotable?: boolean;
  isKeystone?: boolean;
  ascendancyName?: string;
  stats?: string[];
  className?: string;
  ascendancy?: string;
  type?: string;
  links?: string[];
  source?: SourceInfo;
  [key: string]: unknown;
};

export type TheoryRelation = {
  id: string;
  kind: 'skill-support' | 'skill-item' | 'skill-passive' | 'skill-ascendancy' | 'item-skill';
  sourceId: string;
  targetId: string;
  explanation: string;
  conditions: string[];
  sourceRefs: SourceInfo[];
  status?: 'reviewed' | 'source-recommended' | 'conditional';
};

export type TheoryTerm = {
  id: string;
  name: string;
  aliases?: string[];
  category: string;
  definition: string;
  conditions?: string[];
  sourceRefs: SourceInfo[];
  relatedIds?: string[];
  stats?: string[];
  stackLimit?: number | null;
  invisible?: boolean;
  removable?: boolean | null;
  visualId?: string | null;
  usedInCrafting?: boolean;
};

export type DataEnvelope<T> = {
  game?: string;
  patch?: string;
  sourceVersion?: string;
  snapshotVersion?: string;
  source?: SourceInfo | string;
  counts?: Record<string, number>;
  [key: string]: unknown;
} & T;

export type TheoryIndex = DataEnvelope<{
  relations: TheoryRelation[];
  terms: TheoryTerm[];
}>;

export type Poe2ReferenceData = {
  skills?: DataEnvelope<{ gems?: SkillRecord[]; skillTypes?: string[] }>;
  catalog?: DataEnvelope<{ bases?: ItemRecord[]; uniques?: ItemRecord[] }>;
  tree?: DataEnvelope<{ nodes?: Record<string, TreeNode> | TreeNode[] }>;
  theory?: TheoryIndex;
  issues: string[];
};

const fields = {
  '/poe2/skills/data.json': ['gems'],
  '/poe2/items/items.json': ['bases', 'uniques'],
  '/poe2/tree/tree.json': ['nodes'],
  '/poe2/theory/index.json': ['terms'],
  '/poe2/augments/index.json': ['entries'],
  '/poe2/character/classes.json': ['classes'],
} as const;

// Keep the individual request handle only while its decoded snapshot is live.
// A revision mismatch can invalidate an otherwise well-formed set of sources.
const requests = new WeakMap<object, {path: string; request: Promise<unknown>}>();
export function forgetReferenceSlice(value: unknown) {
  if (!value || typeof value !== 'object') return;
  const read = requests.get(value);
  if (read) evictJsonIfSame(read.path, read.request);
}

export async function readReferenceSlice(path: keyof typeof fields) {
  const request = fetchJson<Record<string, unknown>>(path);
  const value = await request.catch(() => undefined);
  const present = value && fields[path].every(key => {
    const rows = value[key];
    if (key === 'nodes' && rows && typeof rows === 'object' && !Array.isArray(rows))
      return Object.keys(rows).length > 0;
    return Array.isArray(rows) && rows.length > 0 && rows.every(row =>
      row && typeof row === 'object' && (key === 'classes' ? !!row.name : !!row.id));
  });
  if (!present || !value) {
    evictJsonIfSame(path, request);
    return;
  }
  requests.set(value, {path, request});
  return value;
}

/** Load only same-origin, versioned PoE2 snapshots. Missing slices remain visible to the caller. */
export async function loadPoe2ReferenceData(): Promise<Poe2ReferenceData> {
  const paths = [
    '/poe2/skills/data.json',
    '/poe2/items/items.json',
    '/poe2/tree/tree.json',
    '/poe2/theory/index.json',
  ] as const;
  const [skills, catalog, tree, theory] = await Promise.all(paths.map(readReferenceSlice));
  const issues = paths.flatMap((path, index) => {
    const values = [skills, catalog, tree, theory];
    return values[index] ? [] : [`${path} is unavailable`];
  });
  return {
    skills: skills as Poe2ReferenceData['skills'],
    catalog: catalog as Poe2ReferenceData['catalog'],
    tree: tree as Poe2ReferenceData['tree'],
    theory: theory as TheoryIndex | undefined,
    issues,
  };
}

export function treeNodes(tree?: Poe2ReferenceData['tree']): TreeNode[] {
  const nodes = tree?.nodes;
  if (Array.isArray(nodes)) return nodes.filter(node => typeof node?.id === 'string');
  if (nodes && typeof nodes === 'object') {
    return Object.entries(nodes).map(([id, node]) => ({ ...node, id })).filter(node => typeof node.id === 'string');
  }
  return [];
}

export function recordSourceLabel(source?: SourceInfo, fallback?: string) {
  if (source?.dataset && source?.recordId) return `${source.dataset}${source.table ? ` / ${source.table}` : ''} · ${source.recordId}`;
  if (source?.path) return source.recordId ? `${source.path} · ${source.recordId}` : source.path;
  return fallback || 'Pinned local snapshot';
}

export function envelopeVersion(...envelopes: Array<{ patch?: string; sourceVersion?: string; snapshotVersion?: string } | undefined>) {
  const envelope = envelopes.find(value => value?.patch || value?.snapshotVersion || value?.sourceVersion);
  return envelope?.patch || envelope?.snapshotVersion || envelope?.sourceVersion || 'Version not reported';
}
