import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function summary(script) {
  return JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', 'scripts/' + script, '--summary'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  }));
}

let componentAudit;
function components() {
  return componentAudit ??= JSON.parse(execFileSync(process.execPath,
    ['--experimental-strip-types', 'scripts/audit-poe2-phase33-components.mjs'], {
      cwd: new URL('../', import.meta.url), encoding: 'utf8', maxBuffer: 300000000,
    }));
}

test('component audit exposes unresolved source records alongside production mappings', () => {
  const { counts } = components();
  for (const category of ['supported-global-context', 'supported-local-context', 'supported-scoped-context',
    'outside-character-domain', 'missing-mastery-effect-data'])
    assert.ok(counts[category] > 0, category);
  assert.equal(counts['unreviewed-tree-line'] ?? 0, 0);
});

test('pinned fishing stat identities are outside character calculations', () => {
  const result = components();
  const ids = ['fishing_line_strength_+%', 'fishing_pool_consumption_+%', 'fishing_lure_type',
    'fishing_hook_type', 'fishing_range_+%', 'fish_quantity_+%', 'fish_rarity_+%'];
  for (const id of ids) {
    const rows = result.components.filter(row => row.statId === id);
    assert.equal(rows.length, 1, id);
    assert.equal(rows[0].disposition, 'outside-character-domain', id);
  }
});

test('skill audit does not promote entire profiles to line evidence', () => {
  const { counts } = summary('audit-poe2-phase33-skill-components.mjs');
  for (const category of ['supported-support-context', 'supported-spell-level-context',
    'unreviewed', 'unreviewed-support', 'alternate-quality-unresolved'])
    assert.ok(counts[category] > 0, category);
  assert.equal(counts['profile-hit-context'], undefined);
});
