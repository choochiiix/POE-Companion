import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Poe2ReferenceData } from '../theory-data.ts';
import { normalizeItemInstance } from '../character-model.ts';
import { materializePlan } from './plan-model.ts';
import { grantOptions } from '../canvas/materialize-model.ts';

const base = {
  className: 'Warrior',
  level: 3,
  weaponSet: 1,
  equipment: {},
  poe2Skills: [],
  tree: {
    className: 'Warrior',
    ascendancy: '',
    allocatedNodeIds: [],
    nodeWeaponSets: {},
    attributeSelections: {},
    variantSelections: {},
    masterySelections: {},
    passivePointBudget: 2,
    ascendancyPointBudget: 8,
    weaponSetPointBudgets: { '1': 0, '2': 0, '3': 0 },
    pointBudgetProvenance: 'verified',
  },
};
const data = {
  catalog: {
    uniques: [
      {
        id: 'ring-a',
        name: 'Test Ring',
        baseType: 'Gold Ring',
        allowedSlots: ['ring-one'],
        itemClass: 'Ring',
        rarity: 'Unique',
        level: 1,
        requirements: { level: 0, strength: 0, dexterity: 0, intelligence: 0 },
        implicit: [],
        explicit: [],
        modifiers: [],
        tags: [],
        properties: [],
      },
    ],
    bases: [],
  },
  skills: { gems: [], skillTypes: [] },
  tree: { nodes: { 'node-a': { id: 'node-a', name: 'Test Node' } } },
  issues: [],
};

const routeTree = {
  game: 'poe2',
  version: 'test',
  sourceCommit: 'test',
  retrievedOn: 'test',
  bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
  classes: [
    {
      name: 'Warrior',
      treeIndex: 6,
      startNodeId: 'root',
      baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 },
      ascendancies: [],
    },
  ],
  ascendancies: {},
  classStartNodeIds: { Warrior: 'root' },
  ascendancyStartNodeIds: {},
  rootConnections: [],
  groups: {},
  nodes: {
    root: {
      id: 'root',
      sourceId: 'root',
      name: 'Warrior Start',
      stats: [],
      x: 0,
      y: 0,
      group: '1',
      orbit: 0,
      orbitIndex: 0,
      links: ['node-a'],
      type: 'classStart',
      classStartIndexes: [6],
    },
    'node-a': {
      id: 'node-a',
      sourceId: 'node-a',
      name: 'Test Node',
      stats: [],
      x: 1,
      y: 0,
      group: '1',
      orbit: 1,
      orbitIndex: 0,
      links: ['root'],
      type: 'notable',
    },
  },
  classNodeOverrides: {},
  jewelSlots: [],
  assetAtlases: [],
};
const pinnedItems = JSON.parse(
  readFileSync(new URL('../../../../public/poe2/items/items.json', import.meta.url), 'utf8'),
) as Poe2ReferenceData['catalog'];
const pinnedSkills = JSON.parse(
  readFileSync(new URL('../../../../public/poe2/skills/data.json', import.meta.url), 'utf8'),
) as Poe2ReferenceData['skills'];
const pinnedTree = JSON.parse(
  readFileSync(new URL('../../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'),
) as Poe2ReferenceData['tree'];

function realTreeBuild(
  className: string,
  ascendancy: string,
  passivePointBudget = 99,
  ascendancyPointBudget = 99,
) {
  return {
    ...base,
    className,
    ascendancy,
    level: 90,
    tree: {
      className,
      ascendancy,
      allocatedNodeIds: [],
      nodeWeaponSets: {},
      attributeSelections: {},
      variantSelections: {},
      masterySelections: {},
      passivePointBudget,
      ascendancyPointBudget,
      weaponSetPointBudgets: { '1': 99, '2': 99, '3': 99 },
      pointBudgetProvenance: 'manual' as const,
    },
  };
}

describe('discovery candidate plan materialization', () => {
  it('keeps the captured build unchanged and stages a legal single-slot item', () => {
    const result = materializePlan(base, data, ['ring-a']);
    assert.equal(result.complete, true);
    assert.equal((base.equipment as Record<string, unknown>)['ring-one'], undefined);
    assert.equal(
      (result.candidate?.equipment as Record<string, Record<string, unknown>>)['ring-one'].itemId,
      'ring-a',
    );
  });

  it('routes a passive from the actual class start and reports its point cost', () => {
    const result = materializePlan(base, { ...data, tree: routeTree }, ['node-a']);
    assert.equal(result.complete, true);
    assert.equal(result.route?.passive, 1);
    assert.deepEqual((result.candidate?.tree as { allocatedNodeIds: string[] }).allocatedNodeIds, [
      'node-a',
    ]);
    assert.deepEqual(
      {
        schemaVersion: (result.candidate?.tree as { schemaVersion: number }).schemaVersion,
        allocationMode: (result.candidate?.tree as { allocationMode: number }).allocationMode,
        savedStates: (result.candidate?.tree as { savedStates: object }).savedStates,
      },
      { schemaVersion: 1, allocationMode: 0, savedStates: {} },
    );
  });

  it('preserves the passive tree envelope when applying a trial allocation', () => {
    const savedStates = {
      'Warrior|': {
        className: 'Warrior',
        ascendancy: '',
        allocatedNodeIds: ['saved-node'],
        nodeWeaponSets: {},
        attributeSelections: {},
        variantSelections: {},
        masterySelections: {},
        passivePointBudget: 10,
        ascendancyPointBudget: 8,
        weaponSetPointBudgets: { '1': 2, '2': 2, '3': 2 },
      },
    };
    const build = {
      ...base,
      tree: { ...base.tree, schemaVersion: 1 as const, allocationMode: 2 as const, savedStates },
    };
    const result = materializePlan(build, { ...data, tree: routeTree }, ['node-a']);
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    assert.equal((result.candidate?.tree as { schemaVersion: number }).schemaVersion, 1);
    assert.equal((result.candidate?.tree as { allocationMode: number }).allocationMode, 2);
    assert.deepEqual((result.candidate?.tree as { savedStates: object }).savedStates, savedStates);
  });

  it('keeps unchecked proposals visible without allocating them', () => {
    const result = materializePlan(base, { ...data, tree: routeTree }, ['node-a'], {
      selectedIds: [],
    });
    assert.equal(result.pieces[0].selected, false);
    assert.equal(result.complete, false);
    assert.equal(result.candidate, undefined);
  });

  it('uses the selected Path Seeker alternate start effect for the downstream route', () => {
    const tree = {
      ...routeTree,
      classes: [
        {
          name: 'Warrior',
          treeIndex: 6,
          startNodeId: 'warrior-start',
          baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 },
          ascendancies: [],
        },
        {
          name: 'Ranger',
          treeIndex: 2,
          startNodeId: 'ranger-start',
          baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 },
          ascendancies: [{ id: 'Ranger3', name: 'Pathfinder' }],
        },
        {
          name: 'Sorceress',
          treeIndex: 7,
          startNodeId: 'sorceress-start',
          baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 },
          ascendancies: [],
        },
      ],
      ascendancies: { Ranger3: { id: 'Ranger3', name: 'Pathfinder', className: 'Ranger' } },
      classStartNodeIds: {
        Warrior: 'warrior-start',
        Ranger: 'ranger-start',
        Sorceress: 'sorceress-start',
      },
      ascendancyStartNodeIds: { Ranger3: 'pathfinder-start' },
      nodes: {
        'warrior-start': {
          id: 'warrior-start',
          sourceId: 'warrior-start',
          name: 'Warrior Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: ['goal'],
          type: 'classStart',
          classStartIndexes: [6],
        },
        'ranger-start': {
          id: 'ranger-start',
          sourceId: 'ranger-start',
          name: 'Ranger Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: [],
          type: 'classStart',
          classStartIndexes: [2],
        },
        'sorceress-start': {
          id: 'sorceress-start',
          sourceId: 'sorceress-start',
          name: 'Sorceress Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: ['goal-sorceress'],
          type: 'classStart',
          classStartIndexes: [7],
        },
        'pathfinder-start': {
          id: 'pathfinder-start',
          sourceId: 'pathfinder-start',
          name: 'Pathfinder Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: ['16433'],
          type: 'ascendancyStart',
          ascendancyId: 'Ranger3',
        },
        '16433': {
          id: '16433',
          sourceId: 'PathFinderChoice',
          name: 'Path Seeker',
          stats: [],
          x: 1,
          y: 0,
          group: '1',
          orbit: 1,
          orbitIndex: 0,
          links: ['pathfinder-start'],
          type: 'variant',
          ascendancyId: 'Ranger3',
          multipleChoiceParent: 'path-seeker',
          variantEffects: [
            {
              effectId: 12795,
              stats: ["Can Allocate Passive Skills from the Sorceress's starting point"],
            },
            {
              effectId: 57253,
              stats: ["Can Allocate Passive Skills from the Warrior's starting point"],
            },
          ],
        },
        goal: {
          id: 'goal',
          sourceId: 'goal',
          name: 'Alternate route target',
          stats: [],
          x: 1,
          y: 0,
          group: '1',
          orbit: 1,
          orbitIndex: 0,
          links: ['warrior-start'],
          type: 'notable',
        },
        'goal-sorceress': {
          id: 'goal-sorceress',
          sourceId: 'goal-sorceress',
          name: 'Sorceress route target',
          stats: [],
          x: 1,
          y: 0,
          group: '1',
          orbit: 1,
          orbitIndex: 0,
          links: ['sorceress-start'],
          type: 'notable',
        },
      },
      classNodeOverrides: {},
    };
    const ranger = {
      ...base,
      className: 'Ranger',
      ascendancy: 'Pathfinder',
      level: 10,
      tree: { ...base.tree, className: 'Ranger', ascendancy: 'Pathfinder' },
    };
    const result = materializePlan(ranger, { ...data, tree }, ['16433', 'goal'], {
      choices: { '16433': 57253 },
    });
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    assert.equal(result.route?.ascendancy, 1);
    assert.ok(
      (result.candidate?.tree as { allocatedNodeIds: string[] }).allocatedNodeIds.includes('goal'),
    );
    const sorceressRoute = materializePlan(ranger, { ...data, tree }, ['16433', 'goal-sorceress'], {
      choices: { '16433': 12795 },
    });
    assert.equal(sorceressRoute.complete, true, JSON.stringify(sorceressRoute.rejected));
    assert.ok(
      (sorceressRoute.candidate?.tree as { allocatedNodeIds: string[] }).allocatedNodeIds.includes(
        'goal-sorceress',
      ),
    );
  });

  it('does not silently replace an occupied item slot', () => {
    const occupied = { ...base, equipment: { 'ring-one': { itemId: 'old-ring' } } };
    const result = materializePlan(occupied, data, ['ring-a']);
    assert.equal(result.complete, false);
    assert.match(result.rejected[0].reason, /explicit replacement choice/);
  });

  it('materializes the exact pinned Voltaxic Rift variant as a bow choice', () => {
    const bow = pinnedItems?.uniques?.find(
      (item) => item.name === 'Voltaxic Rift' && item.variant === 'Current',
    );
    assert.ok(bow);
    const ranger = { ...base, className: 'Ranger', level: 79, attributes: { dexterity: 200 } };
    const result = materializePlan(ranger, { ...data, catalog: pinnedItems }, [bow.id]);
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    const equipped = (
      result.candidate?.weaponSets as Record<string, Record<string, Record<string, unknown>>>
    )['1']['main-hand'];
    assert.equal(equipped.itemId, bow.id);
    assert.ok(
      result.costs.some((line) =>
        line.includes(String(bow.requirements?.dexterity) + ' dexterity'),
      ),
    );
  });

  it('keeps raw unique IDs on the unique current variant and labels that exact variant', () => {
    const current = pinnedItems?.uniques?.find(
      (item) => item.name === 'Yoke of Suffering' && item.variant === 'Current',
    );
    assert.ok(current);
    const result = materializePlan({ ...base, level: 90 }, { ...data, catalog: pinnedItems }, [
      current.id,
    ]);
    assert.equal(result.canStage, true, JSON.stringify(result.rejected));
    assert.equal(
      result.pieces.find((piece) => piece.id === current.id)?.detail?.includes('Current variant'),
      true,
    );
    const equipped = (result.candidate?.equipment as Record<string, Record<string, unknown>>)[
      'amulet'
    ];
    assert.equal(equipped.variantId, current.variantId);
  });

  it('allows a pinned unversioned unique through the raw-ID API', () => {
    const item = pinnedItems?.uniques?.find((row) => row.name === 'Widowhail');
    assert.ok(item);
    const result = materializePlan(
      { ...base, className: 'Ranger', level: 90, attributes: { dexterity: 200 } },
      { ...data, catalog: pinnedItems },
      [item.id],
    );
    assert.equal(result.canStage, true, JSON.stringify(result.rejected));
    assert.equal(result.pieces.find((piece) => piece.id === item.id)?.name, item.name);
  });

  it('does not treat a Jewel socket item as an equipment slot', () => {
    const jewelData = {
      ...data,
      catalog: {
        ...data.catalog,
        uniques: [
          ...data.catalog.uniques,
          {
            ...data.catalog.uniques[0]!,
            id: 'jewel-a',
            name: 'Test Jewel',
            itemClass: 'Jewel',
            allowedSlots: ['jewel'],
            rarity: 'Unique',
          },
        ],
      },
    };
    const result = materializePlan({ ...base, level: 90 }, jewelData, ['jewel-a']);
    assert.equal(result.canStage, false);
    assert.match(
      result.rejected.map((row) => row.reason).join(' '),
      /does not establish an equipment slot/,
    );
  });

  it('rejects historical, missing, ambiguous and non-selectable exact unique variants', () => {
    const current = pinnedItems?.uniques?.find(
      (item) => item.name === 'Yoke of Suffering' && item.variant === 'Current',
    );
    assert.ok(current && pinnedItems?.uniques && Array.isArray(current.variants));
    const old = current.variants.find((variant) => variant.id !== current.variantId);
    assert.ok(old);
    const exactOldId = `unique:${current.id}@${old.id}`;
    const historical = materializePlan({ ...base, level: 90 }, { ...data, catalog: pinnedItems }, [
      exactOldId,
    ]);
    assert.equal(historical.canStage, false);
    assert.match(historical.rejected.map((row) => row.reason).join(' '), /historical/);

    const missing = materializePlan({ ...base, level: 90 }, { ...data, catalog: pinnedItems }, [
      `unique:${current.id}@missing-variant`,
    ]);
    assert.equal(missing.canStage, false);
    assert.match(
      missing.rejected.map((row) => row.reason).join(' '),
      /missing from the pinned item catalog/,
    );

    assert.ok(current?.variantId);
    const disabledData = {
      ...data,
      catalog: {
        ...pinnedItems!,
        uniques: pinnedItems.uniques.map((item) =>
          item.id === current.id && item.variantId === current.variantId
            ? { ...item, selectable: false }
            : item,
        ),
      },
    };
    const disabled = materializePlan({ ...base, level: 90 }, disabledData, [
      `unique:${current.id}@${current.variantId}`,
    ]);
    assert.equal(disabled.canStage, false);
    assert.match(disabled.rejected.map((row) => row.reason).join(' '), /not selectable/);

    const ambiguousData = {
      ...data,
      catalog: {
        ...pinnedItems!,
        uniques: [...pinnedItems.uniques, { ...current, name: current.name + ' duplicate' }],
      },
    };
    const ambiguous = materializePlan({ ...base, level: 90 }, ambiguousData, [current.id]);
    assert.equal(ambiguous.canStage, false);
    assert.match(ambiguous.rejected.map((row) => row.reason).join(' '), /ambiguous/);
  });

  it('keeps a candidate stageable with requirement warnings while withholding complete status', () => {
    const bow = pinnedItems?.uniques?.find(
      (item) => item.name === 'Voltaxic Rift' && item.variant === 'Current',
    );
    assert.ok(bow);
    const incompleteSnapshot = { ...base, className: 'Ranger', level: undefined, equipment: {} };
    const result = materializePlan(incompleteSnapshot, { ...data, catalog: pinnedItems }, [bow.id]);
    assert.equal(result.canStage, true);
    assert.equal(result.complete, false);
    assert.ok(result.candidate);
    assert.ok(result.warnings.some((row) => /level requirement cannot be verified/.test(row)));
    assert.ok(result.warnings.some((row) => /attribute requirements are not verified/.test(row)));
  });

  it('enforces Smith’s Masterwork body-armour restriction in both proposal directions', () => {
    const dome = pinnedItems?.uniques?.find(
      (item) => item.name === 'The Brass Dome' && item.variant === 'Current',
    );
    assert.ok(dome);
    const smith = realTreeBuild('Warrior', 'Smith of Kitava', 99, 8);
    const withExistingDome = {
      ...smith,
      equipment: { 'body-armour': normalizeItemInstance(dome) },
    };
    const nodeAfterDome = materializePlan(
      withExistingDome,
      { ...data, catalog: pinnedItems, tree: pinnedTree },
      ['9988'],
    );
    assert.equal(nodeAfterDome.canStage, false, JSON.stringify(nodeAfterDome));
    assert.ok(nodeAfterDome.rejected.some((row) => /only Normal body armour/.test(row.reason)));

    const existingNode = {
      ...smith,
      tree: { ...(smith.tree as object), allocatedNodeIds: ['9988'] },
    };
    const domeAfterNode = materializePlan(
      existingNode,
      { ...data, catalog: pinnedItems, tree: pinnedTree },
      [dome.id],
      {
        itemSlots: { [dome.id]: 'body-armour' },
        replaceItemIds: [dome.id],
      },
    );
    assert.equal(domeAfterNode.canStage, false);
    assert.ok(domeAfterNode.rejected.some((row) => /only Normal body armour/.test(row.reason)));
  });

  it('validates a real bow and quiver together in main-hand-first order', () => {
    const bow = pinnedItems?.uniques?.find(
      (item) => item.name === 'Voltaxic Rift' && item.variant === 'Current',
    );
    const quiver = pinnedItems?.uniques?.find(
      (item) => item.name === "Asphyxia's Wrath" && item.variant === 'Current',
    );
    assert.ok(bow && quiver);
    const ranger = { ...base, className: 'Ranger', level: 79, attributes: { dexterity: 200 } };
    const result = materializePlan(ranger, { ...data, catalog: pinnedItems }, [quiver.id, bow.id]);
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    const hands = (
      result.candidate?.weaponSets as Record<string, Record<string, Record<string, unknown>>>
    )['1'];
    assert.equal(hands['main-hand'].itemId, bow.id);
    assert.equal(hands['off-hand'].itemId, quiver.id);
    const alone = materializePlan(ranger, { ...data, catalog: pinnedItems }, [quiver.id]);
    assert.equal(alone.complete, false);
    assert.match(alone.rejected[0].reason, /requires a bow/);
  });

  it('requires explicit selection for the Path Seeker choice and rejects stale effect IDs', () => {
    const tree = {
      ...routeTree,
      classes: [
        {
          name: 'Warrior',
          treeIndex: 6,
          startNodeId: 'warrior-start',
          baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 },
          ascendancies: [],
        },
        {
          name: 'Ranger',
          treeIndex: 2,
          startNodeId: 'ranger-start',
          baseAttributes: { strength: 0, dexterity: 0, intelligence: 0 },
          ascendancies: [{ id: 'Ranger3', name: 'Pathfinder' }],
        },
      ],
      ascendancies: { Ranger3: { id: 'Ranger3', name: 'Pathfinder', className: 'Ranger' } },
      classStartNodeIds: { Warrior: 'warrior-start', Ranger: 'ranger-start' },
      ascendancyStartNodeIds: { Ranger3: 'pathfinder-start' },
      nodes: {
        'warrior-start': {
          id: 'warrior-start',
          sourceId: 'warrior-start',
          name: 'Warrior Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: ['goal'],
          type: 'classStart',
          classStartIndexes: [6],
        },
        'ranger-start': {
          id: 'ranger-start',
          sourceId: 'ranger-start',
          name: 'Ranger Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: [],
          type: 'classStart',
          classStartIndexes: [2],
        },
        'pathfinder-start': {
          id: 'pathfinder-start',
          sourceId: 'pathfinder-start',
          name: 'Pathfinder Start',
          stats: [],
          x: 0,
          y: 0,
          group: '1',
          orbit: 0,
          orbitIndex: 0,
          links: ['16433'],
          type: 'ascendancyStart',
          ascendancyId: 'Ranger3',
        },
        '16433': {
          id: '16433',
          sourceId: 'PathFinderChoice',
          name: 'Path Seeker',
          stats: [],
          x: 1,
          y: 0,
          group: '1',
          orbit: 1,
          orbitIndex: 0,
          links: ['pathfinder-start'],
          type: 'variant',
          ascendancyId: 'Ranger3',
          multipleChoiceParent: 'path-seeker',
          variantEffects: [
            {
              effectId: 12795,
              stats: ["Can Allocate Passive Skills from the Sorceress's starting point"],
            },
            {
              effectId: 57253,
              stats: ["Can Allocate Passive Skills from the Warrior's starting point"],
            },
          ],
        },
        goal: {
          id: 'goal',
          sourceId: 'goal',
          name: 'Alternate route target',
          stats: [],
          x: 1,
          y: 0,
          group: '1',
          orbit: 1,
          orbitIndex: 0,
          links: ['warrior-start'],
          type: 'notable',
        },
      },
    };
    const ranger = {
      ...base,
      className: 'Ranger',
      ascendancy: 'Pathfinder',
      level: 10,
      tree: { ...base.tree, className: 'Ranger', ascendancy: 'Pathfinder' },
    };
    const missing = materializePlan(ranger, { ...data, tree }, ['16433']);
    assert.equal(missing.complete, false);
    assert.match(missing.rejected[0].reason, /Select one exact/);
    const stale = materializePlan(ranger, { ...data, tree }, ['16433'], {
      choices: { '16433': 99999 },
    });
    assert.equal(stale.complete, false);
    assert.match(stale.rejected[0].reason, /not present/);
  });

  it('keeps disabled saved skill groups and links out of an automatic trial', () => {
    const activeGem = {
      id: 'skill-a',
      name: 'Test Skill',
      kind: 'active',
      selectable: true,
      skillDefinitions: [],
    };
    const disabledBuild = {
      ...base,
      poe2Skills: [
        {
          groupId: 'keep-this-group',
          skillId: 'skill-a',
          weaponSet: 1,
          enabled: false,
          supports: ['support-a'],
          supportMetadata: { 'support-a': { enabled: false, socket: 1 } },
        },
      ],
    };
    const result = materializePlan(
      disabledBuild,
      {
        ...data,
        skills: {
          gems: [
            activeGem as never,
            {
              id: 'support-a',
              name: 'Test Support',
              kind: 'support',
              selectable: true,
              skillDefinitions: [],
            } as never,
          ],
          skillTypes: [],
        },
      },
      ['skill-a', 'support-a'],
    );
    assert.equal(result.complete, false);
    assert.ok(result.rejected.some((row) => /existing skill group is disabled/.test(row.reason)));
    assert.ok(result.rejected.some((row) => /saved support link is disabled/.test(row.reason)));
    assert.equal((disabledBuild.poe2Skills[0] as { groupId: string }).groupId, 'keep-this-group');
  });

  it('rejects ambiguous duplicate groups for the selected skill instead of updating one by gem ID', () => {
    const activeGem = {
      id: 'skill-a',
      name: 'Test Skill',
      kind: 'active',
      selectable: true,
      skillDefinitions: [],
    };
    const group = { groupId: 'group-a', skillId: 'skill-a', weaponSet: 1, supports: [] };
    const duplicateBuild = { ...base, poe2Skills: [group, { ...group, groupId: 'group-b' }] };
    const result = materializePlan(
      duplicateBuild,
      { ...data, skills: { gems: [activeGem as never], skillTypes: [] } },
      ['skill-a'],
    );
    assert.equal(result.complete, false);
    assert.ok(result.rejected.some((row) => /Multiple groups use this gem/.test(row.reason)));
    assert.equal((duplicateBuild.poe2Skills[0] as { groupId: string }).groupId, 'group-a');
    assert.equal((duplicateBuild.poe2Skills[1] as { groupId: string }).groupId, 'group-b');
  });

  it('preserves a real Fireball grant and validates a selected support package', () => {
    const fireball = pinnedSkills?.gems?.find(
      (gem) => gem.name === 'Fireball' && gem.kind === 'active',
    );
    const support = pinnedSkills?.gems?.find(
      (gem) => gem.name === 'Fire Penetration II' && gem.kind === 'support',
    );
    assert.ok(fireball && support);
    const grant = grantOptions(fireball)[0];
    assert.ok(grant);
    const supportPart = support.skillDefinitions.find((definition) => definition.supportRules)
      ?.statSets[0];
    const supportLevel = supportPart?.levels[0]?.level;
    assert.ok(supportLevel && supportPart);
    const proposal = (supportSocketBudget?: number) =>
      materializePlan(
        base,
        { ...data, catalog: pinnedItems, skills: pinnedSkills },
        [fireball.id, support.id],
        {
          skillId: fireball.id,
          supportIds: [support.id],
          grantKey: grant.key,
          newGroupId: 'trial-fireball',
          skillLevel: 1,
          skillQuality: 0,
          supportSocketBudget,
          supportMetadata: {
            [support.id]: { level: supportLevel, quality: 0, socket: 1, statSetId: supportPart.id },
          },
        },
      );
    const unknown = proposal();
    assert.equal(unknown.canStage, true);
    assert.equal(unknown.complete, false);
    assert.match(unknown.warnings.join(' '), /Confirm 1 free support socket on Fireball/);
    const result = proposal(1);
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    const group = (result.candidate?.poe2Skills as Array<Record<string, unknown>>).find(
      (row) => row.skillId === fireball.id,
    )!;
    assert.equal(group.groupId, 'trial-fireball');
    const edit = materializePlan(
      result.candidate!,
      { ...data, catalog: pinnedItems, skills: pinnedSkills },
      [fireball.id],
      { skillId: fireball.id, grantKey: grant.key, newGroupId: 'unrelated' },
    );
    assert.equal(
      (edit.candidate?.poe2Skills as Array<Record<string, unknown>>)[0]?.groupId,
      'trial-fireball',
    );
    assert.equal(group.skillDefinitionId, grant.definitionId);
    assert.equal(group.statSetId, grant.statSetId);
    assert.deepEqual(group.supports, [support.id]);
    assert.equal(
      (group.supportMetadata as Record<string, { level: number }>)[support.id].level,
      supportLevel,
    );
    assert.equal(
      (group.supportMetadata as Record<string, { socket: number }>)[support.id].socket,
      1,
    );
    assert.equal(result.supportChoices[0]?.maxQuality, 0);
    const invalidQuality = materializePlan(
      base,
      { ...data, catalog: pinnedItems, skills: pinnedSkills },
      [fireball.id, support.id],
      {
        skillId: fireball.id,
        supportIds: [support.id],
        grantKey: grant.key,
        skillLevel: 1,
        skillQuality: 0,
        supportMetadata: {
          [support.id]: { level: supportLevel, quality: 1, socket: 1, statSetId: supportPart.id },
        },
      },
    );
    assert.equal(invalidQuality.canStage, false);
    assert.ok(invalidQuality.rejected.some((r) => r.choice === 'quality' && r.id === support.id));
    const noSocketBudget = proposal(0);
    assert.equal(noSocketBudget.canStage, false);
    assert.ok(
      noSocketBudget.rejected.some((row) => /above the explicit budget of 0/.test(row.reason)),
    );
  });

  it('preserves a matching equipped instance and requires deliberate same-item variant replacement', () => {
    const current = {
      ...normalizeItemInstance(data.catalog.uniques[0]),
      quality: 13,
      custom: 'keep',
      sockets: [{ id: 'rune' }],
    };
    const build = { ...base, equipment: { 'ring-one': current } };
    const same = materializePlan(build, data, ['ring-a']);
    assert.deepEqual(same.candidate?.equipment, build.equipment);
    const other = { ...current, variantId: 'old' };
    const mismatch = materializePlan({ ...build, equipment: { 'ring-one': other } }, data, [
      'ring-a',
    ]);
    assert.equal(mismatch.candidate, undefined);
    assert.ok(mismatch.rejected.some((r) => r.reason.includes('explicit replacement')));
  });

  it('rejects a delivered attack on an incompatible active weapon even if its proposed gear is unchecked', () => {
    const arrow = pinnedSkills?.gems?.find(
      (skill) => skill.name === 'Lightning Arrow' && skill.kind === 'active',
    );
    assert.ok(arrow);
    const grant = grantOptions(arrow)[0];
    const staff = pinnedItems?.uniques?.find((item) => item.name === 'Pillar of the Caged God');
    assert.ok(staff);
    const build = {
      ...base,
      level: 90,
      weaponSets: { '1': { 'main-hand': normalizeItemInstance(staff) } },
    };
    const result = materializePlan(build, { ...data, skills: pinnedSkills }, [arrow.id], {
      skillId: arrow.id,
      grantKey: grant.key,
      skillLevel: 1,
      skillQuality: 0,
    });
    assert.ok(
      !result.candidate && result.rejected.some((row) => row.reason.includes('Bow')),
      JSON.stringify(result.rejected),
    );
  });

  it('requires explicit equipment replacement approval', () => {
    const occupied = { ...base, equipment: { 'ring-one': { itemId: 'old-ring' } } };
    const blocked = materializePlan(occupied, data, ['ring-a']);
    assert.equal(blocked.complete, false);
    const exact = materializePlan(occupied, data, ['ring-a'], { replaceItemIds: ['ring-a'] });
    assert.equal(exact.complete, true, JSON.stringify(exact.rejected));
  });

  it('updates only the exact requested skill group and preserves its sibling group', () => {
    const fireball = pinnedSkills?.gems?.find(
      (gem) => gem.name === 'Fireball' && gem.kind === 'active',
    );
    assert.ok(fireball);
    const grant = grantOptions(fireball)[0];
    const groups = [
      {
        groupId: 'fireball-a',
        skillId: fireball.id,
        weaponSet: 1,
        selected: false,
        level: 7,
        quality: 3,
        skillDefinitionId: grant.definitionId,
        statSetId: grant.statSetId,
        skillPart: grant.part,
        supports: [],
      },
      {
        groupId: 'fireball-b',
        skillId: fireball.id,
        weaponSet: 1,
        selected: true,
        level: 13,
        quality: 8,
        skillDefinitionId: grant.definitionId,
        statSetId: grant.statSetId,
        skillPart: grant.part,
        supports: [],
      },
    ];
    const tooLow = materializePlan(
      { ...base, poe2Skills: groups },
      { ...data, skills: pinnedSkills },
      [fireball.id],
      { skillId: fireball.id, groupId: 'fireball-a', grantKey: grant.key },
    );
    assert.ok(
      !tooLow.candidate &&
        tooLow.rejected.some((r) => r.reason.includes('requires character level 22')),
    );
    const result = materializePlan(
      { ...base, level: 90, poe2Skills: groups },
      { ...data, skills: pinnedSkills },
      [fireball.id],
      { skillId: fireball.id, groupId: 'fireball-a', grantKey: grant.key },
    );
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    const staged = result.candidate?.poe2Skills as Array<Record<string, unknown>>;
    assert.equal(staged.find((row) => row.groupId === 'fireball-a')?.level, 7);
    assert.equal(staged.find((row) => row.groupId === 'fireball-b')?.level, 13);
    assert.equal(staged.find((row) => row.groupId === 'fireball-b')?.selected, false);
  });

  it('replaces only the requested support in the exact skill group and retains other links', () => {
    const fireball = pinnedSkills?.gems?.find(
      (gem) => gem.name === 'Fireball' && gem.kind === 'active',
    );
    const oldSupport = pinnedSkills?.gems?.find(
      (gem) => gem.kind === 'support' && gem.name === 'Elemental Focus',
    );
    const retainedSupport = pinnedSkills?.gems?.find(
      (gem) => gem.kind === 'support' && gem.name === 'Fire Exposure',
    );
    const newSupport = pinnedSkills?.gems?.find(
      (gem) => gem.kind === 'support' && gem.name === 'Fire Penetration II',
    );
    assert.ok(fireball && oldSupport && retainedSupport && newSupport);
    const grant = grantOptions(fireball)[0];
    const newSupportPart = newSupport.skillDefinitions.find((definition) => definition.supportRules)
      ?.statSets[0];
    const level = newSupportPart?.levels[0]?.level;
    assert.ok(level && newSupportPart);
    const build = {
      ...base,
      poe2Skills: [
        {
          groupId: 'group-fire',
          skillId: fireball.id,
          weaponSet: 1,
          selected: true,
          skillDefinitionId: grant.definitionId,
          statSetId: grant.statSetId,
          skillPart: grant.part,
          supports: [oldSupport.id, retainedSupport.id],
          supportMetadata: {
            [oldSupport.id]: { socket: 2, enabled: true },
            [retainedSupport.id]: { socket: 5, enabled: true },
          },
        },
      ],
    };
    const result = materializePlan(
      build,
      { ...data, skills: pinnedSkills },
      [fireball.id, newSupport.id],
      {
        skillId: fireball.id,
        groupId: 'group-fire',
        replaceId: oldSupport.id,
        supportIds: [newSupport.id],
        grantKey: grant.key,
        supportMetadata: {
          [newSupport.id]: { level, quality: 0, socket: 2, statSetId: newSupportPart.id },
        },
      },
    );
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    const group = (result.candidate?.poe2Skills as Array<Record<string, unknown>>)[0];
    assert.deepEqual(group.supports, [retainedSupport.id, newSupport.id]);
    assert.equal(
      (group.supportMetadata as Record<string, { socket: number }>)[retainedSupport.id].socket,
      5,
    );
    assert.deepEqual((build.poe2Skills[0] as { supports: string[] }).supports, [
      oldSupport.id,
      retainedSupport.id,
    ]);
  });

  it('materializes normalized exact passive references and preserves their pinned effects', () => {
    const formative = materializePlan(
      realTreeBuild('Duelist', 'Master at Arms'),
      { ...data, tree: pinnedTree },
      ['passive:30726@52303'],
    );
    assert.equal(formative.complete, true, JSON.stringify(formative.rejected));
    assert.equal(formative.pieces[0].id, 'passive:30726@52303');
    assert.equal(formative.pieces[0].nodeId, '30726');
    assert.equal(formative.pieces[0].choiceId, 52303);
    assert.equal(formative.choices.find((choice) => choice.nodeId === '30726')?.selected, 52303);
    assert.deepEqual(
      (formative.candidate?.tree as { variantSelections: Record<string, number> })
        .variantSelections,
      { '30726': 52303 },
    );
    assert.equal(formative.route?.ascendancy, 2);

    const threads = materializePlan(
      realTreeBuild('Monk', 'Acolyte of Chayula'),
      { ...data, tree: pinnedTree },
      ['passive:3781@63530'],
    );
    assert.equal(threads.complete, true, JSON.stringify(threads.rejected));
    assert.equal(
      (threads.candidate?.tree as { variantSelections: Record<string, number> }).variantSelections[
        '3781'
      ],
      63530,
    );
    assert.equal(threads.route?.ascendancy, 4);
  });

  it('uses exact Path Seeker effects to validate actual alternate-start routes and costs', () => {
    const ranger = realTreeBuild('Ranger', 'Pathfinder');
    const pending = materializePlan(ranger, { ...data, tree: pinnedTree }, ['43139']);
    assert.ok(pending.travel.length > 1);
    assert.equal(pending.canStage, false);
    assert.equal(pending.candidate, undefined);
    assert.ok(pending.rejected.some((row) => row.choice === 'travel attributes'));
    const id = pending.travel[0]!.nodeId;
    const unavailable = materializePlan(ranger, { ...data, tree: pinnedTree }, ['43139'], {
      travelChoice: 'damage',
    });
    assert.equal(unavailable.canStage, false);
    const directStormbreaker = materializePlan(ranger, { ...data, tree: pinnedTree }, ['43139'], {
      travelChoice: 'dexterity',
      travelOverrides: { [id]: 'intelligence' },
    });
    const attrs = (
      directStormbreaker.candidate?.tree as { attributeSelections: Record<string, string> }
    ).attributeSelections;
    assert.equal(attrs[id], 'intelligence');
    assert.equal(attrs[pending.travel[1]!.nodeId], 'dexterity');
    assert.equal(directStormbreaker.complete, true, JSON.stringify(directStormbreaker.rejected));
    assert.equal(directStormbreaker.route?.passive, 27);
    const directHarness = materializePlan(ranger, { ...data, tree: pinnedTree }, ['12611'], {
      travelChoice: 'dexterity',
    });
    assert.equal(directHarness.complete, true, JSON.stringify(directHarness.rejected));
    assert.equal(directHarness.route?.passive, 11);
    const sorceressStart = materializePlan(
      ranger,
      { ...data, tree: pinnedTree },
      ['passive:16433@12795', '43139'],
      { travelChoice: 'intelligence' },
    );
    assert.equal(sorceressStart.complete, true, JSON.stringify(sorceressStart.rejected));
    assert.equal(
      (sorceressStart.candidate?.tree as { variantSelections: Record<string, number> })
        .variantSelections['16433'],
      12795,
    );
    assert.equal(sorceressStart.route?.ascendancy, 2);
    assert.equal(sorceressStart.route?.passive, 15);

    const warriorStart = materializePlan(
      ranger,
      { ...data, tree: pinnedTree },
      ['passive:16433@57253', '12611'],
      { travelChoice: 'strength' },
    );
    assert.equal(warriorStart.complete, true, JSON.stringify(warriorStart.rejected));
    assert.equal(
      (warriorStart.candidate?.tree as { variantSelections: Record<string, number> })
        .variantSelections['16433'],
      57253,
    );
    assert.equal(warriorStart.route?.ascendancy, 2);
    assert.equal(warriorStart.route?.passive, 11);
  });

  it('rejects malformed, stale, conflicting and class-incompatible exact passive choices', () => {
    const wrongEffect = materializePlan(
      realTreeBuild('Monk', 'Acolyte of Chayula'),
      { ...data, tree: pinnedTree },
      ['passive:3781@99999'],
    );
    assert.equal(wrongEffect.complete, false);
    assert.ok(wrongEffect.rejected.some((row) => /not present/.test(row.reason)));
    const conflict = materializePlan(
      realTreeBuild('Monk', 'Acolyte of Chayula'),
      { ...data, tree: pinnedTree },
      ['passive:3781@63530', 'passive:3781@48096'],
    );
    assert.equal(conflict.complete, false);
    assert.ok(conflict.rejected.some((row) => /Two different exact effects/.test(row.reason)));
    const mismatch = materializePlan(
      realTreeBuild('Ranger', 'Pathfinder'),
      { ...data, tree: pinnedTree },
      ['passive:30726@52303'],
    );
    assert.equal(mismatch.complete, false);
    assert.ok(mismatch.rejected.some((row) => /different class, ascendancy/.test(row.reason)));
    const malformed = materializePlan(
      realTreeBuild('Ranger', 'Pathfinder'),
      { ...data, tree: pinnedTree },
      ['passive:30726@not-an-effect'],
    );
    assert.equal(malformed.complete, false);
    assert.ok(malformed.rejected.some((row) => /normalized passive reference/.test(row.reason)));
  });

  it('rejects passive plans that exceed the real budget or try to route a mastery marker directly', () => {
    const lowBudget = materializePlan(
      realTreeBuild('Ranger', 'Pathfinder', 0, 8),
      { ...data, tree: pinnedTree },
      ['12611'],
    );
    assert.equal(lowBudget.complete, false);
    assert.ok(lowBudget.rejected.some((row) => /budget/.test(row.reason)));
    const mastery = materializePlan(
      realTreeBuild('Ranger', 'Pathfinder'),
      { ...data, tree: pinnedTree },
      ['240'],
    );
    assert.equal(mastery.complete, false);
    assert.ok(
      mastery.rejected.some((row) => /mastery marker cannot be allocated/.test(row.reason)),
    );
  });

  it('enforces the real mandatory ascendancy parent and alternative choice', () => {
    const result = materializePlan(
      realTreeBuild('Duelist', 'Master at Arms'),
      { ...data, tree: pinnedTree },
      ['37', '1718'],
    );
    assert.equal(result.complete, false);
    assert.ok(
      result.rejected.some((row) =>
        /No available shared path|more than one selected option/.test(row.reason),
      ),
    );
  });

  it('reports the pinned Smith of Kitava Masterwork and Flowing Metal costs', () => {
    const result = materializePlan(
      realTreeBuild('Warrior', 'Smith of Kitava', 99, 1),
      { ...data, tree: pinnedTree },
      ['9988', '13772'],
    );
    assert.equal(result.complete, true, JSON.stringify(result.rejected));
    assert.equal(result.route?.passive, 0);
    assert.equal(result.route?.ascendancy, 1);
    assert.ok(result.route?.nodes.includes('9988'));
    assert.ok(result.route?.nodes.includes('13772'));
  });
});

it('Manifold Master grants a free choice on each set and rejects collisions and shared overrides', () => {
  const setup = realTreeBuild('Duelist', 'Master at Arms', 12, 8);
  const fixture = { ...data, tree: pinnedTree };
  const select = (build: Parameters<typeof materializePlan>[0], ...ids: string[]) =>
    materializePlan(
      build,
      fixture,
      ids.map((id) => 'passive:' + id),
    );
  const first = select(setup, '13437');
  assert.equal(first.canStage, true, JSON.stringify(first.rejected));
  assert.ok(first.route?.nodes.includes('50042'));
  const state = first.candidate!.tree as typeof setup.tree;
  assert.deepEqual(state.nodeWeaponSets, { '13437': [1] });
  const overlap = select(first.candidate!, '32805');
  assert.equal(overlap.canStage, false);
  assert.match(JSON.stringify(overlap.rejected), /one free Weapon Mastery on weapon set 1/);
  const next = select({ ...first.candidate!, weaponSet: 2 }, '32805');
  assert.equal(next.canStage, true, JSON.stringify(next.rejected));
  assert.deepEqual((next.candidate!.tree as typeof state).nodeWeaponSets, {
    '13437': [1],
    '32805': [2],
  });
  assert.equal(next.route?.ascendancy, 0);
  const same = select({ ...next.candidate!, weaponSet: 3 }, '13437');
  assert.equal(same.canStage, true, JSON.stringify(same.rejected));
  assert.deepEqual((same.candidate!.tree as typeof state).nodeWeaponSets, {
    '13437': [1, 3],
    '32805': [2],
  });
  const all = select(
    { ...first.candidate!, weaponSet: 2, tree: { ...state, nodeWeaponSets: {} } },
    '32805',
  );
  assert.equal(all.canStage, false);
  assert.match(JSON.stringify(all.rejected), /one free Weapon Mastery/);
  const illegal = select(
    { ...first.candidate!, tree: { ...state, nodeWeaponSets: { '50042': [1] } } },
    '32805',
  );
  assert.equal(illegal.canStage, false);
  assert.match(JSON.stringify(illegal.rejected), /cannot be weapon-set assigned/);
  assert.deepEqual(state.nodeWeaponSets, { '13437': [1] });
  assert.deepEqual(setup.tree.allocatedNodeIds, []);
});
