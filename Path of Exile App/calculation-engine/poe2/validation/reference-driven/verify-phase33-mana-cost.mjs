import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { calculatePoe2UpfrontManaCost } from '../../upfront-mana-cost.ts';
import { resolveSelectedUpfrontManaCost } from '../../../../renderer/src/features/poe2/selected-mana-cost.ts';

const here = new URL('./', import.meta.url);
const bytes = name => readFileSync(new URL(name, here));
const hash = value => createHash('sha256').update(value).digest('hex');
const inputBytes = bytes('phase33-mana-cost-inputs.json');
const inputs = JSON.parse(inputBytes);
const capture = JSON.parse(bytes('phase33-mana-cost-recapture.json'));
assert.equal(capture.inputSha256, hash(inputBytes.toString('utf8').replace(/\r\n/g, '\n')));
assert.equal(capture.runnerSha256, hash(bytes('phase33-mana-cost-capture.py').toString('utf8').replace(/\r\n/g, '\n')));
assert.equal(capture.captureScriptSha256, hash(bytes('phase33-mana-cost-reference.lua').toString('utf8').replace(/\r\n/g, '\n')));
assert.deepEqual(capture.reference, JSON.parse(readFileSync(new URL('../fixtures.json', here))).upstream);
const skills = JSON.parse(readFileSync(new URL('../../../../renderer/public/poe2/skills/data.json', here)));
const select = (id, level = 1) => {
  const gem = skills.gems.find(g => g.id === id);
  assert.ok(gem);
  const definition = gem.skillDefinitions[0];
  return { definition, statSet: definition.statSets[0], level,
    costMultiplier: definition.supportRules?.costMultiplier };
};
assert.equal(capture.fixtures.length, inputs.fixtures.length);
let checked = 0;
for (const fixture of inputs.fixtures) {
  const reference = capture.fixtures.find(f => f.id === fixture.id);
  assert.ok(reference);
  assert.equal(reference.referenceXmlSha256, hash(fixture.referenceXml));
  const group = fixture.companionBuild.poe2Skills[0];
  const resolved = resolveSelectedUpfrontManaCost(select(group.skillId, group.level), group.supports.map(id => select(id)),
    { externalCostEffectsVerified: true });
  assert.ok(resolved, fixture.id);
  const probe = reference.reference.trace.manaCostProbe;
  assert.equal(resolved.base, probe.base, fixture.id + ' base');
  assert.equal(resolved.moreGenericCost, probe.genericMore, fixture.id + ' more');
  assert.equal(resolved.efficiencyFactor, 1 + (probe.genericEfficiency + probe.manaEfficiency) / 100, fixture.id + ' efficiency');
  const multiplier = Math.floor(resolved.supportMultipliers.reduce((a, b) => a * b, 1) * 10000) / 10000;
  assert.equal(multiplier, probe.supportMultiplier, fixture.id + ' support multiplier');
  assert.equal(calculatePoe2UpfrontManaCost(resolved), reference.reference.metrics.ManaCost, fixture.id);
  checked++;
}
console.log('Verified ' + checked + ' pinned PoB2 upfront Mana cost probes.');

