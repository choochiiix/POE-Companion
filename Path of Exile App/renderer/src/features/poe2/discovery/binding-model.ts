import type { Index } from '../../../../../calculation-engine/poe2/discovery/types.ts';
import type { Poe2ReferenceData } from '../theory-data.ts';
import type { Poe2TreeData } from '../tree-types.ts';
import type { SavedQuery } from './concept-store.ts';

/** The tree includes dormant starts. Require both a reachable tree class and
 * an entry in the current character snapshot, including its actual branch. */
export function playableClasses(index: Index, data: Poe2ReferenceData) {
  const classes = (data.tree as unknown as Poe2TreeData | undefined)?.classes ?? [];
  return classes
    .filter((row) => index.byId.has('class:' + row.name))
    .map((row) => ({
      ...row,
      ascendancies: row.ascendancies.filter((asc) =>
        index.byId.has('ascendancy:' + row.name + ':' + asc.name),
      ),
    }));
}

export const optionLabels: Record<string, string> = {
  definition: 'Skill definition',
  part: 'Skill part',
  skillLevel: 'Gem level',
  className: 'Character class',
  ascendancy: 'Ascendancy',
  clause: 'Modifier',
};

/** undefined means the needed snapshot is absent. An empty list means the
 * snapshot loaded but no applicable record remains in this scope. */
export function currentOptionChoices(
  q: SavedQuery,
  index: Index,
  data: Poe2ReferenceData,
  key: string,
): string[] | undefined {
  const options = q.options ?? {};
  if (key === 'className' || key === 'ascendancy') {
    const classes = playableClasses(index, data);
    if (!classes.length) return;
    if (key === 'className') return classes.map((c) => c.name).sort();
    return classes
      .filter((c) => !options.className || c.name === options.className)
      .flatMap((c) => c.ascendancies.map((a) => a.name))
      .sort();
  }
  if (key === 'clause')
    return q.seeds.flatMap((id) => index.byId.get(id)?.clauses.map((c) => c.id) ?? []);
  if (!data.skills?.gems) return;
  const skillId =
    q.skillId ??
    q.seeds.find((id) => index.byId.get(id)?.kind === 'skill' && index.byId.get(id)?.manual);
  const gem = data.skills.gems.find((row) => 'skill:' + row.id === skillId);
  if (!gem) return [];
  const definitions = gem.skillDefinitions ?? [];
  if (key === 'definition') return definitions.map((row) => row.id).sort();
  const definition = options.definition
    ? definitions.find((row) => row.id === options.definition)
    : (definitions.find((row) => row.primary) ?? definitions[0]);
  if (key === 'part') return (definition?.statSets ?? []).map((row) => row.id).sort();
  if (key === 'skillLevel') {
    const part = options.part
      ? definition?.statSets.find((row) => row.id === options.part)
      : definition?.statSets[0];
    return (part?.levels ?? []).map((row) => String(row.level));
  }
}

export function settingsToReview(q: SavedQuery, index: Index, data: Poe2ReferenceData) {
  return Object.entries(optionLabels).flatMap(([key, label]) => {
    const value = q.options?.[key];
    if (!value) return [];
    const choices = currentOptionChoices(q, index, data, key);
    return choices?.includes(value) ? [] : [{ key, label, value, choices }];
  });
}

/** Offers for a missing observation and offers for a missing game piece
 * are distinct, even when an imported string resembles an entity ID. */
export function canRebind(
  q: SavedQuery,
  previous: string,
  next: string,
  index: Index,
  known: ReadonlySet<string>,
) {
  if (!known.has(next) || next === previous) return false;
  const row = index.byId.get(next);
  if (q.assume.includes(previous)) return !row && !q.assume.includes(next);
  if (!row || row.selectable === false || row.kind !== previous.split(':')[0]) return false;
  if (q.seeds.includes(previous) && (q.exclude.includes(next) || q.seeds.includes(next)))
    return false;
  if (q.exclude.includes(previous) && (q.seeds.includes(next) || q.exclude.includes(next)))
    return false;
  return true;
}
