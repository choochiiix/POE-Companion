import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveConditionalSupportedGemLevelBonus, resolveQualityHitEffect, resolveQualityReservationEfficiency, resolveSupportedGemQualityBonus } from './support-quality-effects.ts';

test('pinned Dialla quality adds points to the active gem, with strict source validation', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = gems.find((entry: { name: string }) => entry.name === "Dialla's Desire");
  const lines = gem.skillDefinitions[0].statSets[0].staticLines;
  assert.deepEqual(lines.map(resolveSupportedGemQualityBonus), [undefined, 5]);
  const line = lines[1];
  assert.equal(resolveSupportedGemQualityBonus({ ...line, valuesById: {
    'supported_active_skill_gem_quality_%': 10,
  } }), undefined);
  assert.equal(resolveSupportedGemQualityBonus({ ...line, text: '+5% to Quality of Supported Skills if active' }), undefined);
  assert.equal(resolveSupportedGemQualityBonus({ ...line, sourceIds: [...line.sourceIds, 'other'] }), undefined);
});

test('pinned normal quality maps unconditional hit and rate effects only', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const lines: { text: unknown; sourceIds: unknown; valuesById: unknown }[] = gems.flatMap((gem: any) => gem.skillDefinitions.flatMap((def: any) =>
    def.statSets.flatMap((set: any) => set.qualityLines)));
  const effects = lines.map((line: { text: unknown; sourceIds: unknown; valuesById: unknown }) =>
    resolveQualityHitEffect(line, 10)).filter(effect => effect !== undefined);
  for (const stat of ['damage', 'physicalDamage', 'coldDamage', 'lightningDamage', 'attackSpeed', 'castSpeed', 'critChance']) {
    assert.ok(effects.some(effect => effect?.stat === stat), stat);
  }
  const crit = lines.find(line => Array.isArray(line.sourceIds) &&
    line.sourceIds[0] === 'active_skill_critical_strike_chance_+%_final');
  assert.ok(crit && Array.isArray(crit.sourceIds));
  assert.deepEqual(resolveQualityHitEffect(crit, 5), { stat: 'critChance', kind: 'MORE', value: 5 });
  assert.equal(resolveQualityHitEffect({ ...crit, text: String(crit.text) + ' while moving' }, 5), undefined);
  assert.equal(resolveQualityHitEffect({ ...crit, sourceIds: [...crit.sourceIds, 'other'] }, 5), undefined);
});

test('pinned Cast on Critical reservation efficiency scales with effective quality', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const gem = gems.find((entry: { name: string }) => entry.name === 'Cast on Critical');
  const line = gem.skillDefinitions[0].statSets[0].qualityLines[0];
  assert.equal(resolveQualityReservationEfficiency(line, 0), 0);
  assert.equal(resolveQualityReservationEfficiency(line, 5), 2);
  assert.equal(resolveQualityReservationEfficiency(line, 10), 5);
  assert.equal(resolveQualityReservationEfficiency({ ...line, text: line.text + ' while moving' }, 5), undefined);
  assert.equal(resolveQualityReservationEfficiency(line, -1), undefined);
  // CalcDefence.lua rounds flat reservation after dividing by 1 + efficiency.
  assert.equal(Math.round(100 * 0.9 / (1 + resolveQualityReservationEfficiency(line, 5)! / 100)), 88);
});

test('pinned Uhtred supports check the number of other modifying supports', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const line = (name: string) => gems.find((gem: { name: string }) => gem.name === name)
    .skillDefinitions[0].statSets[0].staticLines[0];
  for (const [name, count, bonus] of [
    ["Uhtred's Augury", 2, 2], ["Uhtred's Exodus", 0, 3], ["Uhtred's Omen", 1, 2],
  ] as const) {
    const effect = line(name);
    assert.equal(resolveConditionalSupportedGemLevelBonus(effect, count), bonus);
    assert.equal(resolveConditionalSupportedGemLevelBonus(effect, count + 1), 0);
    assert.equal(resolveConditionalSupportedGemLevelBonus(effect, undefined), undefined);
    assert.equal(resolveConditionalSupportedGemLevelBonus({ ...effect, text: effect.text + ' while moving' }, count), undefined);
  }
  assert.equal(resolveConditionalSupportedGemLevelBonus(line("Dialla's Desire"), undefined), 1);
});
