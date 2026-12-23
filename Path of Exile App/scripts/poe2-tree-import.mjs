import {createHash} from 'node:crypto';
import {cp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(appRoot, 'data-sources/poe2/tree/source-1.0.0');
const sourceAssets = path.join(sourceRoot, 'assets');
const publicRoot = path.join(appRoot, 'renderer/public/poe2/tree');
const publicAssets = path.join(publicRoot, 'assets');
const sourceDataPath = path.join(sourceRoot, 'data.json');
const sourceArchiveUrl = 'https://github.com/grindinggear/poe2-skilltree-export/archive/refs/tags/1.0.0.zip';
const sourceCommit = '73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18';
const archiveSha256 = '1a72711348b6a5aeca1138986e0977194b6f565044fd2a7630b83690616eb0c3';
const expectedDataSha256 = '765bcfa6f95d7361d8f0dbd820a38b32fe0a02ecf616bfbac75eba4b8e0f5966';
const retrievedOn = '2026-12-12';

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function own(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function id(value) {
  return String(value);
}

function normalizeVariantEffects(effects = []) {
  return effects.map(effect => ({
    effectId: effect.effect,
    stats: Array.isArray(effect.stats) ? effect.stats : [],
    skillName: effect.grantedSkill?.typeLine ?? effect.grantedSkill?.baseType,
    grantedSkillId: effect.grantedSkill?.skillId,
  }));
}

function nodeType(node) {
  if (node.classStartIndex !== undefined) return 'classStart';
  if (node.isAscendancyStart) return 'ascendancyStart';
  if (node.isGenericAttribute) return 'attribute';
  if (node.isMultipleChoiceOption) return 'choiceOption';
  if (node.isMultipleChoice) return 'choiceParent';
  if (node.isMultipleChoiceVariant) return 'variant';
  if (node.isMastery) return 'masteryMarker';
  if (node.isJewelSocket) return 'jewelSocket';
  if (node.isKeystone) return 'keystone';
  if (node.isNotable) return 'notable';
  return 'small';
}

function normalizeNode(sourceId, rawNode, ascendancies) {
  const ascendancy = rawNode.ascendancyId ? ascendancies.get(rawNode.ascendancyId) : undefined;
  const links = new Set([...(rawNode.out ?? []), ...(rawNode.in ?? [])]
    .map(id).filter(target => target !== 'root'));
  const classStartIndexes = Array.isArray(rawNode.classStartIndex)
    ? rawNode.classStartIndex.map(Number).filter(Number.isInteger)
    : rawNode.classStartIndex === undefined ? undefined : [Number(rawNode.classStartIndex)];
  return {
    id: sourceId,
    sourceId: rawNode.id,
    skillId: rawNode.skill,
    name: rawNode.name ?? rawNode.id ?? 'Passive node',
    stats: Array.isArray(rawNode.stats) ? rawNode.stats : [],
    icon: rawNode.icon || undefined,
    x: rawNode.x,
    y: rawNode.y,
    group: id(rawNode.group),
    orbit: rawNode.orbit,
    orbitIndex: rawNode.orbitIndex,
    links: [...links],
    connections: (rawNode.connections ?? []).map(connection => ({
      to: id(connection.to),
      orbit: connection.orbit,
      orbitX: connection.orbitX,
      orbitY: connection.orbitY,
    })),
    type: nodeType(rawNode),
    classStartIndexes,
    classNames: classStartIndexes?.map(index => index),
    ascendancyId: rawNode.ascendancyId,
    ascendancyName: ascendancy?.name,
    className: ascendancy?.className,
    isNotable: !!rawNode.isNotable,
    isKeystone: !!rawNode.isKeystone,
    isJewelSocket: !!rawNode.isJewelSocket,
    isMastery: !!rawNode.isMastery,
    isFree: !!rawNode.isFree,
    isMultipleChoice: !!rawNode.isMultipleChoice,
    isMultipleChoiceOption: !!rawNode.isMultipleChoiceOption,
    isMultipleChoiceVariant: !!rawNode.isMultipleChoiceVariant,
    isGenericAttribute: !!rawNode.isGenericAttribute,
    isBlighted: !!rawNode.isBlighted,
    isAscendancyStart: !!rawNode.isAscendancyStart,
    multipleChoiceParent: rawNode.multipleChoiceParent === undefined
      ? undefined : id(rawNode.multipleChoiceParent),
    variantEffects: normalizeVariantEffects(rawNode.variantEffects),
    passivePointsGranted: rawNode.passivePointsGranted,
    weaponPassivePointsGranted: rawNode.weaponPassivePointsGranted,
    grantedPassivePoints: rawNode.grantedPassivePoints,
    unlockConstraint: rawNode.unlockConstraint ? {
      ...rawNode.unlockConstraint,
      nodes: (rawNode.unlockConstraint.nodes ?? []).map(id),
    } : undefined,
    recipe: rawNode.recipe,
    flavourText: rawNode.flavourText,
    activeEffectImage: rawNode.activeEffectImage,
    grantedSkill: rawNode.grantedSkill,
  };
}

function pairsFrom(value) {
  if (Array.isArray(value)) return value.filter(Array.isArray).map(pair => [id(pair[0]), id(pair[1])]);
  if (value && typeof value === 'object') return Object.entries(value).map(([from, to]) => [from, id(to)]);
  return [];
}

const rawBytes = await readFile(sourceDataPath);
if (sha256(rawBytes) !== expectedDataSha256) {
  throw new Error('Official data.json hash does not match the pinned PoE2 1.0.0 snapshot.');
}
const raw = JSON.parse(rawBytes);
const rawNodeEntries = Object.entries(raw.nodes);
const classes = raw.classes.map((characterClass, treeIndex) => ({
  name: characterClass.name,
  treeIndex,
  baseAttributes: {
    strength: characterClass.base_str,
    dexterity: characterClass.base_dex,
    intelligence: characterClass.base_int,
  },
  portraitSource: characterClass.image,
  ascendancies: (characterClass.ascendancies ?? []).map(ascendancy => ({
    id: ascendancy.id,
    name: ascendancy.name ?? undefined,
    portraitSource: ascendancy.image ?? undefined,
  })),
}));
const ascendancies = new Map();
for (const characterClass of classes) {
  for (const ascendancy of characterClass.ascendancies) {
    ascendancies.set(ascendancy.id, {
      id: ascendancy.id,
      name: ascendancy.name,
      className: characterClass.name,
    });
  }
}

const nodes = {};
for (const [sourceId, rawNode] of rawNodeEntries) {
  if (sourceId === 'root' || !Number.isFinite(rawNode.x) || !Number.isFinite(rawNode.y)) continue;
  nodes[sourceId] = normalizeNode(sourceId, rawNode, ascendancies);
}

for (const node of Object.values(nodes)) {
  node.links = node.links.filter(target => nodes[target]);
  node.links.sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  if (node.classStartIndexes) {
    node.classNames = node.classStartIndexes.map(index => classes[index]?.name).filter(Boolean);
  }
}

const classStartNodeIds = Object.fromEntries(classes.map(characterClass => {
  const start = Object.values(nodes).find(node => node.type === 'classStart' &&
    node.classStartIndexes?.includes(characterClass.treeIndex));
  return [characterClass.name, start?.id];
}).filter(([, nodeId]) => nodeId));
const ascendancyStartNodeIds = Object.fromEntries([...ascendancies.keys()].map(ascendancyId => {
  const start = Object.values(nodes).find(node => node.isAscendancyStart && node.ascendancyId === ascendancyId);
  return [ascendancyId, start?.id];
}).filter(([, nodeId]) => nodeId));

const classNodeOverrides = {};
const overrideMisses = [];
for (const characterClass of raw.classes) {
  const overrides = {};
  for (const [fromSkill, toSkill] of pairsFrom(characterClass.overridePairs)) {
    const replacement = raw.skillOverrides?.[toSkill] ??
      Object.values(raw.skillOverrides ?? {}).find(value => id(value.skill) === toSkill);
    const targets = rawNodeEntries.filter(([, node]) => id(node.skill) === fromSkill);
    if (!replacement || !targets.length) {
      overrideMisses.push({className: characterClass.name, fromSkill, toSkill});
      continue;
    }
    for (const [sourceId, original] of targets) {
      if (!nodes[sourceId]) continue;
      const effective = {...original, ...replacement};
      overrides[sourceId] = {
        name: effective.name ?? nodes[sourceId].name,
        stats: effective.stats ?? nodes[sourceId].stats,
        icon: effective.icon || undefined,
        type: nodeType(effective),
        isNotable: !!effective.isNotable,
        isKeystone: !!effective.isKeystone,
        isGenericAttribute: !!effective.isGenericAttribute,
        isMultipleChoice: !!effective.isMultipleChoice,
        isMultipleChoiceOption: !!effective.isMultipleChoiceOption,
        isMultipleChoiceVariant: !!effective.isMultipleChoiceVariant,
        variantEffects: normalizeVariantEffects(effective.variantEffects),
      };
    }
  }
  if (Object.keys(overrides).length) classNodeOverrides[characterClass.name] = overrides;
}

// The export stores each ascendancy off-map. Its offset points from its start to
// the portrait centre. Abyssal Lich reuses the Lich graph with skill substitutions.
const arcs = {};
for (const [from, node] of rawNodeEntries) {
  if (!node.ascendancyId) continue;
  for (const {to, orbitX, orbitY} of node.connections ?? []) {
    if (Number.isFinite(orbitX) && Number.isFinite(orbitY)) {
      arcs[[from, String(to)].sort().join(':')] = [orbitX, orbitY];
    }
  }
}
const offsets = {};
const replacements = {};
for (const cls of raw.classes) {
  for (const asc of cls.ascendancies ?? []) {
    offsets[asc.id] = [asc.offsetX, asc.offsetY];
    if (asc.id !== 'Witch3b') continue;
    for (const [from, to] of pairsFrom(asc.overridePairs)) {
      const replacement = raw.skillOverrides[to];
      if (!replacement || nodes[from]?.ascendancyId !== 'Witch3') throw Error('Invalid Lich override ' + from);
      replacements[from] = { name: replacement.name, stats: replacement.stats, icon: replacement.icon };
    }
  }
}
await writeFile(path.join(appRoot, 'renderer/src/features/poe2/tree-positions.generated.ts'), [
  '// Generated from the pinned PoE2 tree export by scripts/poe2-tree-import.mjs.',
  'export const arcs: Record<string, [number, number]> = ' + JSON.stringify(arcs) + ';',
  'export const offsets: Record<string, [number, number]> = ' + JSON.stringify(offsets) + ';',
  'export const abyssalSkills: Record<string, {name: string; stats: string[]; icon: string}> = ' +
    JSON.stringify(replacements, null, 2) + ';',
  '',
].join('\n'));
if (process.argv.includes('--positions-only')) process.exit(0);

const groups = Object.fromEntries(Object.entries(raw.groups).map(([groupId, group]) => [groupId, {
  id: groupId,
  x: group.x,
  y: group.y,
  nodes: (group.nodes ?? []).map(id).filter(nodeId => !!nodes[nodeId]),
  orbits: group.orbits ?? [],
}]));
const rootNode = raw.nodes.root;
const jewelSlots = (Array.isArray(raw.jewelSlots) ? raw.jewelSlots : Object.values(raw.jewelSlots ?? {}))
  .map(id);

const assetNames = (await readdir(sourceAssets)).sort();
const atlasPairs = assetNames.filter(name => name.endsWith('.json')).map(mapFile => ({
  id: mapFile.slice(0, -5),
  map: mapFile,
  image: mapFile.slice(0, -5) + '.webp',
}));
const assetMap = new Map();
for (const pair of atlasPairs) {
  const atlas = JSON.parse(await readFile(path.join(sourceAssets, pair.map), 'utf8'));
  assetMap.set(pair.id, atlas);
}
const skillsActive = assetMap.get('skills')?.frames ?? {};
const skillsInactive = assetMap.get('skills-disabled')?.frames ?? {};
const iconCounts = {eligible: 0, mappedActive: 0, mappedInactive: 0, missingIcon: 0};
for (const node of Object.values(nodes)) {
  if (['classStart', 'ascendancyStart', 'masteryMarker', 'jewelSocket'].includes(node.type)) continue;
  if (!node.icon) {
    iconCounts.missingIcon++;
    continue;
  }
  iconCounts.eligible++;
  const category = node.isKeystone ? 'keystone' : node.isNotable ? 'notable' : 'normal';
  const sourcePath = `${category}Active:${node.icon}`;
  const inactivePath = `${category}Inactive:${node.icon}`;
  if (skillsActive[sourcePath]) iconCounts.mappedActive++;
  if (skillsInactive[inactivePath]) iconCounts.mappedInactive++;
}

const edgeRefs = new Set();
let directedLinks = 0;
for (const [sourceId, node] of rawNodeEntries) {
  if (sourceId === 'root') continue;
  for (const target of [...(node.out ?? []), ...(node.in ?? [])]) {
    directedLinks++;
    if (!raw.nodes[target]) edgeRefs.add(`${sourceId}->${target}`);
  }
}
const masteryNodes = Object.values(nodes).filter(node => node.isMastery);
const namedAscendancyIds = [...ascendancies.keys()];
const allAscendancyIds = [...new Set(Object.values(nodes).map(node => node.ascendancyId).filter(Boolean))].sort();
const unmappedAscendancyIds = allAscendancyIds.filter(id => !ascendancies.has(id));
const importReport = {
  game: 'poe2',
  snapshotVersion: 'poe2-1.0.0',
  source: {repository: 'grindinggear/poe2-skilltree-export', tag: '1.0.0', commit: sourceCommit},
  counts: {
    sourceNodeRecords: rawNodeEntries.length,
    positionedNodes: Object.keys(nodes).length,
    rootRecords: rawNodeEntries.length - Object.keys(nodes).length,
    groups: Object.keys(groups).length,
    classes: classes.length,
    namedAscendancies: namedAscendancyIds.length,
    ascendancyIdsInNodes: allAscendancyIds.length,
    unmappedAscendancyIds: unmappedAscendancyIds.length,
    masteryMarkersWithoutChoices: masteryNodes.length,
    choiceParents: Object.values(nodes).filter(node => node.isMultipleChoice).length,
    choiceOptions: Object.values(nodes).filter(node => node.isMultipleChoiceOption).length,
    variants: Object.values(nodes).filter(node => node.isMultipleChoiceVariant).length,
    genericAttributes: Object.values(nodes).filter(node => node.isGenericAttribute).length,
    constrainedNodes: Object.values(nodes).filter(node => node.unlockConstraint).length,
    jewelSockets: Object.values(nodes).filter(node => node.isJewelSocket).length,
    classSpecificOverrideNodes: Object.values(classNodeOverrides).reduce((sum, row) => sum + Object.keys(row).length, 0),
    assetFiles: assetNames.length,
  },
  graph: {
    directedReferences: directedLinks,
    danglingReferences: edgeRefs.size,
    rootConnections: rootNode.out?.length ?? 0,
    classStartNodes: Object.keys(classStartNodeIds).length,
    ascendancyStartNodes: Object.keys(ascendancyStartNodeIds).length,
  },
  artwork: iconCounts,
  unmappedAscendancyIds,
  classOverrideMisses: overrideMisses,
  exclusions: [
    {sourceId: 'root', reason: 'Positionless graph root is represented through classStartNodeIds, not rendered as an allocatable node.'},
  ],
  limits: [
    `${masteryNodes.length} source nodes are flagged isMastery, but this export has no selectable mastery effect records; the UI keeps these markers read-only.`,
    `${unmappedAscendancyIds.length} ascendancy IDs have no named class-tree entry in this export and remain source-visible but are not selectable in the character UI.`,
    `${iconCounts.eligible - iconCounts.mappedActive} allocatable node icons are absent from the official active skill atlas and render using the tree's neutral node frame.`,
    'Class and ascendancy portrait paths are recorded as source metadata but are not bundled in the tree export assets.',
  ],
};

const tree = {
  game: 'poe2',
  version: 'poe2-1.0.0',
  sourceCommit,
  retrievedOn,
  bounds: {minX: raw.min_x, minY: raw.min_y, maxX: raw.max_x, maxY: raw.max_y},
  classes: classes.map(characterClass => ({
    ...characterClass,
    startNodeId: classStartNodeIds[characterClass.name],
    ascendancies: characterClass.ascendancies.filter(ascendancy => ascendancy.name),
  })),
  ascendancies: Object.fromEntries([...ascendancies].filter(([, value]) => value.name)),
  classStartNodeIds,
  ascendancyStartNodeIds,
  rootConnections: (rootNode.out ?? []).map(id).filter(nodeId => !!nodes[nodeId]),
  groups,
  nodes,
  classNodeOverrides,
  jewelSlots,
  assetAtlases: atlasPairs.map(pair => pair.id),
};

await mkdir(publicRoot, {recursive: true});
await mkdir(publicAssets, {recursive: true});
await cp(sourceAssets, publicAssets, {recursive: true, force: true});
await writeFile(path.join(publicRoot, 'tree.json'), JSON.stringify(tree));
await writeFile(path.join(publicRoot, 'import-report.json'), JSON.stringify(importReport, null, 2) + '\n');
const allInputFiles = [];
for (const filename of ['data.json', 'README.md']) {
  const bytes = await readFile(path.join(sourceRoot, filename));
  allInputFiles.push({path: `source-1.0.0/${filename}`, sha256: sha256(bytes), bytes: bytes.byteLength});
}
for (const filename of assetNames) {
  const bytes = await readFile(path.join(sourceAssets, filename));
  allInputFiles.push({path: `source-1.0.0/assets/${filename}`, sha256: sha256(bytes), bytes: bytes.byteLength});
}
const provenance = {
  sourceId: 'ggg-poe2-skilltree-export',
  sourceUrl: 'https://github.com/grindinggear/poe2-skilltree-export',
  archiveUrl: sourceArchiveUrl,
  revision: sourceCommit,
  tag: '1.0.0',
  version: 'poe2-1.0.0',
  retrievedOn,
  archiveSha256,
  inputs: allInputFiles,
  outputs: [
    'renderer/public/poe2/tree/tree.json',
    'renderer/public/poe2/tree/import-report.json',
    'data-sources/poe2/tree/import-report.json',
    ...assetNames.map(name => `renderer/public/poe2/tree/assets/${name}`),
  ],
  generator: {path: 'scripts/poe2-tree-import.mjs', version: '1.0.0'},
  normalization: [
    'Preserve official node record keys as stable string IDs and source node id/skill fields separately.',
    'Omit only the positionless root record from renderable nodes; retain its class-start connections.',
    'Symmetrize official in/out links, remove the root sentinel from allocatable adjacency, and record dangling-reference counts.',
    'Resolve class start index arrays to exact class names and named ascendancy IDs to their owning classes.',
    'Preserve official source stats, connection metadata, constraints, point grant fields, choice options, variant effect text, and mastery marker flags.',
    'Preserve generic attribute choices, connected orbit hints, node recipes, and granted skill records as source fields.',
    'Resolve class-specific skill overrides through class overridePairs and skillOverrides into a sparse classNodeOverrides index.',
    'Copy all paired official atlas JSON/WebP assets without renaming or re-encoding them.',
  ],
  unresolved: importReport.limits,
  license: 'Grinding Gear Games game data and artwork; no standalone redistribution license is declared by the export repository. Attribution is retained; see project PoE2 source guide and GGG developer policy.',
  archiveNotRetained: true,
  archiveSha256RecordedFromDownload: archiveSha256,
};
await writeFile(path.join(appRoot, 'data-sources/poe2/tree/provenance.json'), JSON.stringify(provenance, null, 2) + '\n');
await writeFile(path.join(appRoot, 'data-sources/poe2/tree/import-report.json'), JSON.stringify(importReport, null, 2) + '\n');

if (Object.keys(nodes).length !== rawNodeEntries.length - 1) {
  throw new Error(`Unexpected positioned node count: ${Object.keys(nodes).length}/${rawNodeEntries.length}`);
}
if (edgeRefs.size) throw new Error(`Found ${edgeRefs.size} dangling references.`);
console.log(JSON.stringify({
  snapshot: tree.version,
  nodes: Object.keys(nodes).length,
  classes: classes.length,
  namedAscendancies: namedAscendancyIds.length,
  groups: Object.keys(groups).length,
  danglingReferences: edgeRefs.size,
  classOverrideRows: Object.values(classNodeOverrides).reduce((sum, row) => sum + Object.keys(row).length, 0),
  artwork: iconCounts,
  publicTree: path.relative(appRoot, path.join(publicRoot, 'tree.json')),
}, null, 2));
