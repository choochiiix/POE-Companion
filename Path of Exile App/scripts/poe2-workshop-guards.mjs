import assert from 'node:assert/strict';

export function costDeltaMatches(before, after, costs, amounts = {}) {
  const expected = { ...before };
  for (const id of costs) expected[id] = (expected[id] ?? 0) + (amounts[id] ?? 1);
  return Object.keys(after).length === Object.keys(expected).length &&
    Object.entries(expected).every(([id, n]) => Number.isSafeInteger(n) && n > 0 && after[id] === n);
}

export function streamSample(checkpoint) {
  const copy = checkpoint.rng.clone();
  return [copy.next(), copy.next(), copy.next()];
}

export function assertRestored(before, after) {
  assert.deepEqual(streamSample(after), streamSample(before), 'RNG restoration mismatch');
  assert.deepEqual(after.activeOmens, before.activeOmens, 'Armed Omens changed');
  assert.equal(after.step, before.step, 'Checkpoint step changed');
  assert.deepEqual(after.item, before.item, 'Checkpoint item changed');
}

export function assertProtected(before, after) {
  if (!before.fracturedId || after.special?.destroyed) return;
  const id = before.fracturedId;
  assert.equal(after.fracturedId, id, 'Lost fracture lock');
  assert.deepEqual(after.modifiers.find(row => row.id === id),
    before.modifiers.find(row => row.id === id), 'Lost or modified fractured affix');
}

export function assertArtwork(asset) {
  assert.ok(asset.status === 'verified' && asset.icon, 'Missing or broken artwork ' + asset.id);
  assert.match(asset.sha256, /^[a-f0-9]{64}$/);
  assert.equal(asset.sha256, asset.expectedSha256, 'Mismatched artwork identity ' + asset.id);
  assert.ok(asset.dimensions.length === 2 && asset.dimensions.every(n => Number.isInteger(n) && n > 0),
    'Undecodable artwork ' + asset.id);
}

export function assertIdentities(expected, actual, label) {
  assert.ok(expected.length > 0 && actual.length > 0, 'Empty results for ' + label);
  const rows = new Map(expected.map(record => [record.id, record]));
  const ids = new Set(actual.map(record => record.id));
  assert.ok(rows.size === expected.length && ids.size === actual.length && rows.size === ids.size,
    'Missing or duplicate ' + label + ' identities');
  for (const { id, name } of actual) {
    assert.ok(rows.has(id) && rows.get(id).name === name, 'Mismatched source identity ' + id);
  }
}
