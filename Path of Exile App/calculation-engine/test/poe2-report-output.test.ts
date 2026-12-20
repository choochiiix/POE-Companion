import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolvePoe2ReportDestination } from '../poe2/validation/report-output.ts';

test('PoE2 comparator defaults to a separate Phase 3.2 report and accepts explicit paths', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'poe2-report-output-'));
  const validation = path.join(root, 'validation');
  mkdirSync(validation);
  try {
    assert.equal(resolvePoe2ReportDestination([], validation),
      path.join(validation, 'whole-build-typescript-report-phase3.2.json'));
    assert.equal(resolvePoe2ReportDestination(['--', '--output', 'candidate.json'], validation),
      path.join(validation, 'candidate.json'));
    assert.equal(resolvePoe2ReportDestination(['--output=custom.json'], validation),
      path.join(validation, 'custom.json'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('PoE2 comparator refuses historical evidence, path escapes, and ambiguous options', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'poe2-report-output-'));
  const validation = path.join(root, 'validation');
  mkdirSync(validation);
  try {
    for (const name of [
      'whole-build-typescript-report.json',
      'whole-build-typescript-report-phase3.json',
      'whole-build-typescript-report-phase3.1-baseline.json',
      'whole-build-typescript-report-phase3.1.json',
      'whole-build-typescript-report-phase3.2-baseline.json',
      'whole-build-typescript-report-phase3.2-reference-driven.json',
      'whole-build-reference.json',
      'whole-build-report.json',
    ]) {
      assert.throws(() => resolvePoe2ReportDestination(['--output', name], validation), /protected historical evidence/);
    }
    assert.throws(() => resolvePoe2ReportDestination(['--output', 'reference-driven/capture.json'], validation), /protected historical evidence/);
    assert.throws(() => resolvePoe2ReportDestination(['--output', '..\\outside.json'], validation), /within/);
    assert.throws(() => resolvePoe2ReportDestination(['--output', 'one.json', 'two.json'], validation), /Usage/);
    assert.throws(() => resolvePoe2ReportDestination(['--output', 'one.json', '--output=two.json'], validation), /either/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
