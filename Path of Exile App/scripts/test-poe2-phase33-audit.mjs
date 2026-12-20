import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function summary(script) {
  return JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/' + script, '--summary'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  }));
}

test('component audit exposes unresolved source records alongside production mappings', () => {
  const { counts } = summary('audit-poe2-phase33-components.mjs');
  for (const category of ['supported-global-context', 'supported-local-context', 'supported-scoped-context',
    'unreviewed', 'unreviewed-tree-line', 'missing-mastery-effect-data'])
    assert.ok(counts[category] > 0, category);
});

test('skill audit does not promote entire profiles to line evidence', () => {
  const { counts } = summary('audit-poe2-phase33-skill-components.mjs');
  for (const category of ['supported-support-context', 'supported-spell-level-context',
    'unreviewed', 'unreviewed-support', 'alternate-quality-unresolved'])
    assert.ok(counts[category] > 0, category);
  assert.equal(counts['profile-hit-context'], undefined);
});
