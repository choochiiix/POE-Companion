import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const appRoot = path.resolve(path.dirname(scriptPath), '..');
const targetRoots = ['data-sources/poe2', 'renderer/public/poe2'];
const provenanceRoot = path.join(appRoot, 'data-sources', 'poe2');
const defaultOutput = 'docs/POE2-SOURCES-MANIFEST.json';
const manifestSchemaVersion = 1;

function toRepoPath(filePath) {
  return path.relative(appRoot, filePath).split(path.sep).join('/');
}

function normalizeRelativePath(value) {
  const normalized = value.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '');
  const appPrefix = `${path.basename(appRoot).replaceAll('\\', '/')}/`;
  return normalized.startsWith(appPrefix) ? normalized.slice(appPrefix.length) : normalized;
}

function resolveRepoPath(value) {
  const normalized = normalizeRelativePath(value);
  const resolved = path.resolve(appRoot, normalized);
  const relative = path.relative(appRoot, resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Path escapes the app directory: ${value}`);
  }
  return resolved;
}

async function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function scanTree(relativeRoot) {
  const absoluteRoot = resolveRepoPath(relativeRoot);
  const files = [];
  const skipped = [];

  async function visit(directoryPath) {
    const entries = await readdir(directoryPath, { withFileTypes: true });
    entries.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));

    for (const entry of entries) {
      const entryPath = path.join(directoryPath, entry.name);
      const entryStat = await lstat(entryPath);
      const repoPath = toRepoPath(entryPath);

      if (entryStat.isSymbolicLink()) {
        skipped.push({ path: repoPath, reason: 'symbolic link not followed' });
        continue;
      }

      if (entryStat.isDirectory()) {
        await visit(entryPath);
        continue;
      }

      if (!entryStat.isFile()) {
        skipped.push({ path: repoPath, reason: 'not a regular file' });
        continue;
      }

      files.push({
        path: repoPath,
        sizeBytes: entryStat.size,
        sha256: await sha256File(entryPath),
      });
    }
  }

  let exists = true;
  try {
    const rootStat = await lstat(absoluteRoot);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      throw new Error(`Hash root must be a regular directory: ${relativeRoot}`);
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      exists = false;
    } else {
      throw error;
    }
  }

  if (exists) await visit(absoluteRoot);
  return {
    path: normalizeRelativePath(relativeRoot),
    exists,
    fileCount: files.length,
    totalBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
    files,
    skipped,
  };
}

async function listProvenanceFiles(directoryPath) {
  let directoryEntries;
  try {
    directoryEntries = await readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  }

  const result = [];
  for (const entry of directoryEntries) {
    const entryPath = path.join(directoryPath, entry.name);
    const entryStat = await lstat(entryPath);
    if (entryStat.isSymbolicLink()) continue;
    if (entryStat.isDirectory()) {
      result.push(...(await listProvenanceFiles(entryPath)));
    } else if (entryStat.isFile() && entry.name.toLowerCase().endsWith('provenance.json')) {
      result.push(entryPath);
    }
  }
  return result.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

async function loadProvenance() {
  const records = [];
  const errors = [];
  const provenanceFiles = await listProvenanceFiles(provenanceRoot);

  for (const filePath of provenanceFiles) {
    try {
      const content = await readFile(filePath, 'utf8');
      records.push({ path: toRepoPath(filePath), directory: path.dirname(filePath), data: JSON.parse(content) });
    } catch (error) {
      errors.push({
        path: toRepoPath(filePath),
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { records, errors };
}

function getListedPath(entry) {
  if (typeof entry === 'string') return { path: entry, kind: 'auto' };
  if (entry && typeof entry === 'object' && typeof entry.path === 'string') {
    return { path: entry.path, kind: entry.kind ?? 'auto', sha256: entry.sha256 };
  }
  throw new Error(`Invalid provenance path entry: ${JSON.stringify(entry)}`);
}

function findMatchingFiles(listedPath, recordDirectory, hashedPaths) {
  const listed = getListedPath(listedPath);
  const normalizedListed = normalizeRelativePath(listed.path);
  const appRootRelative =
    normalizedListed.startsWith('data-sources/') ||
    normalizedListed.startsWith('renderer/') ||
    normalizedListed.startsWith('scripts/') ||
    normalizedListed.startsWith('docs/');
  const absolute = path.isAbsolute(listed.path)
    ? path.resolve(listed.path)
    : path.resolve(appRootRelative ? appRoot : recordDirectory, normalizedListed);
  const relative = path.relative(appRoot, absolute);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Provenance path escapes the app directory: ${listed.path}`);
  }

  const repoPath = normalizeRelativePath(relative);
  const exact = hashedPaths.has(repoPath);
  if (exact) return { matches: [repoPath], expectedSha256: listed.sha256, kind: listed.kind };

  const directoryPrefix = `${repoPath}/`;
  const descendants = [...hashedPaths].filter((candidate) => candidate.startsWith(directoryPrefix));
  if (listed.kind === 'file') return { matches: [], expectedSha256: listed.sha256, kind: listed.kind };
  if (listed.kind === 'directory' || listed.path.endsWith('/') || descendants.length > 0) {
    return { matches: descendants, kind: 'directory' };
  }
  return { matches: [], expectedSha256: listed.sha256, kind: listed.kind };
}

function sourceIdFor(record) {
  const value = record.data.sourceId ?? record.data.source?.id ?? record.data.source ?? record.data.feature;
  return typeof value === 'string' ? value : undefined;
}

function attachProvenance(files, records) {
  const fileByPath = new Map(files.map((file) => [file.path, file]));
  const hashedPaths = new Set(fileByPath.keys());
  const mappedPaths = new Set();
  const missingInputs = [];
  const missingOutputs = [];
  const hashMismatches = [];
  const recordErrors = [];
  const summaries = [];

  for (const record of records) {
    const sourceId = sourceIdFor(record);
    const summary = {
      metadataPath: record.path,
      sourceId,
      revision: record.data.revision ?? record.data.sourceCommit,
      sourceVersion: record.data.sourceVersion ?? record.data.version,
      inputs: [],
      outputs: [],
      generator: record.data.generator,
      normalization: record.data.normalization ?? [],
      unresolved: record.data.unresolved ?? [],
    };

    for (const entry of record.data.inputs ?? record.data.files ?? []) {
      try {
        const match = findMatchingFiles(entry, record.directory, hashedPaths);
        if (match.matches.length === 0) {
          missingInputs.push({ metadataPath: record.path, path: getListedPath(entry).path });
          continue;
        }
        summary.inputs.push(...match.matches);
        for (const matchPath of match.matches) {
          mappedPaths.add(matchPath);
          if (match.expectedSha256 && match.matches.length === 1) {
            const actual = fileByPath.get(matchPath)?.sha256;
            if (actual && actual.toLowerCase() !== String(match.expectedSha256).toLowerCase()) {
              hashMismatches.push({
                metadataPath: record.path,
                path: matchPath,
                expected: match.expectedSha256,
                actual,
              });
            }
          }
        }
      } catch (error) {
        recordErrors.push({
          metadataPath: record.path,
          field: 'inputs',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    for (const entry of record.data.outputs ?? []) {
      try {
        const match = findMatchingFiles(entry, record.directory, hashedPaths);
        if (match.matches.length === 0) {
          missingOutputs.push({ metadataPath: record.path, path: getListedPath(entry).path });
          continue;
        }
        summary.outputs.push(...match.matches);
        for (const matchPath of match.matches) mappedPaths.add(matchPath);
      } catch (error) {
        recordErrors.push({
          metadataPath: record.path,
          field: 'outputs',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    summaries.push(summary);
  }

  const metadataPaths = new Set(records.map((record) => record.path));
  const unmappedFiles = files
    .filter((file) => !mappedPaths.has(file.path) && !metadataPaths.has(file.path))
    .map((file) => file.path);

  return {
    summaries,
    unmappedFiles,
    missingInputs,
    missingOutputs,
    hashMismatches,
    recordErrors,
  };
}

function parseArgs(args) {
  let outputPath;
  let strict = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') {
      return { help: true, strict: false, outputPath: undefined };
    }
    if (arg === '--strict') {
      strict = true;
    } else if (arg === '--out') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('--out requires a file path');
      outputPath = value;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { strict, outputPath };
}

function helpText() {
  return [
    'Usage: node scripts/poe2-manifest.mjs [--out <path>] [--strict]',
    '',
    'Hashes data-sources/poe2 and renderer/public/poe2 recursively using SHA-256.',
    'Without --out, the JSON manifest is written to stdout.',
    `Use --out ${defaultOutput} to write the standard manifest file.`,
    '--strict exits with code 1 when provenance has missing files, mismatched hashes, or unmapped files.',
  ].join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(`${helpText()}\n`);
    return;
  }

  const roots = [];
  for (const root of targetRoots) roots.push(await scanTree(root));
  const files = roots.flatMap((root) => root.files);
  const { records, errors: metadataErrors } = await loadProvenance();
  const mapping = attachProvenance(files, records);
  const rootProvenance = records.find((record) => record.path === 'data-sources/poe2/provenance.json');

  const manifest = {
    schemaVersion: manifestSchemaVersion,
    game: 'poe2',
    patch: rootProvenance?.data.patch ?? '1.0.0 Hotfix 9',
    snapshotVersion: rootProvenance?.data.snapshotVersion ?? 'poe2-1.0.0-hotfix9',
    generatedAt: new Date().toISOString(),
    generatedBy: {
      path: toRepoPath(scriptPath),
      version: '1.0.0',
      sha256: await sha256File(scriptPath),
    },
    hashAlgorithm: 'SHA-256',
    roots: roots.map(({ path: rootPath, exists, fileCount, totalBytes, skipped }) => ({
      path: rootPath,
      exists,
      fileCount,
      totalBytes,
      skipped,
    })),
    files: files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0)),
    sources: rootProvenance?.data.sources ?? [],
    featureProvenance: mapping.summaries,
    coverage: {
      fileCount: files.length,
      totalBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
      unmappedFiles: mapping.unmappedFiles,
      missingInputs: mapping.missingInputs,
      missingOutputs: mapping.missingOutputs,
      hashMismatches: mapping.hashMismatches,
      metadataErrors,
      recordErrors: mapping.recordErrors,
    },
  };

  const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
  if (options.outputPath) {
    const outputPath = resolveRepoPath(options.outputPath);
    const outputRelative = toRepoPath(outputPath);
    if (
      targetRoots.some((targetRoot) => {
        const rootPrefix = `${normalizeRelativePath(targetRoot)}/`;
        return outputRelative === normalizeRelativePath(targetRoot) || outputRelative.startsWith(rootPrefix);
      })
    ) {
      throw new Error('Write the manifest outside the hashed roots to avoid self-referential hashes.');
    }
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, serialized, 'utf8');
    process.stdout.write(`Wrote ${outputRelative}\n`);
  } else {
    process.stdout.write(serialized);
  }

  const hasCoverageIssues =
    roots.some((root) => !root.exists) ||
    mapping.unmappedFiles.length > 0 ||
    mapping.missingInputs.length > 0 ||
    mapping.missingOutputs.length > 0 ||
    mapping.hashMismatches.length > 0 ||
    metadataErrors.length > 0 ||
    mapping.recordErrors.length > 0;

  if (options.strict && hasCoverageIssues) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
