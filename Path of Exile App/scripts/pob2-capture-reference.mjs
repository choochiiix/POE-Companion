import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fixtures } from './pob2-fixture-inputs.mjs';

// Explicit opt-in developer capture. This never runs during app startup/build/tests,
// never provisions dependencies, and writes a candidate under ignored node_modules.
const validation = new URL('../calculation-engine/poe2/validation/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('fixtures.json', validation), 'utf8'));
const archive = 'node_modules/pob2.zip';
if (!existsSync(archive)) throw Error(`Place the verified pinned reference archive at ${archive} before recapturing.`);
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
if (digest(archive) !== manifest.upstream.archiveSha256) throw Error('Pinned reference archive SHA-256 mismatch.');

const inputPath = 'node_modules/pob2-reference-input.json';
const outputPath = 'node_modules/whole-build-reference-candidate.json';
writeFileSync(inputPath, JSON.stringify(fixtures));
const python = process.env.POE2_REFERENCE_PYTHON || 'python';
const run = spawnSync(python, ['scripts/probe-poe2.py', '--whole-build', '--output', 'node_modules/pob2-reference-output.json'], {
  encoding: 'utf8',
  maxBuffer: 8_000_000,
});
if (run.status !== 0) throw Error(run.stderr || run.error?.message || 'Reference capture failed.');
const observed = JSON.parse(readFileSync('node_modules/pob2-reference-output.json', 'utf8'));
if (observed.archiveSha256 !== manifest.upstream.archiveSha256 ||
    observed.trialScriptSha256 !== digest('scripts/pob2-reference.lua') ||
    observed.runnerSha256 !== digest('scripts/probe-poe2.py')) {
  throw Error('Reference capture integrity check failed. The recorded capture was not changed.');
}
const sha = value => createHash('sha256').update(value).digest('hex');
const candidate = {
  ...observed,
  fixtures: fixtures.map(fixture => ({
    id: fixture.id,
    xmlSha256: sha(fixture.referenceXml),
    buildSha256: sha(JSON.stringify(fixture.build)),
    context: fixture.context,
  })),
};
writeFileSync(outputPath, JSON.stringify(candidate, null, 2) + '\n');
console.log(`Wrote optional, unreviewed reference candidate to ${outputPath}; the tracked capture remains unchanged.`);
