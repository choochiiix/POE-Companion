// Development replay only. Use the current implementation on the exact historical
// inputs, without overwriting the public catalogs or changing checkPins().
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { baseline, hash, root } from './poe2-phase34-evidence.mjs';

const scratch = resolve(root, '.validation');
mkdirSync(scratch, { recursive: true });
const dir = mkdtempSync(join(scratch, 'historical-catalog-'));
const commands = [
  ['scripts/generate-poe2-component-columns.mjs', '--check'],
  ['scripts/report-poe2-phase34-component-scenarios.mjs', '--check'],
  ['scripts/generate-poe2-persistent-stats.mjs', '--check'],
  ['scripts/audit-poe2-phase34.mjs', '--check'],
  ['scripts/test-poe2-component-quality.mjs'],
  ['--test', 'scripts/test-poe2-phase34-verifier.mjs'],
  ['scripts/report-poe2-phase34-witnesses.mjs', '--check'],
];
// Run the real Git-backed comparator from the app root. Its relative Git
// object paths must stay anchored there. Only the disposable candidate changes.
function checkSourceDiff() {
  const candidate = join(dir, 'renderer/public/poe2');
  const run = expectedExit => {
    const child = spawnSync(process.execPath, ['--experimental-strip-types',
      'scripts/diff-poe2-sources.mjs', '--pinned-baseline', candidate], {
      cwd: root, windowsHide: true, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    });
    assert.ifError(child.error);
    assert.equal(child.status, expectedExit, child.stderr);
    const report = JSON.parse(child.stdout);
    assert.ok(report.previous > 0);
    assert.equal(report.previous, report.current);
    return report.changes;
  };
  assert.deepEqual(run(0), []);
  const path = join(candidate, 'character/classes.json');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const witch = data.classes.find(row => row.name === 'Witch');
  assert.equal(witch.baseStats.life, 16);
  witch.baseStats.life = 17;
  writeFileSync(path, JSON.stringify(data));
  const changes = run(1);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].kind, 'changed');
  assert.deepEqual(changes[0].id, ['character/classes', 'classes', 'Witch']);
  assert.deepEqual(changes[0].fields, [{ path: '/baseStats/life', before: 16, after: 17 }]);
  console.log('PASS historical source diff accepted identical bytes and rejected only Witch base Life 16 to 17');
}

const diffOnly = process.argv.includes('--diff-only');
try {
  const prefix = execFileSync('git', ['rev-parse', '--show-prefix'], { cwd: root, encoding: 'utf8' }).trim();
  for (const path of diffOnly ? [] : ['package.json', 'scripts', 'renderer/src', 'renderer/package.json',
    'calculation-engine', 'crafting-engine', 'data-sources/poe2/skills/pob2']) {
    cpSync(join(root, path), join(dir, path), { recursive: true,
      filter: name => !name.split(sep).includes('node_modules') });
  }
  for (const path of [...Object.keys(baseline.snapshot), 'data-sources/poe2/theory/raw/keywords.json',
    'data-sources/poe2/theory/provenance.json']) {
    if (diffOnly && !path.startsWith('renderer/public/poe2/')) continue;
    const current = readFileSync(join(root, path));
    const digest = baseline.snapshot[path] ?? hash(current);
    const data = hash(current) === digest ? current : execFileSync('git',
      ['cat-file', 'blob', baseline.revision + ':' + prefix + path],
      { cwd: root, maxBuffer: 200 * 1024 * 1024, windowsHide: true });
    assert.equal(hash(data), digest, 'Missing or changed historical input ' + path);
    const destination = join(dir, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, data);
  }
  console.log('Replaying current source with verified bytes from', baseline.revision);
  if (diffOnly) checkSourceDiff();
  for (const args of diffOnly ? [] : commands) {
    const child = spawnSync(process.execPath, ['--experimental-strip-types', ...args],
      { cwd: dir, stdio: 'inherit', windowsHide: true });
    if (child.error) throw child.error;
    console.log('Exit', child.status, args.join(' '));
    if (child.status !== 0) process.exitCode = 1;
  }
} finally {
  assert.equal(dirname(resolve(dir)), scratch);
  assert.ok(basename(dir).startsWith('historical-catalog-'));
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
