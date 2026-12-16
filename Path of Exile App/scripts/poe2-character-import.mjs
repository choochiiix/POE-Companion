import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataRoot = path.join(root, 'data-sources', 'poe2', 'character');
const publicRoot = path.join(root, 'renderer', 'public', 'poe2', 'character');
const sourceRevision = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511';
const sourceVersion = '1.0.0.2.8';
const gamePatch = '1.0.0 Hotfix 9';
const snapshotVersion = 'poe2-1.0.0-hotfix9';
const releasedNames = new Set([
  'Warrior', 'Sorceress', 'Ranger', 'Mercenary', 'Witch',
  'Monk', 'Huntress', 'Druid', 'Duelist', 'Shadow',
]);

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex').toUpperCase();
}

function assertRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be a JSON object.`);
  }
  return value;
}

function localPortrait(ascendancyId, className) {
  const candidates = [
    `${ascendancyId}.webp`, `${ascendancyId}.png`,
    `${className.toLowerCase()}.webp`, `${className.toLowerCase()}.png`,
  ];
  for (const filename of candidates) {
    const candidate = path.join(publicRoot, 'portraits', filename);
    if (existsSync(candidate)) return `/poe2/character/portraits/${filename}`;
  }
  const classPortrait = `background-${className.toLowerCase()}.webp`;
  if (className && existsSync(path.join(root, 'renderer', 'public', 'poe2', 'tree', 'assets', classPortrait))) {
    return `/poe2/tree/assets/${classPortrait}`;
  }
  return null;
}

const [charactersBytes, ascendanciesBytes, treeBytes] = await Promise.all([
  readFile(path.join(dataRoot, 'characters.json')),
  readFile(path.join(dataRoot, 'ascendancies.json')),
  readFile(path.join(root, 'renderer', 'public', 'poe2', 'tree', 'tree.json')),
]);
const characters = JSON.parse(charactersBytes.toString('utf8'));
const ascendancies = assertRecord(JSON.parse(ascendanciesBytes.toString('utf8')), 'RePoE ascendancies');
const tree = assertRecord(JSON.parse(treeBytes.toString('utf8')), 'Normalized passive tree');
if (!Array.isArray(characters) || !Array.isArray(tree.classes)) {
  throw new TypeError('Character sources must contain RePoE character rows and normalized tree classes.');
}

const sourceByName = new Map(characters.map(row => [row.name, row]));
const classRows = tree.classes.filter(row => releasedNames.has(row.name));
const classNames = new Set(classRows.map(row => row.name));
const missingClasses = [...releasedNames].filter(name => !classNames.has(name));
if (missingClasses.length) {
  throw new Error(`The normalized tree is missing released classes: ${missingClasses.join(', ')}.`);
}

const classes = classRows.map(treeClass => {
  const source = sourceByName.get(treeClass.name);
  if (!source || !source.base_stats) throw new Error(`RePoE is missing base stats for ${treeClass.name}.`);
  const classAscendancies = (Array.isArray(treeClass.ascendancies) ? treeClass.ascendancies : [])
    .filter(ascendancy => typeof ascendancy.id === 'string' && typeof ascendancy.name === 'string')
    .filter(ascendancy => {
      const sourceAscendancy = ascendancies[ascendancy.id];
      return sourceAscendancy && !String(sourceAscendancy.name ?? '').startsWith('[DNT-UNUSED]');
    })
    .map(ascendancy => {
      const sourceAscendancy = ascendancies[ascendancy.id];
      const portraitSource = ascendancy.portraitSource ?? sourceAscendancy.passive_tree_image ?? undefined;
      return {
        id: ascendancy.id,
        name: ascendancy.name,
        portraitSource,
        portraitUrl: localPortrait(ascendancy.id, treeClass.name),
      };
    });
  if (!classAscendancies.length) throw new Error(`No released ascendancies were found for ${treeClass.name}.`);
  return {
    name: treeClass.name,
    treeIndex: treeClass.treeIndex,
    description: source.description,
    baseStats: {
      strength: source.base_stats.strength,
      dexterity: source.base_stats.dexterity,
      intelligence: source.base_stats.intelligence,
      life: source.base_stats.life,
      mana: source.base_stats.mana,
      unarmed: source.base_stats.unarmed,
    },
    portraitSource: treeClass.portraitSource ?? undefined,
    portraitUrl: localPortrait('', treeClass.name),
    ascendancies: classAscendancies,
  };
});

const excludedClasses = characters
  .filter(row => !releasedNames.has(row.name))
  .map(row => ({
    name: row.name,
    reason: `RePoE retains a future or unused class record; it is not selectable in the verified live ${gamePatch} class list.`,
  }));

const missingPortraits = classes.filter(row => !row.portraitUrl).map(row => row.name);
const output = {
  game: 'poe2',
  patch: gamePatch,
  version: snapshotVersion,
  source: {
    id: 'repoe-poe2',
    version: sourceVersion,
    revision: sourceRevision,
    url: `https://github.com/repoe-fork/poe2/tree/${sourceRevision}/data`,
    gamePatch,
  },
  classes,
  excludedClasses,
  artCoverage: {
    portraits: classes.length - missingPortraits.length,
    classCount: classes.length,
    missing: missingPortraits,
  },
};

const outputPath = path.join(publicRoot, 'classes.json');
const reportPath = path.join(dataRoot, 'import-report.json');
const provenancePath = path.join(dataRoot, 'provenance.json');
await mkdir(publicRoot, { recursive: true });
await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`);

const outputBytes = await readFile(outputPath);
const treeSourcePath = path.join(root, 'renderer', 'public', 'poe2', 'tree', 'tree.json');
const report = {
  targetPatch: gamePatch,
  snapshotVersion,
  sourceVersion,
  sourceRevision,
  counts: {
    sourceCharacterRecords: characters.length,
    selectableClasses: classes.length,
    excludedClasses: excludedClasses.length,
    selectableAscendancies: classes.reduce((total, row) => total + row.ascendancies.length, 0),
    classPortraits: output.artCoverage.portraits,
    missingClassPortraits: missingPortraits.length,
  },
  exclusions: excludedClasses,
  unresolved: [
    ...missingPortraits.map(name => `No local class portrait for ${name}; pinned RePoE/official-tree packages contain portrait paths but no matching portrait binaries.`),
    'The pinned RePoE snapshot does not contain a LICENSE or NOTICE file. RePoE software licensing does not establish rights to GGG game art; artwork redistribution remains unverified.',
  ],
  output: {
    path: path.relative(root, outputPath).replaceAll(path.sep, '/'),
    sha256: sha256(outputBytes),
  },
};
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);

const provenance = {
  sourceId: 'repoe-poe2-character',
  revision: sourceRevision,
  version: sourceVersion,
  retrievedOn: '2026-12-12',
  sourceUrl: `https://github.com/repoe-fork/poe2/tree/${sourceRevision}/data`,
  attribution: 'RePoE PoE2 data by repoe-fork; Path of Exile game data and artwork are owned by Grinding Gear Games.',
  license: 'The pinned data archive contains no LICENSE or NOTICE file. The RePoE code license does not grant a license to GGG game data or artwork.',
  inputs: [
    { path: 'data-sources/poe2/character/characters.json', sha256: sha256(charactersBytes) },
    { path: 'data-sources/poe2/character/ascendancies.json', sha256: sha256(ascendanciesBytes) },
    {
      path: 'renderer/public/poe2/tree/tree.json',
      sha256: sha256(treeBytes),
      sourceId: 'grindinggear-poe2-skilltree-export',
    },
  ],
  outputs: [
    {
      path: 'renderer/public/poe2/character/classes.json',
      sha256: sha256(outputBytes),
    },
    { path: 'data-sources/poe2/character/import-report.json', sha256: sha256(await readFile(reportPath)) },
  ],
  generator: { path: 'scripts/poe2-character-import.mjs', version: '1.0.0' },
  normalization: [
    'Class base attributes, starting life/mana, description, and unarmed values come from the pinned RePoE characters.json.',
    'Selectable class and ascendancy names, tree start indices, and IDs come from the pinned official PoE2 tree export through its normalized local output.',
    `Only the 10 classes released by PoE 2 version ${gamePatch} are selectable; Marauder and Templar are retained in exclusions as future/unused records.`,
    'Ascendancy IDs tagged [DNT-UNUSED] by RePoE are excluded from selection.',
    'Class portraits fall back to the corresponding genuine official-tree class background WebP when a separate portrait binary is absent; upstream path metadata never triggers a remote request.',
  ],
  unresolved: report.unresolved,
};
await writeFile(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);

process.stdout.write(`${JSON.stringify(report.counts, null, 2)}\n`);
