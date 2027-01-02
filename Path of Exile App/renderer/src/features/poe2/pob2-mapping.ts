import { validatedRollSource } from './interop/roll-edit.ts';
import type { ItemCatalogData } from './items-types.ts';
import { sameRecord } from './interop/reimport.ts';
import type { Build } from './platform.ts';
import type { Poe2CalculationData } from './calculations-adapter.ts';
import { availableEquipmentSlots, EQUIPMENT_SLOTS, getEquippedItem, normalizeCharacterIdentity, type Poe2CharacterClass } from './character-model.ts';
import { importPob } from './interop/guidance.ts';
import { preserveInactiveSource } from './interop/source-merge.ts';
import { ascendancyId, indexTree, rootsFor, validateTreeSnapshot } from './tree-model.ts';
import type { Poe2TreeData, TreeSnapshot, WeaponSetId } from './tree-types.ts';

type Row = Record<string, unknown>;
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.map(object) : [];
const integerBudget = (value: unknown, fallback: number) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 500 ? value : fallback;
const attributesForSnapshot = (value: unknown) => object(value) as Record<string, 'strength' | 'dexterity' | 'intelligence'>;
const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]!));
const attr = (name: string, value: unknown) => ` ${name}="${escape(value)}"`;
const element = (name: string, attributes: Row, children = '') => `<${name}${Object.entries(attributes).map(([key, value]) => attr(key, value)).join('')}>${children}</${name}>`;
const textLines = (value: unknown): string[] => Array.isArray(value) ? value.flatMap(line => typeof line === 'string' ? [line] : typeof object(line).text === 'string' ? [String(object(line).text)] : []) : [];
const sourceAttributes = (source: Element | null | undefined, controlled: readonly string[]): Row => {
  const result: Row = {};
  if (!source) return result;
  for (const attribute of Array.from(source.attributes)) {
    if (!controlled.includes(attribute.name) && /^[A-Za-z_][\w.-]{0,63}$/.test(attribute.name)) result[attribute.name] = attribute.value;
  }
  return result;
};
const serialize = (node: Node) => new XMLSerializer().serializeToString(node);

export function mapPob2Build(build: Build, data: Poe2CalculationData, context: { weaponSet: 1 | 2; resistancePenalty: number; enemyResistance: number }) {
  const omissions: string[] = [];
  const classes = rows(object(data.characters).classes) as unknown as Poe2CharacterClass[];
  const identity = normalizeCharacterIdentity(build, classes);
  if (build.className !== undefined && build.className !== identity.className) throw Error('Invalid character class; export cannot choose a replacement.');
  if (build.level !== undefined && build.level !== identity.level) throw Error('Invalid character level; export cannot choose a replacement.');
  if (build.weaponSet !== undefined && ![1, 2].includes(Number(build.weaponSet))) throw Error('The active weapon set is not supported by this export.');
  const character = classes.find(row => row.name === identity.className);
  if (!character) throw Error('Character class catalog unavailable.');
  const asc = character.ascendancies.find(row => row.name === identity.ascendancy);
  if (build.ascendancy && !asc) throw Error('Ascendancy is not available for the selected class.');
  const tree = object(build.tree);
  const treeData = object(data.tree);
  const nodes = object(treeData.nodes);
  const start = object(treeData.classStartNodeIds)[identity.className];
  const allocated = new Set<string>();
  if (typeof start === 'string') allocated.add(start);
  const assigned: Record<WeaponSetId, string[]> = { 1: [], 2: [], 3: [] };
  for (const id of Array.isArray(tree.allocatedNodeIds) ? tree.allocatedNodeIds : []) {
    const node = object(nodes[String(id)]);
    const numeric = String(node.id ?? '');
    if (!/^\d+$/.test(numeric)) { omissions.push(`Passive ${id} is not mapped.`); continue; }
    allocated.add(numeric);
    const sets = object(tree.nodeWeaponSets)[String(id)];
    if (Array.isArray(sets)) for (const set of [1, 2, 3] as const) {
      if (sets.includes(set)) assigned[set].push(numeric);
    }
  }
  for (const id of [...allocated]) if (object(nodes[id]).type === 'masteryMarker') {
    allocated.delete(id);
    const sourceId = String(object(nodes[id]).id ?? '');
    assigned[1] = assigned[1].filter(value => value !== sourceId);
    assigned[2] = assigned[2].filter(value => value !== sourceId);
  }
  let treeValid = true;
  if (Array.isArray(tree.allocatedNodeIds)) {
    const treeSnapshot: TreeSnapshot = {
      className: identity.className, ascendancy: identity.ascendancy, allocatedNodeIds: [...allocated],
      nodeWeaponSets: object(tree.nodeWeaponSets) as Record<string, WeaponSetId[]>,
      attributeSelections: attributesForSnapshot(tree.attributeSelections),
      variantSelections: object(tree.variantSelections) as Record<string, number>,
      masterySelections: object(tree.masterySelections) as Record<string, string>,
      passivePointBudget: integerBudget(tree.passivePointBudget, 500),
      ascendancyPointBudget: integerBudget(tree.ascendancyPointBudget, 500),
      weaponSetPointBudgets: {
        '1': integerBudget(object(tree.weaponSetPointBudgets)['1'], 500),
        '2': integerBudget(object(tree.weaponSetPointBudgets)['2'], 500),
        '3': integerBudget(object(tree.weaponSetPointBudgets)['3'], 500),
      },
      ...(tree.pointBudgetProvenance === 'verified' || tree.pointBudgetProvenance === 'manual' || tree.pointBudgetProvenance === 'unverified'
        ? { pointBudgetProvenance: tree.pointBudgetProvenance } : {}),
    };
    const snapshotData = treeData as unknown as Poe2TreeData;
    const treeErrors = validateTreeSnapshot(treeSnapshot, indexTree(snapshotData, identity.className, undefined, identity.ascendancy),
      rootsFor(snapshotData, identity.className, identity.ascendancy), character.treeIndex,
      ascendancyId(snapshotData, identity.className, identity.ascendancy));
    const blockingTreeErrors = treeSnapshot.pointBudgetProvenance === 'unverified'
      ? treeErrors.filter(error => !/exceeds its point budget/.test(error)) : treeErrors;
    if (blockingTreeErrors.length) {
      omissions.push(...blockingTreeErrors.map(error => `Tree export withheld: ${error}`));
      treeValid = false;
      allocated.clear();
      assigned[1] = [];
      assigned[2] = [];
      assigned[3] = [];
    }
    omissions.push(treeSnapshot.pointBudgetProvenance === 'unverified'
      ? 'PoB2 does not serialize point budgets; imported tree legality remains unverified.'
      : 'Point budgets are not serialized in PoB2 output.');
  }
  const sourceIdFor=(id:string)=>{const node=object(nodes[id]);const raw=String(node.id??'');return /^\d+$/.test(raw)?raw:undefined};
  const attributes=object(tree.attributeSelections),variants=object(tree.variantSelections),masteries=object(tree.masterySelections);
  const str:string[]=[],dex:string[]=[],int:string[]=[],variantXml:string[]=[],mastery:string[]=[];
  for(const [nodeId,choice] of Object.entries(attributes)){const source=sourceIdFor(nodeId),node=object(nodes[nodeId]);if(!treeValid||!source||!allocated.has(nodeId)||node.isGenericAttribute!==true){omissions.push(`Attribute ${nodeId} is not an allocated generic attribute node.`);continue}if(choice==='strength')str.push(source);else if(choice==='dexterity')dex.push(source);else if(choice==='intelligence')int.push(source);else omissions.push(`Attribute choice ${nodeId} is invalid.`)}
  for(const [nodeId,effect] of Object.entries(variants)){const source=sourceIdFor(nodeId),node=object(nodes[nodeId]),valid=rows(node.variantEffects).some(row=>row.effectId===effect);if(!treeValid||!source||!allocated.has(nodeId)||typeof effect!=='number'||!Number.isInteger(effect)||!valid){omissions.push(`Variant ${nodeId} has no verified allocated effect mapping.`);continue}variantXml.push(element('VariantOverride',{nodeId:source,effectId:effect}))}
  for(const [nodeId,effect] of Object.entries(masteries)){const source=sourceIdFor(nodeId),node=object(nodes[nodeId]),hasCluster=Array.isArray(node.links)&&node.links.some(id=>allocated.has(String(id)));if(!treeValid||!source||!hasCluster||node.isMastery!==true||!/^[0-9]+$/.test(String(effect))){omissions.push(`Mastery ${nodeId} has no verified allocated effect mapping.`);continue}mastery.push(`{${source},${effect}}`)}
  const overrides=element('Overrides',{},element('AttributeOverride',{strNodes:str.join(','),dexNodes:dex.join(','),intNodes:int.join(',')})+variantXml.join(''));
  const original = object(build.pobSource);
  const originalXml = Array.isArray(original.xml) ? original.xml.join('') : '';
  let sourceDocument: Document | undefined;
  let originalBuild: Build | undefined;
  if (typeof DOMParser !== 'undefined' && originalXml) {
    try {
      originalBuild = importPob(originalXml, data).build;
      sourceDocument = new DOMParser().parseFromString(originalXml, 'application/xml');
    } catch { omissions.push('Original imported XML could not be remapped.'); }
  }
  const sourceTree = sourceDocument?.documentElement.querySelector(':scope > Tree');
  const sourceSpecIndex = Number(sourceTree?.getAttribute('activeSpec') ?? 1) - 1;
  const sourceSpecs = Array.from(sourceTree?.querySelectorAll(':scope > Spec') ?? []);
  const sourceActiveSpec = Number.isInteger(sourceSpecIndex) && sourceSpecIndex >= 0 ? sourceSpecs[sourceSpecIndex] : undefined;
  const specAttrs = {
    ...sourceAttributes(sourceActiveSpec, ['treeVersion', 'classInternalId', 'ascendancyInternalId', 'nodes', 'masteryEffects']),
    treeVersion: '1_0', classInternalId: character.treeIndex, ascendancyInternalId: asc?.id ?? '', nodes: [...allocated].join(','), masteryEffects: mastery.join(','),
  };
  const originalSkills = sourceDocument?.querySelector('Skills');
  const originalSet = [...(originalSkills?.querySelectorAll(':scope > SkillSet') ?? [])].find(el => el.getAttribute('id') === (originalSkills?.getAttribute('activeSkillSet') ?? '1'));
  const originalGroups = [...((originalSet ?? originalSkills)?.querySelectorAll(':scope > Skill') ?? [])];
  const sourceItemsParent = sourceDocument?.documentElement.querySelector(':scope > Items');
  const sourceActiveItemSet = Array.from(sourceItemsParent?.querySelectorAll(':scope > ItemSet') ?? [])
    .find(set => set.getAttribute('id') === (sourceItemsParent?.getAttribute('activeItemSet') ?? '1'));
  const sourceSkillsAttrs = sourceAttributes(originalSkills, ['activeSkillSet']);
  const sourceSkillSetAttrs = sourceAttributes(originalSet, ['id']);
  const sourceItemAttrs = sourceAttributes(sourceItemsParent, ['activeItemSet', 'weaponSet']);
  const sourceItemSetAttrs = sourceAttributes(sourceActiveItemSet, ['id', 'weaponSet']);
  const gemCatalog = new Map(rows(object(data.skills).gems).map(gem => [gem.id, gem]));
  let skillIndex: number | undefined;
  const skills: string[] = [];
  const localGroups = rows(build.poe2Skills);
  const sourceGroups = rows(originalBuild?.poe2Skills);
  const emitted = new Set<Element>();
  for (const group of localGroups) {
    const set = group.weaponSet ?? 1;
    if (set !== 1 && set !== 2) { omissions.push(`Skill ${group.name ?? group.skillId} uses an unsupported weapon set.`); continue; }
    const gem = gemCatalog.get(group.skillId);
    if (!gem) { omissions.push(`Skill ${group.skillId} is not mapped.`); continue; }
    const oldIndex = typeof group.groupId === 'string' ? /^pob-(\d+)-[12]$/.exec(group.groupId) : null;
    const oldGroup = oldIndex ? originalGroups[Number(oldIndex[1]) - 1] : undefined;
    // Keep shared source groups intact even if a different skill was edited.
    if (oldGroup && oldIndex && !oldGroup.querySelector('[itemId]') && !oldGroup.hasAttribute('itemId')) {
      const matches = (row: Row) => row.groupId === 'pob-' + oldIndex[1] + '-1' ||
        row.groupId === 'pob-' + oldIndex[1] + '-2';
      const siblings = localGroups.filter(matches);
      if (sameRecord(sourceGroups.filter(matches), siblings)) {
        if (!emitted.has(oldGroup)) {
          emitted.add(oldGroup);
          if (siblings.some(row => row.weaponSet === context.weaponSet && row.selected === true))
            skillIndex = skills.length + 1;
          skills.push(serialize(oldGroup));
        }
        continue;
      }
    }
    const oldGems = Array.from(oldGroup?.querySelectorAll(':scope > Gem') ?? []);
    const gemXML = (id: unknown, level: unknown, quality: unknown, part?: unknown, enabled = true) => {
      const old = oldGems.find(g => g.getAttribute('gemId') === id);
      const attrs: Row = { ...sourceAttributes(old, ['gemId', 'level', 'quality', 'enabled', 'skillPart']), gemId: id, level, quality, enabled };
      if (part !== undefined) {
        attrs.skillPart = part;
        // PoB reads the two stat-set indexes independently. Keep an unchanged nil default.
        for (const key of ['statSetIndex', 'statSetIndexCalcs']) {
          const previous = old?.getAttribute(key);
          if (part !== 1 || (previous && previous !== 'nil')) attrs[key] = part;
        }
      }
      const state = part === undefined ? object(object(group.supportMetadata)[String(id)]) : group;
      if (typeof state.corrupted === 'boolean') attrs.corrupted = state.corrupted;
      if (typeof state.corruptLevel === 'number' && Number.isInteger(state.corruptLevel)) attrs.corruptLevel = state.corruptLevel;
      return element('Gem', attrs, Array.from(old?.children ?? []).map(serialize).join(''));
    };
    const gems = [gemXML(group.skillId, group.level ?? 1, group.quality ?? 0, group.skillPart ?? 1, group.enabled !== false)];
    for (const support of Array.isArray(group.supports) ? group.supports : []) {
      if (!gemCatalog.has(support)) { omissions.push(`Support ${support} is not mapped.`); continue; }
      const metadata = object(object(group.supportMetadata)[String(support)]);
      if (metadata.level === undefined || metadata.quality === undefined) omissions.push(`Support ${support} has unspecified level or quality; export uses defaults.`);
      gems.push(gemXML(support, metadata.level ?? 1, metadata.quality ?? 0, undefined, metadata.enabled !== false));
    }
    if (set === context.weaponSet && group.selected === true) skillIndex = skills.length + 1;
    const extraChildren = Array.from(oldGroup?.children ?? []).filter(child => child.tagName !== 'Gem').map(serialize).join('');
    const extra = sourceAttributes(oldGroup, ['enabled', 'set1', 'set2', 'mainActiveSkill', 'skillPart']);
    if (oldGroup?.hasAttribute('skillPart')) extra.skillPart = group.skillPart ?? 1;
    // A split group can carry its inactive third assignment on only one copy.
    if (oldGroup && emitted.has(oldGroup)) delete extra.set3;
    if (oldGroup) emitted.add(oldGroup);
    skills.push(element('Skill', { ...extra, enabled: group.enabled !== false, set1: set === 1,
      set2: set === 2, mainActiveSkill: 1 }, gems.join('') + extraChildren));
  }
  // One source group can feed multiple native weapon sets. Keep its exact socket
  // order, disabled or unknown links and selection while the player has not edited it.
  if (originalBuild && originalGroups.length && sameRecord(originalBuild.poe2Skills, build.poe2Skills) &&
      (originalBuild.weaponSet ?? 1) === context.weaponSet && originalGroups.every(group => !group.querySelector('[itemId]') && !group.hasAttribute('itemId'))) {
    const selected = Number(sourceDocument?.documentElement.querySelector(':scope > Build')?.getAttribute('mainSocketGroup') ?? 1);
    if (Number.isInteger(selected) && selected >= 1 && selected <= originalGroups.length) {
      skills.splice(0, skills.length, ...originalGroups.map(serialize));
      skillIndex = selected;
    }
  }
  const items: string[] = [], slots: string[] = [];
  const baseCatalog = new Map(rows(object(data.items).bases).map(base => [base.id, base]));
  for (const slot of EQUIPMENT_SLOTS) for (const set of slot.weapon ? [1, 2] as const : [1] as const) {
    const item = getEquippedItem(build, slot.key, set);
    if (!item) continue;
    if (slot.key === 'ring-three' && !availableEquipmentSlots(build).includes('ring-three')) {
      omissions.push('Ring 3 is inactive and remains in the native build. Allocate Unfurled Finger to export this ring.');
      continue;
    }
    if (slot.key === 'ring-three') omissions.push('Verify the Ring 3 destination and Unfurled Finger in the receiving planner.');
    const base = baseCatalog.get(item.baseId) ?? {};
    const baseName = item.baseType ?? base.baseType ?? base.name;
    if (typeof baseName !== 'string') { omissions.push(`${slot.label} has an unknown base.`); continue; }
    const rarity = String(item.rarity ?? 'Normal').toUpperCase();
    const name = String(item.name ?? baseName);
    const implicits = textLines(item.implicit), explicits = textLines(item.explicit);
    const mods = [...implicits, ...explicits];
    if (!mods.length && Array.isArray(item.modifiers) && item.modifiers.length) omissions.push(`${slot.label} contains modifiers without text rolls.`);
    if (Array.isArray(item.unresolvedLines)) for (const line of item.unresolvedLines) omissions.push(`${slot.label} unresolved clipboard line: ${String(line)}`);
    if (mods.some(line => /\(\d+[-–]\d+\)/.test(line))) omissions.push(`${slot.label} contains unresolved roll ranges.`);
    const socketLines = rows(item.sockets).flatMap(socket => textLines(socket.effects));
    if (socketLines.length) omissions.push(`${slot.label} socket effects mapped as modifier text; socket semantics require review.`);
    const reference=object(item.pobReference);
    const rawLines=Array.isArray(reference.lines)?reference.lines.filter((line):line is string=>typeof line==='string'):[];
    const lines = [`Rarity: ${rarity}`, ...(['RARE', 'UNIQUE'].includes(rarity) ? [name] : []), baseName];
    if (typeof item.itemLevel === 'number' && Number.isInteger(item.itemLevel) && item.itemLevel >= 0 && item.itemLevel <= 100) lines.push(`Item Level: ${item.itemLevel}`);
    if (typeof item.quality === 'number') lines.push(`Quality: ${item.quality}`);
    lines.push(`Implicits: ${implicits.length}`, ...implicits, ...explicits, ...socketLines);
    if(rawLines.length&&typeof item.pobItemId==='string'&&sameRecord(originalBuild&&getEquippedItem(originalBuild,slot.key,set),item))lines.splice(0,lines.length,...rawLines);
    const id = items.length + 1;
    const originalItem = originalBuild && getEquippedItem(originalBuild, slot.key, set);
    const editedRaw = data.items && validatedRollSource(item, data.items as ItemCatalogData);
    if (typeof editedRaw === 'string') lines.splice(0, lines.length, ...editedRaw.split(/\r?\n/));
    const originalElement = typeof item.pobItemId === 'string' && sourceDocument &&
      [...sourceDocument.querySelectorAll('Items > Item')].find(el => el.getAttribute('id') === item.pobItemId);
    if (originalElement && originalItem && JSON.stringify(originalItem) === JSON.stringify(item)) {
      const clone = originalElement.cloneNode(true) as Element;
      clone.setAttribute('id', String(id));
      items.push(new XMLSerializer().serializeToString(clone));
    } else {
      if(!editedRaw&&item.pobReference&&originalItem&&JSON.stringify(originalItem)!==JSON.stringify(item))omissions.push(`${slot.label} was edited; source-only item flags and unknown lines were not reintroduced.`);
      items.push(element('Item', { ...sourceAttributes(originalElement || undefined, ['id']), id }, escape(lines.join('\n'))));
    }
    const nameInPob = slot.key === 'main-hand' ? 'Weapon 1' : slot.key === 'off-hand' ? 'Weapon 2' : slot.label;
    const sourceSlotName = nameInPob + (set === 2 ? ' Swap' : '');
    const sourceSlot = Array.from(sourceActiveItemSet?.querySelectorAll(':scope > Slot') ?? [])
      .find(row => row.getAttribute('name') === sourceSlotName);
    const extraSlotChildren = Array.from(sourceSlot?.children ?? []).map(serialize).join('');
    slots.push(element('Slot', { ...sourceAttributes(sourceSlot, ['name', 'itemId', 'active']), name: sourceSlotName, itemId: id, active: true }, extraSlotChildren));
  }
  const preserved = preserveInactiveSource(sourceDocument, items.length + 1);
  // Restore unknown choices only when the original allocation still matches.
  // Never graft a pending source node onto a locally rerouted tree.
  const sameTree = treeValid && originalBuild && sameRecord(originalBuild.tree, build.tree);
  const pending = object(originalBuild?.pobSource);
  if (sameTree && Array.isArray(pending.pendingNodes) && sourceActiveSpec) {
    specAttrs.nodes = sourceActiveSpec.getAttribute('nodes') ?? specAttrs.nodes;
  }
  const originalOverrides = sameTree && (Array.isArray(pending.pendingNodes) || Array.isArray(pending.pendingVariants))
    ? sourceActiveSpec?.querySelector(':scope > Overrides') : undefined;
  const sourceAssignments = sameTree && sourceActiveSpec
    ? Array.from(sourceActiveSpec.children).filter(child => /^WeaponSet[123]$/.test(child.tagName)).map(serialize).join('')
    : undefined;
  const assignments = sourceAssignments ?? ([1, 2, 3] as const).filter(set => set !== 3 || assigned[3].length).map(set =>
    element('WeaponSet' + set, { nodes: assigned[set].join(',') })).join('');
  const spec = element('Spec', specAttrs, assignments +
    (originalOverrides ? serialize(originalOverrides) : overrides) + preserved.activeSpecChildren.join(''));
  omissions.push(...preserved.issues);
  if (originalXml) {
    omissions.push('Unrecognized active source fields were carried forward where their source association remained clear; review them after export.');
    if (!originalGroups.length) omissions.push('Imported gem metadata could not be read in this environment.');
    if (Array.isArray(original.omissions)) omissions.push(...original.omissions.map(String).filter(message => !originalGroups.length || !message.includes('support levels and quality retained')));
    if (sourceDocument?.querySelector('Config Input')) omissions.push('Imported configuration outside the selected campaign and enemy resistances requires review.');
  }
  if (build.baseStats || build.stats || build.attributes) omissions.push('Custom character stat overrides are not mapped to PoB2.');
  const encounterInputs = [
    ['resistancePenalty', context.resistancePenalty], ...['Fire', 'Cold', 'Lightning', 'Chaos'].map(type => [`enemy${type}Resist`, context.enemyResistance]),
  ];
  const configSource = sourceDocument?.documentElement.querySelector(':scope > Config');
  const sourceConfigId = configSource?.getAttribute('activeConfigSet') ?? '1';
  const sourceActiveConfig = Array.from(configSource?.querySelectorAll(':scope > ConfigSet') ?? []).find(set => set.getAttribute('id') === sourceConfigId);
  const knownEncounterNames = new Set(encounterInputs.map(([name]) => String(name)));
  const preservedConfigChildren = Array.from((sourceActiveConfig ?? configSource)?.children ?? [])
    .filter(child => child.tagName !== 'ConfigSet' && (child.tagName !== 'Input' || !knownEncounterNames.has(child.getAttribute('name') ?? '')))
    .map(serialize).join('');
  const configAttrs = { ...sourceAttributes(sourceActiveConfig, ['id']), id: preserved.configId };
  const config = element('ConfigSet', configAttrs,
    encounterInputs.map(([name, number]) => element('Input', { name, number })).join('') + preservedConfigChildren);
  const configAttrsParent = sourceAttributes(configSource, ['activeConfigSet']);
  const treeAttrs = sourceAttributes(sourceTree, ['activeSpec']);
  const skillSetExtras = Array.from(originalSet?.children ?? []).filter(child => child.tagName !== 'Skill').map(serialize).join('');
  const itemSetExtras = Array.from(sourceActiveItemSet?.children ?? []).filter(child => child.tagName !== 'Slot').map(serialize).join('');
  const skillsXml = element('Skills', { ...sourceSkillsAttrs, activeSkillSet: preserved.skillId },
    element('SkillSet', { ...sourceSkillSetAttrs, id: preserved.skillId }, skills.join('') + skillSetExtras) + preserved.skillSets.join(''));
  const itemSet = element('ItemSet', { ...sourceItemSetAttrs, id: preserved.itemId, weaponSet: context.weaponSet }, slots.join('') + preserved.activeSlots.join('') + itemSetExtras);
  const buildSourceAttrs = sourceAttributes(sourceDocument?.documentElement.querySelector(':scope > Build'),
    ['className', 'ascendClassName', 'targetVersion', 'level', 'characterLevelAutoMode', 'mainSocketGroup']);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>' + element('PathOfBuilding2', sourceAttributes(sourceDocument?.documentElement, []),
    element('Build', { ...buildSourceAttrs, className: identity.className, ascendClassName: identity.ascendancy || 'None', targetVersion: '0_1', level: identity.level, characterLevelAutoMode: false, mainSocketGroup: skillIndex ?? 1 }) +
    element('Tree', { ...treeAttrs, activeSpec: 1 }, spec + preserved.specs.join('')) +
    skillsXml +
    element('Items', { ...sourceItemAttrs, activeItemSet: preserved.itemId, weaponSet: context.weaponSet }, items.join('') + preserved.items.join('') + itemSet + preserved.itemSets.join('')) +
    element('Config', { ...configAttrsParent, activeConfigSet: preserved.configId }, config + preserved.configSets.join('')) + preserved.notes.join('') + preserved.rootChildren.join(''));
  return { xml, ...(skillIndex ? { skillIndex } : {}), omissions: [...new Set(omissions)] };
}
