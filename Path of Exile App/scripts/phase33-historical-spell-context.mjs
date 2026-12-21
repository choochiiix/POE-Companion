import assert from 'node:assert/strict';
import { evaluateBuild } from '../renderer/src/features/poe2/evaluation.ts';

/** The historical reference captures use the default uninfused, player-origin
 * cast. Power Siphon is evaluated against a target it can legally target.
 * These assumptions apply only to the captured default skill parts below. */
export function evaluateHistoricalSpellBuild(fixture, data) {
  const build = structuredClone(fixture.companionBuild);
  const selected = build.poe2Skills?.find(group => group.selected &&
    Number(group.weaponSet ?? 1) === Number(build.weaponSet ?? 1));
  const baseSets = {
    IceNovaPlayer: { skillInfusion: 'none', nearFrostbolt: false },
    CometPlayer: { skillInfusion: 'none' },
    ArcPlayer: { skillInfusion: 'none' },
    FireballExplosionPlayer: { skillInfusion: 'none' },
  };
  const gem = data.skills.gems.find(gem => gem.id === selected?.skillId);
  const firstSet = gem?.skillDefinitions?.find(definition => definition.primary)?.statSets?.[0]
    ?? gem?.skillDefinitions?.[0]?.statSets?.[0];
  const selectedSet = selected?.statSetId ?? ((selected?.skillPart ?? 1) === 1 ? firstSet?.id : undefined);
  if (selected && Object.hasOwn(baseSets, selectedSet)) {
    assert.equal(selected.skillPart ?? 1, 1, fixture.id);
    assert.match(fixture.referenceXml, /mainActiveSkill="1"/, fixture.id);
    Object.assign(selected, baseSets[selectedSet]);
  }
  const culling = selected?.skillId === 'Metadata/Items/Gems/SkillGemPowerSiphon';
  return evaluateBuild(build, data, undefined, undefined, undefined,
    culling ? { targetInCullingRange: true } : undefined);
}
