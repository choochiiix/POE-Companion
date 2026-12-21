import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isActiveQualityHitNeutral, resolveActiveQualityGainAs } from './phase33-active-quality-rules.ts';

test('pinned geometry and ailment quality is neutral to one landed hit', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines = gems.filter((gem: { kind: string }) => gem.kind === 'active')
    .flatMap((gem: any) => gem.skillDefinitions.flatMap((def: any) =>
      def.statSets.flatMap((set: any) => set.qualityLines)));
  assert.ok(lines.filter(isActiveQualityHitNeutral).length > 50);
  const line = lines.find(isActiveQualityHitNeutral);
  assert.equal(isActiveQualityHitNeutral({ ...line, text: line.text + ' while moving' }), false);
  assert.equal(isActiveQualityHitNeutral({ ...line, sourceIds: [...line.sourceIds, 'unknown'] }), false);
});

test('pinned active quality gain-as effects use exact source values', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  for (const [name, from, to] of [
    ['Blade of Night', 'all', 'chaos'], ['Glacial Cascade', 'physical', 'cold'],
  ] as const) {
    const gem = gems.find((entry: { name: string }) => entry.name === name);
    const line = gem.skillDefinitions[0].statSets[0].qualityLines[0];
    assert.deepEqual(resolveActiveQualityGainAs(line, 13), { from, to, value: 13 });
    assert.equal(resolveActiveQualityGainAs({ ...line, text: line.text + ' while moving' }, 13), undefined);
    assert.equal(resolveActiveQualityGainAs(line, -1), undefined);
  }
});

