import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeCode, encodeCode } from './guidance.ts';

test('compressed local code preserves UTF-8 XML and rejects malformed input', async () => {
  const xml = '<PathOfBuilding2><Build className="Warrior" note="é &amp; Ω"/></PathOfBuilding2>';
  assert.equal(await decodeCode(await encodeCode(xml)), xml);
  await assert.rejects(decodeCode('not a code!'), /Choose local XML/);
  await assert.rejects(encodeCode('x'.repeat(2_097_153)), /exceeds/);
});
