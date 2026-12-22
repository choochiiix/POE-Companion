import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { normalizeComponent } from '../poe2/components/source.ts';
import { evaluateComponent, matchComponent } from '../poe2/components/registry.ts';
import type { Section } from '../poe2/components/rule.ts';

type Catalog = {
  gems: {
    id: string;
    skillDefinitions: {
      id: string;
      statSets: { id: string; levels: { level: number }[] }[];
    }[];
  }[];
};

const { gems }: Catalog = JSON.parse(
  readFileSync(new URL('../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'),
);

export function componentFixture(
  setId: string,
  key: string,
  level?: number,
  quality = 20,
  section?: Section,
) {
  for (const gem of gems)
    for (const definition of gem.skillDefinitions) {
      const set = definition.statSets.find((row) => row.id === setId);
      if (!set) continue;
      const selection = {
        gemId: gem.id,
        definitionId: definition.id,
        setId,
        level: level ?? set.levels[0]!.level,
        quality,
        additional: true,
      };
      const chosen = normalizeComponent(gem, selection);
      assert.ok(chosen, setId);
      const sources = chosen.sources.filter(
        (row) => row.ids.join('|') === key && (!section || section === row.section),
      );
      assert.equal(sources.length, 1, setId + ' — ' + key);
      return { source: sources[0]!, selection, gem, definition, set };
    }
  throw new Error('No set ' + setId);
}

export function componentRun(
  setId: string,
  key: string,
  params: number[],
  level?: number,
  quality = 20,
  section?: Section,
) {
  const { source } = componentFixture(setId, key, level, quality, section);
  const matched = matchComponent(source);
  assert.ok(matched, setId + ' — ' + key);
  const result = evaluateComponent(matched, true, params);
  return result.state === 'calculated' ? result.values : result.state;
}
