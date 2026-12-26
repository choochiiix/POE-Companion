import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ItemRecord, Poe2ReferenceData, SkillRecord } from '../theory-data.ts';
import type { Build } from '../platform.ts';
import { normalizeItemInstance } from '../character-model.ts';
import { materializePlan } from './plan-model.ts';
import { buildTriggerPlan, type ExactTriggerSkill, type TriggerPlanInput } from './trigger-plan.ts';

const data = {
  catalog: JSON.parse(
    readFileSync(new URL('../../../../public/poe2/items/items.json', import.meta.url), 'utf8'),
  ),
  skills: JSON.parse(
    readFileSync(new URL('../../../../public/poe2/skills/data.json', import.meta.url), 'utf8'),
  ),
  tree: JSON.parse(
    readFileSync(new URL('../../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'),
  ),
  issues: [],
} as Poe2ReferenceData;
const skills = data.skills!.gems!;
const pinnedUniques = (data.catalog as { uniques?: ItemRecord[] } | undefined)?.uniques ?? [];
const cyclone = skills.find((row) => row.name === 'Cyclone')!;
const trigger = skills.find((row) => row.name === 'Fire Spell on Hit')!;
const fireball = skills.find((row) => row.name === 'Fireball')!;
const fireballDef = fireball.skillDefinitions.find((row) => row.id === 'fireball')!;
const fireballPart = fireballDef.statSets.find((row) => row.id === 'FireballPlayer')!;
const metaDef = trigger.skillDefinitions.find((row) => row.id === 'cast_fire_spell_on_hit')!;
const metaPart = metaDef.statSets.find((row) => row.id === 'MetaCastFireSpellOnHitPlayer')!;
const normalSword = data.catalog!.bases!.find((row) => row.name === 'Corroded Longsword')!;

const exact = (
  skill: SkillRecord,
  definition: string,
  statSet: string,
  part: number,
  level = 1,
  quality = 0,
): ExactTriggerSkill => ({
  skillId: skill.id,
  definitionId: definition,
  statSetId: statSet,
  part,
  level,
  quality,
});
const source = exact(trigger, metaDef.id, metaPart.id, 1);
const payload = exact(fireball, fireballDef.id, fireballPart.id, 1);
const driverDef = cyclone.skillDefinitions.find((row) => row.id === 'cyclone')!;
const driverPart = driverDef.statSets.find((row) => row.id === 'CyclonePlayer')!;

function fixture(): { input: TriggerPlanInput; build: Build } {
  const routed = materializePlan(
    {
      className: 'Warrior',
      ascendancy: 'Smith of Kitava',
      level: 90,
      weaponSet: 1,
      equipment: {},
      weaponSets: { '1': { 'main-hand': normalizeItemInstance(normalSword) } },
      poe2Skills: [],
      tree: {
        className: 'Warrior',
        ascendancy: 'Smith of Kitava',
        allocatedNodeIds: [],
        nodeWeaponSets: {},
        attributeSelections: {},
        variantSelections: {},
        masterySelections: {},
        passivePointBudget: 99,
        ascendancyPointBudget: 8,
        weaponSetPointBudgets: { '1': 99, '2': 99, '3': 0 },
        pointBudgetProvenance: 'manual',
      },
    },
    data,
    ['22541'],
  );
  assert.ok(routed.candidate, JSON.stringify(routed.rejected));
  const driverGroup = {
    groupId: 'cyclone-group',
    name: 'Cyclone',
    skillId: cyclone.id,
    weaponSet: 1 as const,
    selected: true,
    enabled: true,
    level: 1,
    quality: 0,
    skillDefinitionId: driverDef.id,
    statSetId: driverPart.id,
    skillPart: 1,
    supports: [],
  };
  const build: Build = {
    ...routed.candidate,
    weaponSets: { '1': { 'main-hand': normalizeItemInstance(normalSword) } },
    poe2Skills: [driverGroup],
  };
  return {
    build,
    input: {
      build,
      data,
      weaponSet: 1,
      driverGroupId: driverGroup.groupId,
      triggerSource: { ...source, grantOwner: { kind: 'tree-node', id: '22541' } },
      payload,
      availableSockets: 1,
    },
  };
}
const savedGroups = (build: Build): Array<Record<string, unknown>> =>
  Array.isArray(build.poe2Skills) ? (build.poe2Skills as Array<Record<string, unknown>>) : [];

describe('isolated trigger plan sidecar', () => {
  it('validates the real Cyclone, Heat of the Forge and Fireball path without saving a fake payload group', () => {
    const { build, input } = fixture();
    const before = structuredClone(build);
    const result = buildTriggerPlan(input);
    assert.equal(result.canStage, true, JSON.stringify(result.blockers));
    assert.equal(result.complete, false);
    assert.ok(result.sidecar);
    assert.equal(result.sidecar.kind, 'isolated-trigger-plan');
    assert.equal(result.sidecar.driver.name, 'Cyclone');
    assert.equal(result.sidecar.triggerSource.grantOwner?.id, '22541');
    assert.equal(result.sidecar.payload.name, 'Fireball');
    assert.equal(result.sidecar.payload.statSetId, 'FireballPlayer');
    assert.equal(result.sidecar.payload.socketsUsed, 1);
    assert.equal(result.sidecar.energyThreshold?.value, 120);
    assert.ok(
      result.sidecar.conditions.some((line) => /stored Energy are not calculated/.test(line)),
    );
    assert.ok(result.sidecar.costs.some((line) => /0 Mana/.test(line)));
    assert.ok(result.stagedBuild);
    assert.deepEqual(result.stagedBuild, before);
    assert.deepEqual(build, before);
    const stagedGroups = savedGroups(result.stagedBuild);
    assert.equal(stagedGroups[0]?.skillId, cyclone.id);
    assert.ok(!stagedGroups[0]?.socketedSkillIds);
  });

  it('requires the exact Fire spell part and rejects a stale selected part', () => {
    const { input } = fixture();
    const wrong = buildTriggerPlan({
      ...input,
      payload: { ...payload, statSetId: 'FireballExplosionPlayer', part: 1 },
    });
    assert.equal(wrong.canStage, false);
    assert.ok(
      wrong.blockers.some((line) => /exact pinned definition, stat set, and part/.test(line)),
    );
    const stale = buildTriggerPlan({
      ...input,
      payload: { ...payload, definitionId: 'removed-fireball-definition' },
    });
    assert.equal(stale.canStage, false);
    assert.ok(stale.blockers.some((line) => /exact pinned definition/.test(line)));
  });

  it('rejects a non-Fire payload, a payload already used as a self-cast group, and a saved embedded duplicate', () => {
    const { input, build } = fixture();
    const spark = skills.find((row) => row.name === 'Spark')!;
    const sparkDef = spark.skillDefinitions.find((row) => row.primary)!;
    const sparkPart = sparkDef.statSets[0]!;
    const notFire = buildTriggerPlan({
      ...input,
      payload: exact(spark, sparkDef.id, sparkPart.id, 1),
    });
    assert.equal(notFire.canStage, false);
    assert.ok(notFire.blockers.some((line) => /socketable Fire Spell/.test(line)));
    const used = {
      ...build,
      poe2Skills: [
        ...savedGroups(build),
        {
          groupId: 'fireball-self',
          skillId: fireball.id,
          weaponSet: 1,
          selected: false,
          level: 1,
          quality: 0,
          supports: [],
        },
      ],
    };
    const duplicate = buildTriggerPlan({ ...input, build: used });
    assert.equal(duplicate.canStage, false);
    assert.ok(duplicate.blockers.some((line) => /already appears as a self-used/.test(line)));
    const embedded = {
      ...build,
      poe2Skills: [{ ...savedGroups(build)[0]!, socketedSkillIds: [fireball.id] }],
    };
    const embeddedResult = buildTriggerPlan({ ...input, build: embedded });
    assert.equal(embeddedResult.canStage, false);
    assert.ok(
      embeddedResult.blockers.some((line) => /already appears in saved socketed-skill/.test(line)),
    );
  });

  it('rejects disabled, mismatched-set and foreign trigger groups', () => {
    const { input, build } = fixture();
    const disabled = { ...build, poe2Skills: [{ ...savedGroups(build)[0]!, enabled: false }] };
    assert.ok(
      buildTriggerPlan({ ...input, build: disabled }).blockers.some((line) =>
        /delivery skill group is disabled/.test(line),
      ),
    );
    const foreignDriver = { ...build, poe2Skills: [{ ...savedGroups(build)[0]!, weaponSet: 2 }] };
    assert.ok(
      buildTriggerPlan({ ...input, build: foreignDriver }).blockers.some((line) =>
        /different weapon set/.test(line),
      ),
    );
    const triggerGroup = {
      groupId: 'meta-set-two',
      skillId: trigger.id,
      weaponSet: 2,
      enabled: true,
      selected: false,
      level: 1,
      quality: 0,
      skillDefinitionId: metaDef.id,
      statSetId: metaPart.id,
      skillPart: 1,
      supports: [],
    };
    const foreignMeta = {
      ...input,
      build: { ...build, poe2Skills: [...savedGroups(build), triggerGroup] },
      triggerSource: { ...source, groupId: triggerGroup.groupId },
    };
    assert.ok(
      buildTriggerPlan(foreignMeta).blockers.some((line) =>
        /trigger source group has a different skill identity or weapon set/.test(line),
      ),
    );
  });

  it('ignores unrelated stale embedded IDs while validating the exact saved trigger source separately', () => {
    const { input, build } = fixture();
    const triggerGroup = {
      groupId: 'meta-group',
      skillId: trigger.id,
      weaponSet: 1,
      enabled: true,
      selected: false,
      level: 1,
      quality: 0,
      skillDefinitionId: metaDef.id,
      statSetId: metaPart.id,
      skillPart: 1,
      supports: [],
      socketedSkillIds: ['stale-unrelated-payload'],
    };
    const result = buildTriggerPlan({
      ...input,
      build: { ...build, poe2Skills: [...savedGroups(build), triggerGroup] },
      triggerSource: { ...source, groupId: triggerGroup.groupId },
    });
    assert.equal(result.canStage, true, JSON.stringify(result.blockers));
    const mismatchedSource = buildTriggerPlan({
      ...input,
      build: { ...build, poe2Skills: [...savedGroups(build), triggerGroup] },
      triggerSource: { ...source, groupId: triggerGroup.groupId, statSetId: 'stale-meta-part' },
    });
    assert.equal(mismatchedSource.canStage, false);
    assert.ok(
      mismatchedSource.blockers.some((line) =>
        /exact pinned definition, stat set, and part/.test(line),
      ),
    );
  });

  it('requires available socket capacity and a real grant owner when no trigger group exists', () => {
    const { input } = fixture();
    assert.ok(
      buildTriggerPlan({ ...input, availableSockets: 0 }).blockers.some((line) =>
        /No free trigger socket/.test(line),
      ),
    );
    assert.ok(
      buildTriggerPlan({ ...input, triggerSource: source }).blockers.some((line) =>
        /neither an exact saved group nor a verified grant owner/.test(line),
      ),
    );
    assert.ok(
      buildTriggerPlan({
        ...input,
        triggerSource: { ...source, grantOwner: { kind: 'tree-node', id: '9988' } },
      }).blockers.some((line) => /does not contain the pinned Fire Spell on Hit grant/.test(line)),
    );
  });

  it('supports an explicitly structured equipped-item grant without adding the meta skill to the build', () => {
    const { input, build } = fixture();
    const sourceBody = pinnedUniques.find((row) => {
      const allowed = (row as Record<string, unknown>).allowedSlots;
      return Array.isArray(allowed) && allowed.includes('body-armour');
    })!;
    const ownerId = 'item:verified-trigger-owner';
    const owner = {
      ...sourceBody,
      id: ownerId,
      name: 'Verified Trigger Harness',
      grantedSkillId: trigger.id,
    };
    const withOwner: Build = {
      ...build,
      equipment: { ...(build.equipment as object), 'body-armour': normalizeItemInstance(owner) },
    };
    const dataWithOwner = {
      ...data,
      catalog: { ...data.catalog, uniques: [...pinnedUniques, owner] },
    };
    const result = buildTriggerPlan({
      ...input,
      build: withOwner,
      data: dataWithOwner,
      triggerSource: { ...source, grantOwner: { kind: 'item', id: ownerId } },
    });
    assert.equal(result.canStage, true, JSON.stringify(result.blockers));
    assert.equal(result.sidecar?.triggerSource.grantOwner?.name, owner.name);
  });
});
