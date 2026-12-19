import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outputPath = fileURLToPath(new URL('./phase32-reference-inputs.json', import.meta.url));

const rewardIds = [
  'act1.beira.cold-resistance', 'act1.king-in-mists.spirit', 'act1.candlemass.life',
  'act2.sisters.lightning-resistance', 'act3.blackjaw.fire-resistance', 'act3.ignagduk.spirit',
  'act4.hinekora.mana', 'act4.tawhoa.dexterity', 'act4.tawhoa.lightning-resistance',
  'act4.tasalio.intelligence', 'act4.tasalio.cold-resistance', 'act4.ngamahu.strength',
  'act4.ngamahu.fire-resistance', 'act5.mysterious-vial.life', 'act5.heart-of-the-blight.spirit',
  'endgame.vorana.elemental-resistance', 'endgame.uhtred.spirit', 'endgame.medved.life-mana',
];
const noRewards = Object.fromEntries(rewardIds.map(id => [id, 'absent']));
const noPobQuestRewards = {
  'questAct 1ClearfellBeira': false,
  'questAct 1FreythornKing In The Mists': false,
  'questAct 1Ogham ManorCandlemass': false,
  'questAct 2Spires of DesharSisters of Garukhan Shrine': false,
  'questAct 3Azak BogIgnagduk': false,
  "questAct 3Jiquani's MachinariumBlackjaw": false,
  'questAct 4Eye of HinekoraSilent Hall': false,
  'questAct 4Eye of HinekoraTribal Medicine': 'None',
  "questAct 4Halls Of The DeadTawhoa's Test": 'None',
  "questAct 4Halls Of The DeadTasalio's Test": 'None',
  "questAct 4Halls Of The DeadNgamahu's Test": 'None',
  'questAct 4Abandoned PrisonGoddess of Justice': 'None',
  'questInterlude 2Khari CrossingMolten Shrine': false,
  'questInterlude 2QimahSeven Pillars': 'None',
  'questInterlude 3Kriar VillageLythara': false,
};

// PoB2 v0.26 quest controls are configuration inputs, not implicit Companion defaults.
// Keep the legacy Companion reward IDs stable and explicitly map the two interlude rewards.
const rewardToPob = {
  'act1.beira.cold-resistance': ['questAct 1ClearfellBeira', true],
  'act1.king-in-mists.spirit': ['questAct 1FreythornKing In The Mists', true],
  'act1.candlemass.life': ['questAct 1Ogham ManorCandlemass', true],
  'act2.sisters.lightning-resistance': ['questAct 2Spires of DesharSisters of Garukhan Shrine', true],
  'act3.blackjaw.fire-resistance': ["questAct 3Jiquani's MachinariumBlackjaw", true],
  'act3.ignagduk.spirit': ['questAct 3Azak BogIgnagduk', true],
  'act4.hinekora.mana': ['questAct 4Eye of HinekoraSilent Hall', true],
  'act4.tawhoa.dexterity': ["questAct 4Halls Of The DeadTawhoa's Test", '+5 to Dexterity'],
  'act4.tawhoa.lightning-resistance': ["questAct 4Halls Of The DeadTawhoa's Test", '+5% to Lightning Resistance'],
  'act4.tasalio.intelligence': ["questAct 4Halls Of The DeadTasalio's Test", '+5 to Intelligence'],
  'act4.tasalio.cold-resistance': ["questAct 4Halls Of The DeadTasalio's Test", '+5% to Cold Resistance'],
  'act4.ngamahu.strength': ["questAct 4Halls Of The DeadNgamahu's Test", '+5 to Strength'],
  'act4.ngamahu.fire-resistance': ["questAct 4Halls Of The DeadNgamahu's Test", '+5% to Fire Resistance'],
  'act5.mysterious-vial.life': ['questInterlude 2Khari CrossingMolten Shrine', true],
  'act5.heart-of-the-blight.spirit': ['questInterlude 3Kriar VillageLythara', true],
};

const classes = {
  Ranger: { classInternalId: 2, startNode: '50459' },
  Sorceress: { classInternalId: 7, startNode: '54447' },
  Warrior: { classInternalId: 6, startNode: '47175' },
};
const pinnedItems = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8'));
const pinnedSkills = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', import.meta.url), 'utf8'));
const itemBase = name => {
  const base = pinnedItems.bases.find(row => row.name === name);
  if (!base) throw new Error(`Missing pinned PoE2 item base ${name}.`);
  return base;
};
const gem = name => {
  const row = pinnedSkills.gems.find(entry => entry.name === name && entry.selectable);
  if (!row) throw new Error(`Missing selectable pinned PoE2 gem ${name}.`);
  return row;
};
const gemById = id => {
  const row = pinnedSkills.gems.find(entry => entry.id === id && entry.selectable);
  if (!row) throw new Error(`Missing selectable pinned PoE2 gem ${id}.`);
  return row;
};
const rawItem = (id, name, base, explicit = [], rarity = 'RARE') =>
  `<Item id="${id}">Rarity: ${rarity}\n${name}\n${base}\nItem Level: 1\nImplicits: 0${explicit.length ? `\n${explicit.join('\n')}` : ''}</Item>`;
const groupXml = (gemId, level, supports = [], options = {}) => {
  const active = options.active !== false;
  const gemXml = (id, gemLevel, enabled = true) =>
    `<Gem gemId="${id}" level="${gemLevel}" quality="0" enabled="${enabled}"/>`;
  return `<Skill enabled="${active}" set1="true" set2="false" mainActiveSkill="1">` +
    gemXml(gemId, level, active) + supports.map(support => gemXml(support.id, support.level, support.enabled !== false)).join('') +
    `</Skill>`;
};
const companionGroup = (id, level, supports = [], options = {}) => ({
  groupId: options.groupId ?? `${id}-${level}`,
  name: options.name ?? id,
  skillId: id,
  level,
  quality: 0,
  supports: supports.map(support => support.id),
  selected: options.selected ?? true,
  weaponSet: 1,
  skillPart: 1,
  enabled: options.enabled ?? true,
  supportMetadata: Object.fromEntries(supports.map(support => [support.id, {
    level: support.level, quality: 0, enabled: support.enabled !== false,
  }])),
});
const companionItem = (name, displayName, explicit = [], slot) => {
  const base = itemBase(name);
  return [slot, {
    itemId: base.id,
    baseId: base.id,
    baseType: base.name,
    itemClass: base.itemClass,
    name: displayName,
    rarity: 'Rare',
    requirements: base.requirements,
    explicit,
  }];
};
const weaponXml = (id, displayName, baseName, explicit = []) =>
  rawItem(id, displayName, baseName, explicit);
const itemSetXml = (weaponSet, slots) =>
  `<ItemSet id="1" weaponSet="${weaponSet}">${slots.map(([name, id]) =>
    `<Slot name="${name}" itemId="${id}" active="true"/>`).join('')}</ItemSet>`;

function rewardsWith(overrides = {}) {
  return { ...noRewards, ...overrides };
}

function pobRewardsFor(rewards) {
  const inputs = { ...noPobQuestRewards };
  for (const [rewardId, status] of Object.entries(rewards)) {
    if (status !== 'present') continue;
    const mapping = rewardToPob[rewardId];
    if (!mapping) continue; // Endgame bonuses have no matching PoB2 quest control.
    inputs[mapping[0]] = mapping[1];
  }
  return inputs;
}

function xmlFor(className, level, settings = {}) {
  const { classInternalId, startNode } = classes[className];
  const resistancePenalty = settings.resistancePenalty ?? 0;
  const pobQuestRewards = settings.pobQuestRewards ?? noPobQuestRewards;
  const questInputs = Object.entries(pobQuestRewards).map(([name, value]) => {
    const attribute = typeof value === 'boolean' ? `boolean="${value}"` : `string="${value}"`;
    return `<Input name="${name}" ${attribute}/>`;
  }).join('');
  const configInputs = Object.entries(settings.configInputs ?? {}).map(([name, value]) =>
    `<Input name="${name}" number="${value}"/>`).join('');
  const nodes = [startNode, ...(settings.passiveNodeIds ?? [])].join(',');
  const skillGroups = settings.skillXml ?? '';
  const items = settings.itemXml ?? '';
  const itemSet = settings.itemSetXml ?? '';
  return `<?xml version="1.0" encoding="UTF-8"?>` +
    `<PathOfBuilding2>` +
    `<Build level="${level}" characterLevelAutoMode="false" className="${className}" ` +
    `ascendClassName="None" targetVersion="0_1" mainSocketGroup="1"/>` +
    `<Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="${classInternalId}" ` +
    `ascendancyInternalId="" nodes="${nodes}"/></Tree>` +
    `<Skills activeSkillSet="1"><SkillSet id="1">${skillGroups}</SkillSet></Skills>` +
    `<Items activeItemSet="1" weaponSet="1">${items}${itemSet}</Items>` +
    `<Config activeConfigSet="1"><ConfigSet id="1">` +
    `<Input name="resistancePenalty" number="${resistancePenalty}"/>` +
    `<Input name="enemyFireResist" number="0"/><Input name="enemyColdResist" number="0"/>` +
    `<Input name="enemyLightningResist" number="0"/><Input name="enemyChaosResist" number="0"/>` +
    configInputs + questInputs +
    `</ConfigSet></Config></PathOfBuilding2>`;
}

function characterFixture(id, className, level, options = {}) {
  const startNode = classes[className].startNode;
  const rewards = rewardsWith(options.rewards);
  const pobQuestRewards = pobRewardsFor(rewards);
  const resistancePenalty = options.resistancePenalty ?? 0;
  const campaignDescription = Object.entries(rewards)
    .filter(([, status]) => status === 'present')
    .map(([rewardId]) => rewardId);
  const companionBuild = {
    className,
    level,
    weaponSet: 1,
    tree: {
      allocatedNodeIds: [startNode],
      className,
      pointBudget: Math.max(level - 1, 0),
      unspentPoints: Math.max(level - 1, 0),
      pointBudgetProvenance: 'controlled-level-only',
    },
    poe2Skills: [],
    weaponSets: { '1': {}, '2': {} },
    equipment: {},
    calculation: { resistancePenalty, campaignRewards: rewards },
  };
  return {
    id,
    context: {
      className,
      level,
      passiveStartNode: startNode,
      allocatedPassives: [startNode],
      availableUnspentPassivePoints: Math.max(level - 1, 0),
      weaponSet: 1,
      selectedSkillGroup: null,
      resistancePenalty,
      campaignRewards: campaignDescription.length
        ? `All 18 states explicit; present: ${campaignDescription.join(', ')}.`
        : 'All 18 supported reward states explicitly absent; no reward modifiers are part of this controlled character input.',
      pobQuestRewards,
      encounter: 'No enemy or incoming-hit input; only player-owned progression and defensive ratings are compared.',
    },
    companionBuild,
    pobQuestInputs: pobQuestRewards,
    referenceXml: xmlFor(className, level, { resistancePenalty, pobQuestRewards }),
  };
}

const allRewards = {
  'act1.beira.cold-resistance': 'present',
  'act1.king-in-mists.spirit': 'present',
  'act1.candlemass.life': 'present',
  'act2.sisters.lightning-resistance': 'present',
  'act3.blackjaw.fire-resistance': 'present',
  'act3.ignagduk.spirit': 'present',
  'act4.hinekora.mana': 'present',
  'act4.tawhoa.lightning-resistance': 'present',
  'act4.tasalio.cold-resistance': 'present',
  'act4.ngamahu.strength': 'present',
  'act5.mysterious-vial.life': 'present',
  'act5.heart-of-the-blight.spirit': 'present',
};

const noPenaltyEnemy = {
  enemyLevel: 1,
  enemyArmour: 0,
  enemyEvasion: 250,
  enemyDistance: 40,
  enemyFirePen: 0,
  enemyColdPen: 0,
  enemyLightningPen: 0,
  enemyChaosPen: 0,
  enemyFireResist: 0,
  enemyColdResist: 0,
  enemyLightningResist: 0,
  enemyChaosResist: 0,
};
const skewer = gem('Skewer');
const powerSiphon = gem('Power Siphon');
const heavySwing = gem('Heavy Swing');
const deliberation = gem('Deliberation');
const heraldOfAsh = gemById('Metadata/Items/Gems/SkillGemHeraldOfAsh');
const shortSword = itemBase('Shortsword');
const localSkewerRolls = [
  'Adds 2 to 5 Physical Damage',
  'Adds 2 to 4 Fire Damage',
  '45% increased Physical Damage',
  '6% increased Attack Speed',
  '14% increased Critical Hit Chance',
  '+18 to Accuracy Rating',
];

function realFixture({
  id, className, level, activeGem, activeLevel = 1, supports = [],
  extraGroups = [], passiveNodeIds = [], items = [], enemy = {}, incomingHits = [],
  campaignRewards = noRewards, additionalPobRewards = {}, itemSet = 1, buildOverride = {},
}) {
  const startNode = classes[className].startNode;
  const pobQuestRewards = pobRewardsFor(campaignRewards);
  const pobInputs = { ...pobQuestRewards, ...additionalPobRewards };
  const skillGroups = [
    { gem: activeGem, level: activeLevel, supports, selected: true, enabled: true },
    ...extraGroups,
  ];
  const skillXml = skillGroups.map(group => groupXml(group.gem.id, group.level, group.supports ?? [], {
    active: group.enabled !== false,
  })).join('');
  const companionSkills = [companionGroup(activeGem.id, activeLevel, supports, {
    groupId: `${id}:main`, name: activeGem.name, selected: true,
  }), ...extraGroups.map((group, index) => companionGroup(group.gem.id, group.level, group.supports ?? [], {
    groupId: `${id}:extra:${index}`, name: group.gem.name,
    selected: false, enabled: group.enabled !== false,
  }))];
  const itemXml = items.map((row, index) => row.xml ?? rawItem(index + 1, row.item.name, row.baseName, row.item.explicit ?? [])).join('');
  const itemSlots = items.flatMap((row, index) => row.slotName ? [[row.slotName, index + 1]] : []);
  const weaponItem = items.find(row => row.slot === 'main-hand')?.item;
  const equipment = Object.fromEntries(items.filter(row => row.slot !== 'main-hand').map(row => [row.slot, row.item]));
  const tree = {
    schemaVersion: 1,
    className,
    ascendancy: 'None',
    allocatedNodeIds: [startNode, ...passiveNodeIds],
    nodeWeaponSets: {},
    attributeSelections: {},
    variantSelections: {},
    masterySelections: {},
    passivePointBudget: Math.max(0, level - 1),
    ascendancyPointBudget: 0,
    weaponSetPointBudgets: { '1': Math.max(0, level - 1), '2': Math.max(0, level - 1), '3': 0 },
    pointBudgetProvenance: 'verified',
  };
  const rewards = rewardsWith(campaignRewards);
  const companionBuild = {
    className,
    level,
    weaponSet: itemSet,
    tree,
    poe2Skills: companionSkills,
    weaponSets: { '1': weaponItem ? { 'main-hand': weaponItem } : {}, '2': {}, '3': {} },
    equipment,
    calculation: {
      resistancePenalty: 0,
      campaignRewards: rewards,
      enemy: {
        ...enemy,
        ...(enemy.enemyEvasion !== undefined ? { evasion: enemy.enemyEvasion } : {}),
        ...(enemy.enemyAccuracy !== undefined ? { accuracy: enemy.enemyAccuracy } :
          incomingHits.length && incomingHits.every(hit => hit.enemyAccuracy === incomingHits[0].enemyAccuracy)
            ? { accuracy: incomingHits[0].enemyAccuracy } : {}),
        resistances: Object.fromEntries(['fire', 'cold', 'lightning', 'chaos']
          .filter(type => enemy[`${type}Resistance`] !== undefined)
          .map(type => [type, enemy[`${type}Resistance`]])),
      },
    },
    ...buildOverride,
  };
  const configInputs = { ...noPenaltyEnemy, ...Object.fromEntries(Object.entries(enemy).map(([key, value]) => {
    const configName = key === 'distanceMeters' ? 'enemyDistance' : key;
    return [configName, configName === 'enemyDistance' ? Number(value) * 10 : value];
  })) };
  const campaignDescription = Object.entries(rewards).filter(([, status]) => status === 'present').map(([key]) => key);
  return {
    id,
    context: {
      className,
      level,
      passiveStartNode: startNode,
      allocatedPassives: [startNode, ...passiveNodeIds],
      passivePointBudget: tree.passivePointBudget,
      pointBudgetProvenance: tree.pointBudgetProvenance,
      weaponSet: itemSet,
      selectedSkillGroup: activeGem.id,
      selectedSkillLevel: activeLevel,
      selectedSupportIds: supports.map(row => row.id),
      equippedItems: items.map(row => ({ slot: row.slot, baseId: row.item.baseId, rolls: row.item.explicit ?? [] })),
      resistancePenalty: 0,
      campaignRewards: campaignDescription.length
        ? `All 18 states explicit; present: ${campaignDescription.join(', ')}.`
        : 'All 18 supported reward states explicitly absent.',
      pobQuestRewards: pobInputs,
      enemy,
      incomingHits,
      itemRollSemantics: 'Raw PoB2 item text contains the exact sampled rolls; the Companion form uses the same explicit values on an unrolled pinned base unless a case explicitly compares its already-rolled equivalent.',
    },
    companionBuild,
    ...(incomingHits.length ? { incomingHits } : {}),
    pobQuestInputs: pobInputs,
    referenceXml: xmlFor(className, level, {
      resistancePenalty: 0,
      pobQuestRewards: pobInputs,
      configInputs,
      passiveNodeIds,
      skillXml,
      itemXml: itemXml + itemSetXml(itemSet, itemSlots),
    }),
  };
}

const plainSword = {
  slot: 'main-hand', slotName: 'Weapon 1', baseName: 'Shortsword',
  item: companionItem('Shortsword', 'Plain Shortsword', [], 'main-hand')[1],
};
const fullSword = {
  slot: 'main-hand', slotName: 'Weapon 1', baseName: 'Shortsword',
  item: companionItem('Shortsword', 'Iron Edge', localSkewerRolls, 'main-hand')[1],
};
const globalRing = {
  slot: 'ring-one', slotName: 'Ring 1', baseName: 'Amethyst Ring',
  item: companionItem('Amethyst Ring', 'Corrupted Amethyst Ring', ['25% increased Damage'], 'ring-one')[1],
};
const globalRing30 = {
  slot: 'ring-one', slotName: 'Ring 1', baseName: 'Amethyst Ring',
  item: companionItem('Amethyst Ring', 'Corrupted Amethyst Ring', ['30% increased Damage'], 'ring-one')[1],
};
const skewerSupport = [{ id: heavySwing.id, level: 1 }];
const spellSupport = [{ id: deliberation.id, level: 1 }];
const skillEnemy = {
  ...noPenaltyEnemy,
  enemyFireResist: 20,
  enemyColdResist: 10,
  enemyLightningResist: 25,
  enemyChaosResist: 15,
  enemyEvasion: 250,
  distanceMeters: 4,
  fireResistance: 20,
  coldResistance: 10,
  lightningResistance: 25,
  chaosResistance: 15,
};

const realFixtures = [
  realFixture({
    id: 'real-attack-skewer-local-rolls-and-heavy-swing', className: 'Warrior', level: 3,
    activeGem: skewer, activeLevel: 2, supports: skewerSupport, passiveNodeIds: ['38646'],
    items: [
      { ...fullSword, xml: weaponXml(1, 'Iron Edge', 'Shortsword', localSkewerRolls) },
      { ...globalRing, xml: rawItem(2, 'Corrupted Amethyst Ring', 'Amethyst Ring', ['25% increased Damage']) },
    ],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-attack-skewer-local-rolls-no-support', className: 'Warrior', level: 3,
    activeGem: skewer, activeLevel: 2, passiveNodeIds: ['38646'],
    items: [
      { ...fullSword, xml: weaponXml(1, 'Iron Edge', 'Shortsword', localSkewerRolls) },
      { ...globalRing, xml: rawItem(2, 'Corrupted Amethyst Ring', 'Amethyst Ring', ['25% increased Damage']) },
    ],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-attack-skewer-global-damage-30', className: 'Warrior', level: 3,
    activeGem: skewer, activeLevel: 2, passiveNodeIds: ['38646'],
    items: [
      { ...fullSword, xml: weaponXml(1, 'Iron Edge', 'Shortsword', localSkewerRolls) },
      { ...globalRing30, xml: rawItem(2, 'Corrupted Amethyst Ring', 'Amethyst Ring', ['30% increased Damage']) },
    ],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-attack-skewer-passive-armour-node', className: 'Warrior', level: 3,
    activeGem: skewer, activeLevel: 2, passiveNodeIds: ['38646'],
    items: [{ ...plainSword, xml: weaponXml(1, 'Plain Shortsword', 'Shortsword') }],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-attack-skewer-level-one-plain-sword', className: 'Warrior', level: 1,
    activeGem: skewer, activeLevel: 1,
    items: [{ ...plainSword, xml: weaponXml(1, 'Plain Shortsword', 'Shortsword') }],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-attack-skewer-level-two-plain-sword', className: 'Warrior', level: 3,
    activeGem: skewer, activeLevel: 2,
    items: [{ ...plainSword, xml: weaponXml(1, 'Plain Shortsword', 'Shortsword') }],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-attack-skewer-level-one-at-level-three', className: 'Warrior', level: 3,
    activeGem: skewer, activeLevel: 1,
    items: [{ ...plainSword, xml: weaponXml(1, 'Plain Shortsword', 'Shortsword') }],
    enemy: skillEnemy,
  }),
  realFixture({
    id: 'real-spell-power-siphon-level-one-deliberation', className: 'Sorceress', level: 1,
    activeGem: powerSiphon, activeLevel: 1, supports: spellSupport,
    enemy: {
      enemyLevel: 1, enemyArmour: 0, enemyEvasion: 0, enemyDistance: 0,
      enemyFireResist: 0, enemyColdResist: 0, enemyLightningResist: 0, enemyChaosResist: 0,
      fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
    },
  }),
  realFixture({
    id: 'real-spell-power-siphon-level-one-plain', className: 'Sorceress', level: 1,
    activeGem: powerSiphon, activeLevel: 1,
    enemy: {
      enemyLevel: 1, enemyArmour: 0, enemyEvasion: 0, enemyDistance: 0,
      enemyFireResist: 0, enemyColdResist: 0, enemyLightningResist: 0, enemyChaosResist: 0,
      enemyFirePen: 0, enemyColdPen: 0, enemyLightningPen: 0, enemyChaosPen: 0,
      fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
    },
  }),
  realFixture({
    id: 'real-spell-power-siphon-level-two', className: 'Sorceress', level: 3,
    activeGem: powerSiphon, activeLevel: 2,
    enemy: {
      enemyLevel: 1, enemyArmour: 0, enemyEvasion: 0, enemyDistance: 0,
      enemyFireResist: 0, enemyColdResist: 0, enemyLightningResist: 0, enemyChaosResist: 0,
      fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
    },
  }),
  realFixture({
    id: 'real-spell-power-siphon-level-one-at-level-three', className: 'Sorceress', level: 3,
    activeGem: powerSiphon, activeLevel: 1,
    enemy: {
      enemyLevel: 1, enemyArmour: 0, enemyEvasion: 0, enemyDistance: 0,
      enemyFireResist: 0, enemyColdResist: 0, enemyLightningResist: 0, enemyChaosResist: 0,
      fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
    },
  }),
  ...[
    ['physical', 'Adds 2 to 5 Physical Damage'],
    ['fire', 'Adds 2 to 4 Fire Damage'],
    ['cold', 'Adds 2 to 4 Cold Damage'],
    ['lightning', 'Adds 1 to 5 Lightning Damage'],
    ['chaos', 'Adds 9 to 15 Chaos Damage'],
  ].map(([type, line]) => {
    const sword = {
      slot: 'main-hand', slotName: 'Weapon 1', baseName: 'Shortsword',
      item: companionItem('Shortsword', `${type} roll Shortsword`, [line], 'main-hand')[1],
    };
    return realFixture({
      id: `real-weapon-local-${type}-damage`, className: 'Warrior', level: 1,
      activeGem: skewer, activeLevel: 1,
      items: [{ ...sword, xml: weaponXml(1, `${type} roll Shortsword`, 'Shortsword', [line]) }],
      enemy: { ...skillEnemy, enemyArmour: 0, enemyEvasion: 0, distanceMeters: 0,
        fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0,
        enemyFireResist: 0, enemyColdResist: 0, enemyLightningResist: 0, enemyChaosResist: 0 },
    });
  }),
  realFixture({
    id: 'real-geared-armour-evasion-energy-shield-and-hits', className: 'Warrior', level: 10,
    activeGem: skewer, activeLevel: 1, passiveNodeIds: ['38646'],
    items: [
      { slot: 'helmet', slotName: 'Helmet', baseName: 'Rusted Greathelm', item: companionItem('Rusted Greathelm', 'Stout Greathelm', ['+30 to maximum Life', '+10% to Fire Resistance'], 'helmet')[1] },
      { slot: 'boots', slotName: 'Boots', baseName: 'Rawhide Boots', item: companionItem('Rawhide Boots', 'Evasive Boots', ['20% increased Evasion', '+15% to Cold Resistance'], 'boots')[1] },
      { slot: 'body-armour', slotName: 'Body Armour', baseName: 'Pilgrim Vestments', item: companionItem('Pilgrim Vestments', 'Pilgrim Vestments', ['20% increased Armour', '20% increased Energy Shield', '+10% to Lightning Resistance'], 'body-armour')[1] },
      { ...plainSword, xml: weaponXml(4, 'Plain Shortsword', 'Shortsword') },
    ].map((row, index) => row.xml ? row : { ...row, xml: rawItem(index + 1, row.item.name, row.baseName, row.item.explicit) }),
    enemy: { ...noPenaltyEnemy, enemyEvasion: 0, enemyDistance: 0,
      enemyFireResist: 0, enemyColdResist: 0, enemyLightningResist: 0, enemyChaosResist: 0,
      fireResistance: 0, coldResistance: 0, lightningResistance: 0, chaosResistance: 0 },
    incomingHits: [
      { id: 'physical-100', damageType: 'Physical', amount: 100, enemyAccuracy: 100 },
      { id: 'physical-1000', damageType: 'Physical', amount: 1000, enemyAccuracy: 100 },
      { id: 'fire-100', damageType: 'Fire', amount: 100, enemyAccuracy: 100 },
    ],
  }),
  realFixture({
    id: 'real-spirit-herald-of-ash-with-three-rewards', className: 'Warrior', level: 50,
    activeGem: skewer, activeLevel: 1,
    extraGroups: [{ gem: heraldOfAsh, level: 1, supports: [], enabled: true }],
    items: [{ ...plainSword, xml: weaponXml(1, 'Plain Shortsword', 'Shortsword') }],
    campaignRewards: {
      'act1.king-in-mists.spirit': 'present',
      'act3.ignagduk.spirit': 'present',
      'act5.heart-of-the-blight.spirit': 'present',
    },
    enemy: { ...skillEnemy, enemyEvasion: 0, distanceMeters: 0, fireResistance: 0, coldResistance: 0,
      lightningResistance: 0, chaosResistance: 0 },
  }),
];

const document = {
  schemaVersion: 1,
  id: 'poe2-phase32-reference-driven-inputs',
  targetPatch: 'poe2-1.0.0-hotfix9',
  sourceIdentity: {
    gameData: 'RePoE 1.0.0.2.8 / 5fd57bd592f1d08a9768e3283aa14ba7fbc71511',
    tree: 'GGG 1.0.0 / 73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18',
    externalReference: 'PoB2 v0.26.0 / 3d6df1a6600976d50131baa5698e606f31e51db5',
  },
  evidenceBoundary: 'Controlled, source-pinned PoB2 reference inputs. PoB2 is executed only by capture.py; these fixtures are never production inputs.',
  fixtures: [
    characterFixture('ranger-level-1', 'Ranger', 1),
    characterFixture('ranger-level-2', 'Ranger', 2),
    characterFixture('ranger-level-80', 'Ranger', 80),
    characterFixture('ranger-level-100', 'Ranger', 100),
    characterFixture('warrior-level-1', 'Warrior', 1),
    characterFixture('warrior-level-80', 'Warrior', 80),
    characterFixture('sorceress-level-1', 'Sorceress', 1),
    characterFixture('ranger-strength-reward-only', 'Ranger', 1, {
      rewards: { 'act4.ngamahu.strength': 'present' },
    }),
    characterFixture('ranger-dexterity-reward-only', 'Ranger', 1, {
      rewards: { 'act4.tawhoa.dexterity': 'present' },
    }),
    characterFixture('sorceress-intelligence-reward-only', 'Sorceress', 1, {
      rewards: { 'act4.tasalio.intelligence': 'present' },
    }),
    characterFixture('ranger-campaign-rewards-endgame-penalty', 'Ranger', 80, {
      rewards: allRewards,
      resistancePenalty: -60,
    }),
    ...realFixtures,
  ],
};

writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`);
console.log(`Wrote ${document.fixtures.length} controlled PoB2 inputs to ${outputPath}`);
