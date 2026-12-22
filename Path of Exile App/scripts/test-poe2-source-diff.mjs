import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { baseline, root } from './poe2-phase34-evidence.mjs';

const catalog = 'renderer/public/poe2/';

function runDiff(candidate) {
  const run = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/diff-poe2-sources.mjs',
    '--pinned-baseline', candidate], { cwd: root, encoding: 'utf8' });
  assert.ifError(run.error);
  assert.equal(run.signal, null);
  return run;
}

test('the pinned source diff accepts the unchanged candidate catalog', () => {
  const run = runDiff(catalog);
  assert.equal(run.status, 0, run.stderr);
  const report = JSON.parse(run.stdout);
  assert.ok(report.previous > 0);
  assert.equal(report.current, report.previous);
  assert.deepEqual(report.changes, []);
});

test('the pinned source diff reports and rejects a structurally valid changed stat', t => {
  const temp = realpathSync(tmpdir());
  const candidate = mkdtempSync(join(temp, 'poe2-source-diff-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(candidate)), temp);
    rmSync(candidate, { recursive: true });
  });
  for (const path of Object.keys(baseline.snapshot).filter(path => path.startsWith(catalog))) {
    const destination = join(candidate, path.slice(catalog.length));
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(join(root, path), destination);
  }
  const classes = join(candidate, 'character/classes.json');
  const snapshot = JSON.parse(readFileSync(classes, 'utf8'));
  const witch = snapshot.classes.find(row => row.name === 'Witch');
  assert.equal(witch.baseStats.life, 16);
  witch.baseStats.life = 17;
  writeFileSync(classes, JSON.stringify(snapshot));

  const run = runDiff(candidate);
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /\["character\/classes","classes","Witch"\] changed at \/baseStats\/life/);
  const report = JSON.parse(run.stdout);
  assert.equal(report.current, report.previous);
  assert.equal(report.changes.length, 1);
  const [change] = report.changes;
  assert.deepEqual(change.id, ['character/classes', 'classes', 'Witch']);
  assert.equal(change.kind, 'changed');
  assert.deepEqual(change.fields, [{ path: '/baseStats/life', before: 16, after: 17 }]);
});
