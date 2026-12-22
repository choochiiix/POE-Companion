import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { skillMechanicProfile } from './active-mechanic-profile.ts';
import { calculatePoe2, poe2Rules } from '../../../../calculation-engine/poe2/index.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
function source(id: string) {
  const gem = catalog.gems.find((g: { skillDefinitions?: Array<{ id: string }> }) =>
    g.skillDefinitions?.some(d => d.id === id));
  const definition = gem.skillDefinitions.find((d: { id: string }) => d.id === id);
  return { gem, definition, set: definition.statSets[0], level: definition.statSets[0].levels[0] };
}

test('unknown infusion state cannot establish a base Comet or Ice Nova hit', () => {
  for (const id of ['comet', 'ice_nova']) {
    const { gem, definition, set, level } = source(id);
    const profile = skillMechanicProfile(definition, set, level, level.level, 'spell', true,
      gem.id, false, { skillInfusion: 'unrecognized', nearFrostbolt: false });
    assert.ok(profile?.hitReasons.length, id);
  }
});

test('missing or invalid Freezing Shards hit count leaves whole-skill DPS unresolved', () => {
  const { gem, definition, set, level } = source('freezing_shards');
  for (const projectileHits of [undefined, 0, 6, 1.5, NaN]) {
    const profile = skillMechanicProfile(definition, set, level, level.level, 'spell', true,
      gem.id, false, projectileHits === undefined ? {} : { projectileHits });
    assert.ok(profile?.dpsReasons.length, String(projectileHits));
  }
});

test('dual-wield skill MORE damage scales added damage on both hands before rounding', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, character: { level: 50, baseAccuracy: 100 },
    enemy: { evasion: 0 }, sources: [{ id: 'skill-more', kind: 'skill', modifiers: [
      { id: 'added', stat: 'physicalDamage', kind: 'BASE', value: 20 },
      { id: 'dual-more', stat: 'damage', kind: 'MORE', value: -30, skillId: 'strike' },
    ] }], skill: { id: 'strike', kind: 'attack', damage: {}, damageEffectiveness: 0.5,
      dualWield: { mode: 'separate-hits',
        mainHand: { weaponDamage: { physical: { min: 100, max: 100 } }, baseTime: 0.5, baseCritChance: 0 },
        offHand: { weaponDamage: { physical: { min: 200, max: 200 } }, baseTime: 1, baseCritChance: 0 } } } });
  assert.equal(result.offence!.damage.physical.min, 59.5); // ((100 * .5 + 10) * .7 + (200 * .5 + 10) * .7) / 2
  assert.ok(Math.abs(result.offence!.dps! - (42 + 77) / 1.5 * 2) < 1e-9);
});

