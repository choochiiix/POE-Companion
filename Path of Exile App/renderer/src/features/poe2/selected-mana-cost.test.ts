import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isFlatUpfrontManaDefinition, resolveSelectedUpfrontManaCost } from './selected-mana-cost.ts';
import { calculatePoe2UpfrontManaCost } from '../../../../calculation-engine/poe2/upfront-mana-cost.ts';

const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
const verified = { externalCostEffectsVerified: true };
const select = (name: string, level = 1) => {
  const gem = gems.find((row: { name: string }) => row.name === name);
  const definition = gem.skillDefinitions[0];
  return { definition, statSet: definition.statSets[0], level, costMultiplier: definition.supportRules?.costMultiplier };
};

test('pinned Arc level and support costs resolve independently', () => {
  const skill = select('Arc', 2);
  const result = resolveSelectedUpfrontManaCost(skill, [select('Efficiency I'), select('Zenith II')], verified);
  assert.ok(result);
  assert.equal(result.base, 9);
  assert.equal(result.moreGenericCost, 0.7);
  assert.equal(result.efficiencyFactor, 1.25);
  assert.equal(calculatePoe2UpfrontManaCost(result), 6);
  assert.equal(resolveSelectedUpfrontManaCost({ ...skill, level: 999 }, []), undefined);
});

test('conditional and unknown resource costs fail closed', () => {
  const skill = select('Arc');
  assert.equal(resolveSelectedUpfrontManaCost(skill, [select("Uhtred's Rite")], verified), undefined);
  const conditional = resolveSelectedUpfrontManaCost(skill, [select("Uhtred's Rite")], { ...verified, usedManaFlaskInPast8Seconds: true });
  assert.equal(conditional?.efficiencyFactor, 1.2);
  assert.equal(resolveSelectedUpfrontManaCost({ ...skill, statSet: { ...skill.statSet,
    levels: [{ level: 1, costs: { Mana: 8, Life: 5 }, statLines: [] }] } }, []), undefined);
  assert.equal(resolveSelectedUpfrontManaCost(skill, [select("Atziri's Communion")]), undefined);
});



test('catalog definition eligibility rejects channel, reservation and proxy skills', () => {
  for (const name of ['Incinerate', 'Blink', 'Cast on Critical', 'Artillery Ballista', 'Raging Spirits']) {
    assert.equal(resolveSelectedUpfrontManaCost(select(name), [], verified), undefined, name);
  }
  const arc = select('Arc');
  assert.equal(resolveSelectedUpfrontManaCost(arc, []), undefined);
  assert.equal(isFlatUpfrontManaDefinition(arc.definition, arc.statSet), true);
  assert.ok(resolveSelectedUpfrontManaCost(arc, [], verified));
  assert.equal(resolveSelectedUpfrontManaCost({ ...arc, definition: {
    ...arc.definition, manuallyCasted: false,
  } }, [], verified), undefined);
  assert.equal(resolveSelectedUpfrontManaCost({ ...arc, statSet: { ...arc.statSet } }, [], verified), undefined);
  assert.equal(resolveSelectedUpfrontManaCost({ ...arc, definition: {
    ...arc.definition, types: [...arc.definition.types, 'UnknownActor'],
  } }, [], verified), undefined);
});


