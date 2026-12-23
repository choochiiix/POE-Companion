import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../../../../../crafting-engine/poe2/engine.ts';
import { createDraft, minimumRoll } from './item-bridge.ts';
import { forgeAffixes } from './forge-model.ts';
import { rangeScenario, stageRange } from './roll-range-model.ts';
const read = (path: string) => JSON.parse(readFileSync(new URL('../../../../public/poe2/' + path, import.meta.url), 'utf8'));
const source = read('items/items.json');
const data={catalog:parseCatalog(source),uniques:source.uniques,augments:read('augments/index.json').entries};
const mod=(id:string)=>minimumRoll(data.catalog.mods.find(row=>row.id===id)!);
function fixture() {
  return {...createDraft(data,'Metadata/Items/Rings/FourRing1',82),modifiers:[mod('IncreasedLife1'),mod('ColdResist1')],
    quality:20,qualityType:'Flesh Catalyst',fracturedId:'IncreasedLife1'};
}
test('staging one exact affix leaves locked source and current editor data untouched',()=>{
  const raw=fixture(), original=structuredClone(raw);
  const rows=forgeAffixes(data,raw);
  const editable=rows.find(row=>row.field==='modifiers'&&row.index===1)!;
  const staged=stageRange(data,raw,'maximum',editable.key);
  assert.deepEqual(staged.modifiers[0],raw.modifiers[0]);
  assert.deepEqual(staged.implicitRolls,raw.implicitRolls);
  assert.equal(staged.quality,raw.quality);
  assert.ok(editable.stats.every(stat=>staged.modifiers[1].values[stat.id]===stat.max));
  assert.deepEqual(raw,original);
  assert.deepEqual(stageRange(data,raw,'maximum','modifiers:0'),raw);
});
test('range scenario compares endpoints, preserves locked line, derives exact represented totals',()=>{
  const raw=fixture();
  const result=rangeScenario(data,raw);
  assert.equal(result.locked,1);
  assert.deepEqual(result.low.modifiers[0],result.high.modifiers[0]);
  assert.equal(result.lowCard.status,'structured');
  assert.equal(result.highCard.status,'structured');
  const cold=result.totalRanges.find(row=>row.id==='cold')!;
  assert.ok(cold.high>cold.low);
  assert.equal(cold.delta,cold.high-cold.low);
  assert.ok(result.lines.some(line=>line.changed.length));
  assert.throws(()=>stageRange(data,raw,'maximum','missing'),/unavailable/);
});
