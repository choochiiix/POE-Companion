import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const theoryRoot = path.join(appRoot, 'data-sources', 'poe2', 'theory');
const rawRoot = path.join(theoryRoot, 'raw');
const outputPath = path.join(appRoot, 'renderer', 'public', 'poe2', 'theory', 'index.json');
const manifestPath = path.join(theoryRoot, 'provenance.json');
const relationsPath = path.join(theoryRoot, 'relations.json');

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

async function hashFile(filePath) {
  const bytes = await readFile(filePath);
  return createHash('sha256').update(bytes).digest('hex');
}

function sourceRef(manifest, dataset, recordId, filePath) {
  return {
    dataset: manifest.source,
    table: dataset,
    recordId,
    path: `data/${filePath}`,
    url: `${manifest.sourceUrl.replace(/\/data$/, '')}/data/${filePath}`,
    revision: manifest.revision,
    license: manifest.license,
  };
}

function makeBuffTerms(buffs, manifest) {
  return Object.entries(buffs).map(([sourceId, buff]) => ({
    id: `status:${sourceId}`,
    name: buff.name || sourceId.replaceAll('_', ' '),
    aliases: [sourceId],
    category: buff.category || 'Status effect',
    definition: buff.description || '',
    conditions: [],
    stats: Array.isArray(buff.stats) ? buff.stats : [],
    invisible: Boolean(buff.invisible),
    removable: buff.removable ?? null,
    stackLimit: buff.stack_limit ?? null,
    visualId: buff.visuals || null,
    sourceRefs: [sourceRef(manifest, 'buffs', sourceId, 'buffs.json')],
  }));
}

function makeKeywordTerms(keywords, manifest) {
  return Object.entries(keywords).map(([sourceId, keyword]) => ({
    id: `keyword:${sourceId}`,
    name: keyword.term || sourceId,
    aliases: [sourceId],
    category: 'Keyword',
    definition: keyword.definition || '',
    conditions: [],
    sourceRefs: [sourceRef(manifest, 'keywords', sourceId, 'keywords.json')],
  }));
}

function makeTagTerms(tags, manifest) {
  return Object.entries(tags).map(([sourceId, tag]) => ({
    id: `tag:${sourceId}`,
    name: tag.name || sourceId.replaceAll('_', ' '),
    aliases: [sourceId],
    category: 'Item tag',
    definition: '',
    conditions: [],
    usedInCrafting: Boolean(tag.used_in_crafting),
    sourceRefs: [sourceRef(manifest, 'tag_details', sourceId, 'tag_details.json')],
  }));
}

function validateTerms(terms) {
  const seen = new Set();
  const incomplete = [];
  for (const term of terms) {
    if (!term.id || !term.name || !term.category) throw new Error('Every glossary term needs an id, name, and category.');
    if (seen.has(term.id)) throw new Error(`Duplicate glossary ID: ${term.id}`);
    seen.add(term.id);
    if (!term.sourceRefs?.length || !term.sourceRefs[0].recordId) throw new Error(`Missing source reference: ${term.id}`);
    if (!term.definition) incomplete.push(term.id);
  }
  return { uniqueIds: seen.size, recordsWithoutDescription: incomplete.length };
}

function validateRelations(relations) {
  const allowedKinds = new Set(['skill-support', 'skill-item', 'skill-passive', 'skill-ascendancy', 'item-skill']);
  const seen = new Set();
  for (const relation of relations) {
    if (!relation.id || seen.has(relation.id)) throw new Error(`Missing or duplicate relation ID: ${relation.id || '(empty)'}`);
    if (!allowedKinds.has(relation.kind)) throw new Error(`Unknown relation kind: ${relation.kind}`);
    if (!relation.sourceId || !relation.targetId || !relation.explanation) throw new Error(`Incomplete relation: ${relation.id}`);
    if (!Array.isArray(relation.conditions) || !relation.sourceRefs?.length) throw new Error(`Relation needs conditions and source references: ${relation.id}`);
    seen.add(relation.id);
  }
  return seen.size;
}

const manifest = await readJson(manifestPath);
if (manifest.game !== 'poe2' || manifest.patch !== '1.0.0 Hotfix 9' || !manifest.revision) {
  throw new Error('Theory source manifest is not pinned to the expected PoE2 Hotfix 9 snapshot.');
}

const inputFiles = ['raw/buffs.json', 'raw/keywords.json', 'raw/tag_details.json'];
const inputHashes = Object.fromEntries(await Promise.all(inputFiles.map(async relativePath => [
  relativePath,
  await hashFile(path.join(theoryRoot, relativePath)),
])));
const declaredHashes = new Map((manifest.inputs || []).map(input => [input.path, input.sha256]));
for (const [relativePath, actual] of Object.entries(inputHashes)) {
  const declared = declaredHashes.get(relativePath);
  if (!declared) throw new Error(`Missing declared SHA-256 for ${relativePath}`);
  if (declared !== actual) throw new Error(`SHA-256 mismatch for ${relativePath}`);
}

const buffs = await readJson(path.join(rawRoot, 'buffs.json'));
const keywords = await readJson(path.join(rawRoot, 'keywords.json'));
const tags = await readJson(path.join(rawRoot, 'tag_details.json'));
const relationInput = await readJson(relationsPath);
const terms = [...makeBuffTerms(buffs, manifest), ...makeKeywordTerms(keywords, manifest), ...makeTagTerms(tags, manifest)];
const termValidation = validateTerms(terms);
const relationCount = validateRelations(relationInput.relations || []);
const termCounts = terms.reduce((counts, term) => {
  counts[term.category] = (counts[term.category] || 0) + 1;
  return counts;
}, {});
const output = {
  game: manifest.game,
  patch: manifest.patch,
  sourceVersion: manifest.sourceVersion,
  snapshotVersion: manifest.snapshotVersion,
  retrievedOn: manifest.retrievedOn,
  source: {
    dataset: manifest.source,
    revision: manifest.revision,
    url: manifest.sourceUrl,
    license: manifest.license,
  },
  sourceArtifacts: inputFiles.map(file => ({ path: file, sha256: inputHashes[file] })),
  counts: { terms: terms.length, relations: relationCount, byCategory: termCounts, ...termValidation },
  terms,
  relations: relationInput.relations || [],
};

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ output: path.relative(appRoot, outputPath), counts: output.counts, sourceArtifacts: output.sourceArtifacts }, null, 2));
